// Dinámica de íconos escondidos: la clienta encuentra el ícono en la foto de una joya, deja sus datos y recibe
// un cupón de un solo uso. La dinámica vigente está en `hunt`; cada lanzamiento, con sus personas, en `huntRounds/{id}`.
// Solo el servidor los lee y escribe.
import { randomInt } from 'node:crypto';
import { adminDb } from '../firebase/firebase-admin.service';
import { ApiError } from '../../lib/http';
import { alreadyWon, arrange, claimedCount, claimProblem, claimSpot, HUNT_ICONS, type ClaimProblem, type Hunt, type HuntIcon, type HuntSpot } from '../../lib/utils/hunt';
import { createCoupons, discardCoupon, intBetween } from '../coupons/coupons.service';
import { cleanName, normalizeWhatsapp } from '../membership/membership.service';
import { listCatalog } from '../products/catalog.service';

/** Quien encontró el ícono y dejó sus datos. */
export interface HuntPerson {
  phone: string;
  name: string;
  /** Aceptó recibir novedades. */
  news: boolean;
  code: string;
  percent: number;
  createdAt: number;
}

interface RoundRecord {
  name: string;
  icon: HuntIcon;
  percent: number;
  total: number;
  startedAt: number;
  endedAt?: number | null;
  people?: Record<string, Omit<HuntPerson, 'phone'>>;
}

/** Un lanzamiento del historial. */
export interface HuntRound extends Omit<RoundRecord, 'people'> {
  id: string;
  active: boolean;
  people: HuntPerson[];
}

/** Lo que ve la administradora. */
export interface AdminHunt {
  enabled: boolean;
  name: string;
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
const roundRef = (id = '') => adminDb().ref(`huntRounds/${id}`);
const personRef = (round: string, phone: string) => roundRef(`${round}/people/${phone}`);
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
  let round = '';
  const [code] = (await createCoupons({ percent, count: 1, note: name })) as [string];
  try {
    const ids = await availableIds();
    let lost: ClaimProblem | null = null;
    const saved = await change((h) => {
      lost = claimProblem(h, product, phone, token);
      return h && !lost ? claimSpot(h, product, phone, token, code, ids, randomInt) : h;
    });
    if (saved?.claims?.[phone]?.code !== code) throw new ApiError(409, PROBLEMS[lost ?? 'moved'], lost ?? 'moved');
    round = saved.round;
    if (!saved.enabled) await roundRef(round).update({ endedAt: Date.now() }).catch((err) => console.error('[hunt] cierre', err));
  } catch (err) {
    await discardCoupon(code);
    throw err;
  }
  const person: Omit<HuntPerson, 'phone'> = { name, news: body.news === true, code, percent, createdAt: Date.now() };
  // Ya ganó: si esto falla, no se le quita su cupón.
  await personRef(round, phone).set(person).catch((err) => console.error('[hunt] persona', err));
  return { code, percent };
}

// ---------- Administradora ----------

export async function getAdminHunt(): Promise<AdminHunt> {
  let [hunt, items] = await Promise.all([readHunt(), availableItems()]);
  if (hunt?.enabled) hunt = await change((h) => h && arrange(h, items.map((i) => i.id), randomInt));
  const name = hunt?.enabled ? ((await roundRef(`${hunt.round}/name`).get()).val() as string | null) : null;
  return {
    enabled: hunt?.enabled === true,
    name: name ?? '',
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
  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  if (name.length > 60) throw new ApiError(400, 'El nombre admite máximo 60 caracteres.');
  const percent = intBetween(body.percent, 1, 90, 'El descuento debe ser un número entero entre 1 y 90.');
  const total = intBetween(body.total, 1, 500, 'Pon entre 1 y 500 cupones.');
  const ids = await availableIds();
  if (enabled && !ids.length) throw new ApiError(400, 'No hay joyas disponibles donde esconder el ícono.');
  const before = await readHunt();
  const claimed = before?.enabled ? claimedCount(before) : 0;
  if (enabled && total <= claimed) throw new ApiError(400, `Ya se entregaron ${claimed} cupones. Pon un número mayor o apaga la dinámica.`);

  const now = Date.now();
  const saved = await change((h) => {
    // Encenderla empieza un lanzamiento nuevo; con ella encendida, solo se ajusta.
    const round = h && (h.enabled || !enabled) ? { round: h.round, spots: h.spots ?? {}, claims: h.claims ?? {} } : { round: String(now) };
    return arrange({ ...round, enabled, icon, percent, total }, ids, randomInt);
  });
  if (enabled) {
    const info = { name, icon, percent, total };
    await roundRef(saved!.round).update(saved!.round === before?.round ? info : { ...info, startedAt: now });
  } else if (before?.enabled) {
    await roundRef(before.round).update({ endedAt: now });
  }
  return getAdminHunt();
}

/** Historial, del lanzamiento más reciente al más antiguo. */
export async function listHuntRounds(): Promise<HuntRound[]> {
  const [hunt, snap] = await Promise.all([readHunt(), roundRef().get()]);
  return Object.entries((snap.val() ?? {}) as Record<string, RoundRecord>)
    .map(([id, { people, ...r }]) => ({
      id,
      ...r,
      active: hunt?.enabled === true && hunt.round === id,
      people: Object.entries(people ?? {})
        .map(([phone, p]) => ({ phone, ...p }))
        .sort((a, b) => b.createdAt - a.createdAt),
    }))
    .sort((a, b) => b.startedAt - a.startedAt);
}

const ROUND_ID = /^\d{10,15}$/;

async function deletePerson(round: string, phone: unknown): Promise<void> {
  if (typeof phone !== 'string' || !/^\d{11,15}$/.test(phone)) throw new ApiError(400, 'Persona inválida.');
  await personRef(round, phone).remove();
}

/** Borra lanzamientos terminados con los datos de sus personas. Los cupones entregados siguen sirviendo. */
async function deleteRounds(ids: string[]): Promise<void> {
  if (!ids.length) return;
  // Los teléfonos del último lanzamiento también están en la dinámica apagada.
  await change((h) => (h && !h.enabled && ids.includes(h.round) ? { ...h, claims: {} } : h));
  await roundRef().update(Object.fromEntries(ids.map((id) => [id, null])));
}

/** `{ round, phone }` borra a una persona, `{ round }` un lanzamiento y `{ all: true }` todos los terminados. */
export async function deleteHuntHistory(input: unknown): Promise<void> {
  const { round, phone, all } = (input ?? {}) as Record<string, unknown>;
  const active = async () => readHunt().then((h) => (h?.enabled ? h.round : null));
  if (all === true && round === undefined) {
    const [ids, current] = await Promise.all([roundRef().get().then((s) => Object.keys(s.val() ?? {})), active()]);
    return deleteRounds(ids.filter((id) => id !== current));
  }
  if (typeof round !== 'string' || !ROUND_ID.test(round)) throw new ApiError(400, 'Lanzamiento inválido.');
  if (phone !== undefined) return deletePerson(round, phone);
  if (round === (await active())) throw new ApiError(409, 'Este lanzamiento está activo. Apaga la dinámica antes de eliminarlo.');
  return deleteRounds([round]);
}
