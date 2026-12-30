// Cupón de la clienta: recuerda el código en su navegador y le pregunta al servidor si sirve.
import type { CouponCheck } from '../services/coupons/coupons.service';
import { setDiscount } from './cart';
import { toast } from './ui';

const KEY = 'joyeria-cupon-v1';
export const COUPON_EVENT = 'coupon:change';

let coupon: CouponCheck | null = null;
/** Diferencia con el reloj del servidor: el del celular puede estar mal. */
let clockOffset = 0;

export const currentCoupon = () => coupon;
export const couponNow = () => Date.now() + clockOffset;

function remember(code: string | null) {
  try {
    if (code) localStorage.setItem(KEY, code);
    else localStorage.removeItem(KEY);
  } catch {
    // Sin almacenamiento disponible solo dura esta página.
  }
}

function set(next: CouponCheck | null) {
  coupon = next;
  if (next) clockOffset = next.now - Date.now();
  setDiscount(next?.phase === 'active' ? next : null);
  window.dispatchEvent(new CustomEvent(COUPON_EVENT));
}

async function request(method: 'POST' | 'PUT', code: string): Promise<CouponCheck> {
  let res: Response;
  try {
    // keepalive: al abrir WhatsApp la página puede quedar en segundo plano.
    res = await fetch('/api/coupons/check', { method, keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
  } catch {
    throw new Error('Sin conexión. Revisa tu internet e intenta de nuevo.');
  }
  const data = (await res.json().catch(() => ({}))) as CouponCheck & { error?: string; code?: string };
  if (!res.ok) {
    // El servidor dijo que ese cupón no sirve: se olvida. Otras fallas no lo borran.
    if (data.code === 'coupon') removeCoupon();
    throw new Error(data.error ?? 'No se pudo revisar el cupón. Intenta de nuevo.');
  }
  return data;
}

export async function applyCoupon(code: string): Promise<void> {
  const checked = await request('POST', code);
  remember(checked.code);
  set(checked);
}

export function removeCoupon() {
  remember(null);
  set(null);
}

function savedCode(): string | null {
  try {
    return coupon?.code ?? localStorage.getItem(KEY);
  } catch {
    return null; // Sin almacenamiento no hay cupón guardado.
  }
}

/** Pone un cupón recién ganado, sin reemplazar otro que ya tuviera. Dice si quedó puesto. */
export async function applyWonCoupon(code: string): Promise<boolean> {
  if ((savedCode() ?? code) !== code) return false;
  return applyCoupon(code).then(() => true, () => false);
}

/** Qué hacer con el código que acaba de recibir. */
export const wonCouponText = (applied: boolean) =>
  applied
    ? `Ya está puesto en tu bolsa${coupon?.phase === 'waiting' ? ' y se activa cuando abra el próximo drop' : ''}. Tómale captura para no perder el código.`
    : 'Tómale captura: escribe este código en tu bolsa cuando quieras usarlo.';

/** Vuelve a revisar el cupón guardado: pudo activarse o usarse. */
export async function refreshCoupon(): Promise<void> {
  const code = savedCode();
  if (!code) return;
  await applyCoupon(code).catch((err: Error) => {
    if (!coupon) toast(err.message, 'info', 7000);
  });
}

/** Al abrir WhatsApp: bloquea el cupón para este pedido. */
export function orderCoupon() {
  if (coupon?.phase !== 'active') return;
  request('PUT', coupon.code).catch((err: Error) => toast(err.message, 'error', 8000));
}
