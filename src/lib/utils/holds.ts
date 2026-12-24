// Reglas del apartado temporal, sin dependencias (se prueban con `npm run test:holds`).
export const HOLD_MS = 5 * 60 * 1000;
export const ORDER_HOLD_MS = 30 * 60 * 1000;

/** Registro en `holds/{productId}`. Vence solo: un apartado con `until` pasado equivale a no tener. */
export interface Hold {
  token: string;
  until: number;
  /** Ya se amplió al abrir WhatsApp (solo ocurre una vez). */
  ordered: boolean;
}

export const isActive = (h: Hold | null, now: number): h is Hold => h !== null && h.until > now;
export const isMine = (h: Hold | null, token: string, now: number): h is Hold => isActive(h, now) && h.token === token;

/** Aparta si está libre. Un apartado vigente, propio o ajeno, no cambia: volver a tocar no reinicia el tiempo. */
export const claim = (h: Hold | null, token: string, now: number): Hold =>
  isActive(h, now) ? h : { token, until: now + HOLD_MS, ordered: false };

/** Amplía una sola vez el apartado propio y vigente. */
export const extend = (h: Hold | null, token: string, now: number): Hold | null =>
  isMine(h, token, now) && !h.ordered ? { token, until: now + ORDER_HOLD_MS, ordered: true } : h;

/** Libera el apartado propio, salvo que ya haya pedido: vaciar el carrito después no debe soltar la pieza. */
export const release = (h: Hold | null, token: string): Hold | null =>
  h && h.token === token && !h.ordered ? null : h;
