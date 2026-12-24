// Apartados en el navegador: consulta al servidor, pinta los contadores y mantiene el carrito al día.
// El servidor es quien decide; aquí solo se muestra su respuesta.
import type { PublicHold } from '../services/holds/holds.service';
import { addToCart, clearCart, currentCart, removeFromCart, type CartItem } from './cart';
import { toast } from './ui';

export const HOLDS_EVENT = 'holds:change';
const POLL_MS = 15_000;

let holds: Record<string, PublicHold> = {};
/** Diferencia con el reloj del servidor: el del celular puede estar mal. */
let clockOffset = 0;
/** Cambia con cada acción propia, para descartar consultas que salieron antes de ella. */
let version = 0;

const remaining = (h: PublicHold) => h.until - (Date.now() + clockOffset);

export function getHold(id: string): PublicHold | null {
  const h = holds[id];
  return h && remaining(h) > 0 ? h : null;
}

const formatLeft = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Rellena cada `[data-hold-timer="<id>"]` con el tiempo restante. */
export function paintTimers() {
  document.querySelectorAll<HTMLElement>('[data-hold-timer]').forEach((el) => {
    const h = getHold(el.dataset.holdTimer!);
    el.textContent = h ? formatLeft(remaining(h)) : '';
  });
}

function changed() {
  window.dispatchEvent(new CustomEvent(HOLDS_EVENT));
  paintTimers();
}

/** Quita del carrito lo que ya no está apartado para esta visitante. */
function dropExpired(items: CartItem[]) {
  if (!items.length) return;
  items.forEach((i) => removeFromCart(i.id));
  const names = items.map((i) => i.name).join(', ');
  toast(`Terminó el tiempo de apartado: ${names}. Si sigue disponible, puedes volver a agregarla.`, 'info', 8000);
}

async function request<T>(method: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api/holds', {
      method,
      // Al abrir WhatsApp la página puede quedar en segundo plano: la solicitud debe terminar igual.
      keepalive: true,
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new Error('Sin conexión. Revisa tu internet e intenta de nuevo.');
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'No se pudo apartar la pieza. Intenta de nuevo.');
  return data;
}

async function refresh() {
  const started = version;
  try {
    const data = await request<{ now: number; holds: Record<string, PublicHold> }>('GET');
    if (started !== version) return;
    clockOffset = data.now - Date.now();
    holds = data.holds;
    changed();
    dropExpired(currentCart().filter((i) => !getHold(i.id)?.mine));
  } catch {
    // Sin respuesta no se toca el carrito; se reintenta en la siguiente vuelta.
  }
}

// Las acciones van una tras otra: quitar y volver a agregar rápido no debe cruzarse en el servidor.
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  version++;
  const run = queue.then(task).finally(() => version++);
  queue = run.catch(() => {});
  return run;
}

/** Aparta la pieza y la agrega al carrito. Si alguien más la tiene, avisa y actualiza la página. */
export async function holdAndAdd(item: CartItem): Promise<boolean> {
  try {
    await enqueue(async () => {
      const data = await request<{ now: number; hold: PublicHold }>('POST', { id: item.id });
      clockOffset = data.now - Date.now();
      holds[item.id] = data.hold;
      addToCart(item);
    });
    changed();
    return true;
  } catch (err) {
    toast((err as Error).message, 'error', 6000);
    void refresh();
    return false;
  }
}

function releaseIds(ids: string[]) {
  // Si falla, el apartado vence solo.
  enqueue(() => request('DELETE', { ids })).catch(() => {}).then(refresh);
}

export function removeAndRelease(id: string) {
  removeFromCart(id);
  releaseIds([id]);
}

export function clearAndRelease() {
  const ids = currentCart().map((i) => i.id);
  clearCart();
  releaseIds(ids);
}

/** Al abrir WhatsApp: amplía una vez a 30 minutos lo que hay en el carrito. */
export function extendForOrder() {
  const ids = currentCart().map((i) => i.id);
  enqueue(() => request('PUT', { ids }))
    .catch(() => toast('No pudimos ampliar tu apartado. Envía tu mensaje cuanto antes.', 'error', 8000))
    .then(refresh);
}

setInterval(() => {
  const expired = Object.keys(holds).filter((id) => remaining(holds[id]!) <= 0);
  if (expired.length) {
    const mine = new Set(expired.filter((id) => holds[id]!.mine));
    expired.forEach((id) => delete holds[id]);
    changed();
    dropExpired(currentCart().filter((i) => mine.has(i.id)));
  } else paintTimers();
}, 1000);

setInterval(() => document.visibilityState === 'visible' && void refresh(), POLL_MS);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void refresh());
// Otra pestaña cambió el carrito: sus apartados aún no se conocen aquí.
window.addEventListener('storage', () => {
  version++;
  void refresh();
});
void refresh();
