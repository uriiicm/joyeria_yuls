// Reglas de los cupones impresos, sin dependencias (se prueban con `npm run test:coupons`).
import { dropPhase, type DropDates } from './drop.ts';
import { ORDER_HOLD_MS } from './holds.ts';

/** Registro en `coupons/{código}`. */
export interface Coupon {
  percent: number;
  note: string;
  createdAt: number;
  state: 'available' | 'used' | 'cancelled';
  /** Quién lo usó y hasta cuándo puede volver a abrir ese mismo pedido. */
  order?: { token: string; until: number } | null;
}

export type CouponStatus = Coupon['state'] | 'expired';

/** Un cupón sirve en el drop abierto o, si no hay, en el próximo, y vence cuando ese drop cierra. */
export function couponPhase(createdAt: number, d: DropDates, now: number): { phase: 'waiting' | 'active' | 'expired'; changesAt: number | null } {
  const drop = dropPhase(d, now);
  const lastClosed = Math.max(d.closedEndsAt ?? 0, drop === 'after' ? d.endsAt! : 0);
  if (createdAt < lastClosed) return { phase: 'expired', changesAt: null };
  if (drop === 'open') return { phase: 'active', changesAt: d.endsAt };
  return { phase: 'waiting', changesAt: drop === 'before' ? d.startsAt : null };
}

export const couponStatus = (c: Coupon, d: DropDates, now: number): CouponStatus =>
  c.state === 'available' && couponPhase(c.createdAt, d, now).phase === 'expired' ? 'expired' : c.state;

/** Lo marca como usado al realizar el pedido. Si ya no está disponible, no cambia. */
export const useForOrder = (c: Coupon | null, token: string, now: number): Coupon | null =>
  c?.state === 'available' ? { ...c, state: 'used', order: { token, until: now + ORDER_HOLD_MS } } : c;

/** Quien lo usó puede volver a abrir WhatsApp con su descuento mientras sus piezas siguen apartadas. */
export const canReopen = (c: Coupon, token: string, now: number): boolean =>
  c.state === 'used' && c.order?.token === token && c.order.until > now;

/** Solo se elimina lo que ya no sirve. */
export const deleteFinished = (c: Coupon | null): Coupon | null => (c?.state === 'available' ? c : null);

/** Descuento sobre el subtotal, redondeado a centavos. */
export const discountOf = (subtotal: number, percent: number) => Math.round(subtotal * percent) / 100;

// Sin 0/O, 1/I/L: se leen igual en papel.
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const PREFIX = 'YULI';
export const makeCode = (randomInt: (max: number) => number) =>
  `${PREFIX}-${Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')}`;

/** Acepta minúsculas, espacios y el guion olvidado. Devuelve null si no tiene forma de código. */
export function normalizeCode(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 40) return null;
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const body = raw.startsWith(PREFIX) ? raw.slice(PREFIX.length) : raw;
  return body.length === 6 && [...body].every((ch) => CODE_ALPHABET.includes(ch)) ? `${PREFIX}-${body}` : null;
}
