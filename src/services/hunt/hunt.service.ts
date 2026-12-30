// Dinámica de íconos escondidos: la clienta encuentra el ícono en la foto de una joya, deja sus datos y recibe
// un cupón de un solo uso. Ronda vigente en `hunt`, datos de las ganadoras en `huntContacts/{teléfono}`.
// Solo el servidor los lee y escribe.
import { randomInt } from 'node:crypto';
import { adminDb } from '../firebase/firebase-admin.service';
import { ApiError } from '../../lib/http';
import { alreadyWon, arrange, claimedCount, claimProblem, claimSpot, HUNT_ICONS, type ClaimProblem, type Hunt, type HuntIcon, type HuntSpot } from '../../lib/utils/hunt';
import { createCoupons, discardCoupon, intBetween } from '../coupons/coupons.service';
import { cleanName, normalizeWhatsapp } from '../membership/membership.service';
import { listCatalog } from '../products/catalog.service';

export interface HuntContact {
  phone: string;
  name: string;
  /** Aceptó recibir novedades. */
  news: boolean;
  code: string;
  percent: number;
  createdAt: number;
}

/** Lo que ve la administradora. */
export interface AdminHunt {
  enabled: boolean;
  icon: HuntIcon;
  percent: number;
  total: number;
  claimed: number;
  /** Joyas que esconden un ícono ahora. */
  hidden: { id: string; name: string; code: string }[];
}

/** Lo que recibe el navegador de la clienta cuando la joya esconde un ícono. */
export interface FoundHunt extends HuntSpot {
  icon: HuntIcon;
  percent: number;
}

const ref = () => adminDb().ref('hunt');
const contactRef = (phone = '') => adminDb().ref(`huntContacts/${phone}`);
const readHunt = async () => (await ref().get()).val() as Hunt | null;
const availableItems = async () => (await listCatalog()).filter((i) => i.availability === 'available');
const availableIds = async () => (await availableItems()).map((i) => i.id);

// Firebase puede llamar primero con `null` aunque haya datos: se devuelve tal cual y reintenta con el valor real.
async function change(fn: (h: Hunt | null) => Hunt | null): Promise<Hunt | null> {
  return (await ref().transaction(fn)).snapshot.val() as Hunt | null;
}

let arrangedAt = 0;

export async function findHunt(product: string, token: string): Promise<FoundHunt | null> {
  let hunt = await readHunt();
  if (!hunt?.enabled) return null;
  // Mueve los íconos de las joyas que se vendieron o se ocultaron. Como mucho cada 30 s.
  if (Date.now() - arrangedAt >= 30_000) {
    arrangedAt = Date.now();
    const ids = await availableIds();
    hunt = await change((h) => h && arrange(h, ids, randomInt));
  }
  const spot = hunt?.enabled && Object.hasOwn(hunt.spots ?? {}, product) ? hunt.spots![product]! : null;
  if (!hunt || !spot || alreadyWon(hunt, token)) return null;
  return { icon: hunt.icon, percent: hunt.percent, ...spot };
}

const PROBLEMS: Record<ClaimProblem, string> = {
  over: 'La dinámica ya terminó: se entregaron todos los cupones.',
  moved: 'Alguien reclamó este premio hace un momento. Sigue buscando en otras joyas.',
  repeated: 'Ya ganaste tu cupón en esta dinámica. Es uno por persona.',
};

export async function claimHunt(input: unknown, token: string): Promise<{ code: string; percent: number }> {
  const body = (input ?? {}) as Record<string, unknown>;
  const product = typeof body.product === 'string' && /^[A-Za-z0-9_-]{10,40}$/.test(body.product) ? body.product : '';
  const name = cleanName(body.name, 'nombre');
  // Los celulares de México también se escriben con 521: es el mismo número.
  const phone = normalizeWhatsapp(body.phone).replace(/^521(\d{10})$/, '52$1');

  const hunt = await readHunt();
  // Si se cortó la conexión al recibirlo, la misma persona puede volver a pedir su cupón.
  const mine = hunt?.claims?.[phone];
  if (hunt && mine?.token === token) return { code: mine.code, percent: hunt.percent };
  const problem = claimProblem(hunt, product, phone, token);
  if (problem) throw new ApiError(409, PROBLEMS[problem], problem);

  // El cupón se crea antes de anotar a la ganadora: nadie recibe un código que no existe.
  const { percent } = hunt!;
  const [code] = (await createCoupons({ percent, count: 1, note: name })) as [string];
  try {
    const ids = await availableIds();
    let lost: ClaimProblem | null = null;
    const saved = await change((h) => {
      lost = claimProblem(h, product, phone, token);
      return h && !lost ? claimSpot(h, product, phone, token, code, ids, randomInt) : h;
    });
    if (saved?.claims?.[phone]?.code !== code) throw new ApiError(409, PROBLEMS[lost ?? 'moved'], lost ?? 'moved');
  } catch (err) {
    await discardCoupon(code);
    throw err;
  }
  const contact: Omit<HuntContact, 'phone'> = { name, news: body.news === true, code, percent, createdAt: Date.now() };
  // Ya ganó: si esto falla, no se le quita su cupón.
  await contactRef(phone).set(contact).catch((err) => console.error('[hunt] contacto', err));
  return { code, percent };
}

// ---------- Administradora ----------

export async function getAdminHunt(): Promise<AdminHunt> {
  let [hunt, items] = await Promise.all([readHunt(), availableItems()]);
  if (hunt?.enabled) hunt = await change((h) => h && arrange(h, items.map((i) => i.id), randomInt));
  return {
    enabled: hunt?.enabled === true,
    icon: hunt?.icon ?? 'mariposa',
    percent: hunt?.percent ?? 10,
    total: hunt?.total ?? 20,
    claimed: hunt ? claimedCount(hunt) : 0,
    hidden: hunt?.enabled ? items.filter((i) => hunt.spots?.[i.id]).map(({ id, name, code }) => ({ id, name, code })) : [],
  };
}

export async function saveHunt(input: unknown): Promise<AdminHunt> {
  const body = (input ?? {}) as Record<string, unknown>;
  if (typeof body.enabled !== 'boolean') throw new ApiError(400, 'Falta indicar si la dinámica está activa.');
  const icon = HUNT_ICONS.find((i) => i === body.icon);
  if (!icon) throw new ApiError(400, 'Elige un ícono.');
  const { enabled } = body;
  const percent = intBetween(body.percent, 1, 90, 'El descuento debe ser un número entero entre 1 y 90.');
  const total = intBetween(body.total, 1, 500, 'Pon entre 1 y 500 cupones.');
  const ids = await availableIds();
  if (enabled && !ids.length) throw new ApiError(400, 'No hay joyas disponibles donde esconder el ícono.');
  const claimed = await readHunt().then((h) => (h?.enabled ? claimedCount(h) : 0));
  if (enabled && total <= claimed) throw new ApiError(400, `Ya se entregaron ${claimed} cupones. Pon un número mayor o apaga la dinámica.`);

  await change((h) => {
    // Encenderla empieza una ronda nueva; con ella encendida, solo se ajusta.
    const round = h?.enabled || !enabled ? { spots: h?.spots ?? {}, claims: h?.claims ?? {} } : {};
    return arrange({ ...round, enabled, icon, percent, total }, ids, randomInt);
  });
  return getAdminHunt();
}

export async function listHuntContacts(): Promise<HuntContact[]> {
  const all = ((await contactRef().get()).val() ?? {}) as Record<string, Omit<HuntContact, 'phone'>>;
  return Object.entries(all)
    .map(([phone, c]) => ({ phone, ...c }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteHuntContact(phone: unknown): Promise<void> {
  if (typeof phone !== 'string' || !/^\d{11,15}$/.test(phone)) throw new ApiError(400, 'Contacto inválido.');
  await contactRef(phone).remove();
}
