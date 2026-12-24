// Cupones impresos de un solo uso en `coupons/{código}`. Solo el servidor los lee y escribe.
import { randomInt } from 'node:crypto';
import { adminDb } from '../firebase/firebase-admin.service';
import { ApiError } from '../../lib/http';
import { canReopen, couponPhase, couponStatus, deleteFinished, makeCode, useForOrder, normalizeCode, type Coupon, type CouponStatus } from '../../lib/utils/coupons';
import { getDropSettings } from '../drop/drop.service';

export interface AdminCoupon {
  code: string;
  percent: number;
  note: string;
  createdAt: number;
  status: CouponStatus;
}

/** Lo que ve la clienta al escribir su código. */
export interface CouponCheck {
  now: number;
  code: string;
  percent: number;
  phase: 'waiting' | 'active';
  /** Cuándo abre o cierra el drop, según la fase. */
  changesAt: number | null;
}

const ref = (code = '') => adminDb().ref(`coupons/${code}`);
const allCoupons = async () => ((await ref().get()).val() ?? {}) as Record<string, Coupon>;

function cleanNote(v: unknown): string {
  const note = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  if (note.length > 60) throw new ApiError(400, 'La nota admite máximo 60 caracteres.');
  return note;
}

function intBetween(v: unknown, min: number, max: number, message: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new ApiError(400, message);
  return v;
}

export async function listCoupons(): Promise<{ coupons: AdminCoupon[]; phase: string; changesAt: number | null }> {
  const [all, drop] = await Promise.all([allCoupons(), getDropSettings()]);
  const now = Date.now();
  const coupons = Object.entries(all)
    .map(([code, c]) => ({ code, percent: c.percent, note: c.note ?? '', createdAt: c.createdAt, status: couponStatus(c, drop, now) }))
    .sort((a, b) => b.createdAt - a.createdAt || a.code.localeCompare(b.code));
  // Qué pasaría con un cupón creado en este momento.
  return { coupons, ...couponPhase(now, drop, now) };
}

export async function createCoupons(input: unknown): Promise<string[]> {
  const body = (input ?? {}) as Record<string, unknown>;
  const percent = intBetween(body.percent, 1, 90, 'El descuento debe ser un número entero entre 1 y 90.');
  const count = intBetween(body.count, 1, 100, 'Puedes generar entre 1 y 100 cupones a la vez.');
  const note = cleanNote(body.note);
  const existing = await allCoupons();
  const createdAt = Date.now();
  const created: Record<string, Coupon> = {};
  while (Object.keys(created).length < count) {
    const code = makeCode(randomInt);
    if (!existing[code]) created[code] = { percent, note, createdAt, state: 'available' };
  }
  await ref().update(created);
  return Object.keys(created);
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
  const { snapshot } = await ref(code).transaction(deleteFinished);
  if (snapshot.exists()) throw new ApiError(409, 'Solo se eliminan cupones usados o cancelados.');
}

export async function checkCoupon(input: unknown, token: string): Promise<CouponCheck> {
  const code = normalizeCode(input);
  const coupon = code && ((await ref(code).get()).val() as Coupon | null);
  if (!code || !coupon || coupon.state === 'cancelled') throw new ApiError(404, 'Ese código no existe. Revisa que esté bien escrito.', 'coupon');
  const now = Date.now();
  if (coupon.state === 'used' && !canReopen(coupon, token, now)) throw new ApiError(409, 'Ese cupón ya se usó.', 'coupon');
  const { phase, changesAt } = couponPhase(coupon.createdAt, await getDropSettings(), now);
  if (phase === 'expired') throw new ApiError(409, 'Ese cupón ya venció.', 'coupon');
  return { now, code, percent: coupon.percent, phase, changesAt };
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
