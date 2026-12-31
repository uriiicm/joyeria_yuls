// Cupones impresos de un solo uso en `coupons/{código}`. Solo el servidor los lee y escribe.
import { randomInt } from 'node:crypto';
import { adminDb } from '../firebase/firebase-admin.service';
import { ApiError } from '../../lib/http';
import { canReopen, couponPhase, deleteFinished, isExpired, makeCode, useForOrder, normalizeCode, type Coupon } from '../../lib/utils/coupons';
import { getDropSettings } from '../drop/drop.service';

export interface AdminCoupon {
  code: string;
  percent: number;
  note: string;
  createdAt: number;
  /** null si no vence. */
  expiresAt: number | null;
  status: Coupon['state'];
}

/** Lo que ve la clienta al escribir su código. */
export interface CouponCheck {
  now: number;
  code: string;
  percent: number;
  phase: 'waiting' | 'active';
  /** Cuándo abre o cierra el drop, según la fase, o cuándo vence si es antes. */
  changesAt: number | null;
  /** null si no vence. */
  expiresAt: number | null;
}

const ref = (code = '') => adminDb().ref(`coupons/${code}`);
const allCoupons = async () => ((await ref().get()).val() ?? {}) as Record<string, Coupon>;

function cleanNote(v: unknown): string {
  const note = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  if (note.length > 60) throw new ApiError(400, 'La nota admite máximo 60 caracteres.');
  return note;
}

export function intBetween(v: unknown, min: number, max: number, message: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new ApiError(400, message);
  return v;
}

export async function listCoupons(): Promise<AdminCoupon[]> {
  return Object.entries(await allCoupons())
    .map(([code, c]) => ({ code, percent: c.percent, note: c.note ?? '', createdAt: c.createdAt, expiresAt: c.expiresAt ?? null, status: c.state }))
    .sort((a, b) => b.createdAt - a.createdAt || a.code.localeCompare(b.code));
}

export async function createCoupons(input: unknown): Promise<string[]> {
  const body = (input ?? {}) as Record<string, unknown>;
  const percent = intBetween(body.percent, 1, 90, 'El descuento debe ser un número entero entre 1 y 90.');
  const count = intBetween(body.count, 1, 100, 'Puedes generar entre 1 y 100 cupones a la vez.');
  return createNamedCoupons(percent, Array<string>(count).fill(cleanNote(body.note)));
}

/** Un cupón por cada nota. Sin `expiresAt` no vencen. */
export async function createNamedCoupons(percent: number, notes: string[], expiresAt: number | null = null): Promise<string[]> {
  const existing = await allCoupons();
  const createdAt = Date.now();
  const created: Record<string, Coupon> = {};
  for (const note of notes) {
    let code = makeCode(randomInt);
    while (existing[code] || created[code]) code = makeCode(randomInt);
    created[code] = { percent, note, createdAt, state: 'available', expiresAt };
  }
  await ref().update(created);
  return Object.keys(created);
}

export const isCouponAvailable = async (code: string): Promise<boolean> => (await ref(`${code}/state`).get()).val() === 'available';

/** Cambia el descuento de un cupón que aún no se usa. Dice si se pudo. */
export async function setCouponPercent(code: string, percent: number): Promise<boolean> {
  const { snapshot } = await ref(code).transaction((c: Coupon | null) => (c?.state === 'available' ? { ...c, percent } : c));
  const saved = snapshot.val() as Coupon | null;
  return saved?.state === 'available' && saved.percent === percent;
}

export async function updateCoupon(input: unknown): Promise<void> {
  const body = (input ?? {}) as Record<string, unknown>;
  const code = normalizeCode(body.code);
  if (!code || !(await ref(code).get()).exists()) throw new ApiError(404, 'Ese cupón no existe.');
  const patch: Partial<Coupon> = {};
  if (body.note !== undefined) patch.note = cleanNote(body.note);
  if (body.state !== undefined) {
    if (body.state !== 'available' && body.state !== 'used' && body.state !== 'cancelled') throw new ApiError(400, 'Estado de cupón inválido.');
    patch.state = body.state;
    patch.order = null;
  }
  await ref(code).update(patch);
}

export async function deleteCoupon(input: unknown): Promise<void> {
  const code = normalizeCode((input as { code?: unknown } | null)?.code);
  if (!code) throw new ApiError(404, 'Ese cupón no existe.');
  const { snapshot } = await ref(code).transaction((c: Coupon | null) => deleteFinished(c));
  if (snapshot.exists()) throw new ApiError(409, 'Solo se eliminan cupones usados, cancelados o vencidos.');
}

const fmtDay = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', timeZone: 'America/Mexico_City' });

/** Borra un cupón recién creado que nadie llegó a recibir. */
export const discardCoupon = (code: string): Promise<void> => ref(code).remove();

export async function checkCoupon(input: unknown, token: string): Promise<CouponCheck> {
  const code = normalizeCode(input);
  const coupon = code && ((await ref(code).get()).val() as Coupon | null);
  if (!code || !coupon || coupon.state === 'cancelled') throw new ApiError(404, 'Ese código no existe. Revisa que esté bien escrito.', 'coupon');
  const now = Date.now();
  if (coupon.state === 'used' && !canReopen(coupon, token, now)) throw new ApiError(409, 'Ese cupón ya se usó.', 'coupon');
  const expiresAt = coupon.expiresAt ?? null;
  if (isExpired(coupon, now)) throw new ApiError(409, `Ese cupón venció el ${fmtDay.format(expiresAt!)}.`, 'coupon');
  return { now, code, percent: coupon.percent, expiresAt, ...couponPhase(await getDropSettings(), now, coupon.state === 'used' ? null : expiresAt) };
}

/** Al tocar Realizar pedido: queda usado. */
export async function orderWithCoupon(input: unknown, token: string): Promise<CouponCheck> {
  const check = await checkCoupon(input, token);
  if (check.phase !== 'active') throw new ApiError(409, 'Tu cupón todavía no está activo.', 'coupon');
  const { snapshot } = await ref(check.code).transaction((c: Coupon | null) => useForOrder(c, token, check.now));
  const saved = snapshot.val() as Coupon | null;
  if (!saved || !canReopen(saved, token, check.now)) throw new ApiError(409, 'Ese cupón acaba de usarse en otro pedido.', 'coupon');
  return check;
}
