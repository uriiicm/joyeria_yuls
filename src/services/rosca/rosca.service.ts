// Dinámica "Rosca de Reyes": la clienta deja sus datos, elige una rebanada y recibe un cupón con un descuento al azar.
// El premio lo decide el servidor, no la rebanada. Cada lanzamiento, con sus personas, está en `roscaRounds/{id}`;
// `rosca/round` guarda cuál es el más reciente. Solo el servidor los lee y escribe.
import { randomInt } from 'node:crypto';
import { adminDb } from '../firebase/firebase-admin.service';
import { ApiError } from '../../lib/http';
import {
  addPlayer,
  drawPrize,
  isOver,
  prizesProblem,
  publicRosca,
  roscaProblem,
  SLICES,
  type Monito,
  type Prize,
  type PublicRosca,
  type Rosca,
  type RoscaPlayer,
  type RoscaProblem,
} from '../../lib/utils/rosca';
import { createNamedCoupons, discardCoupon, intBetween, isCouponAvailable } from '../coupons/coupons.service';
import { cleanName, normalizeWhatsapp } from '../membership/membership.service';

/** Una participante, como la ve la administradora. */
export interface RoscaPerson extends Omit<RoscaPlayer, 'token'> {
  phone: string;
}

/** Un lanzamiento del historial. */
export interface RoscaRound extends Omit<Rosca, 'people'> {
  id: string;
  active: boolean;
  /** Para el historial: cuándo empieza o empezó. */
  startedAt: number;
  people: RoscaPerson[];
}

const currentRef = () => adminDb().ref('rosca/round');
const roundRef = (id = '') => adminDb().ref(`roscaRounds/${id}`);

// Firebase puede llamar primero con `null` aunque haya datos: se devuelve tal cual y reintenta con el valor real.
// `false`: sin eso, otra petición simultánea podría leer ese `null` provisional y creer que ya no hay dinámica.
async function change(id: string, fn: (r: Rosca) => Rosca): Promise<Rosca | null> {
  return (await roundRef(id).transaction((r: Rosca | null) => r && fn(r), undefined, false)).snapshot.val() as Rosca | null;
}

async function readCurrent(): Promise<{ id: string; rosca: Rosca } | null> {
  const id = (await currentRef().get()).val() as string | null;
  const rosca = id && ((await roundRef(id).get()).val() as Rosca | null);
  return id && rosca ? { id, rosca } : null;
}

export async function findRosca(token: string | null): Promise<PublicRosca | null> {
  const current = await readCurrent();
  const view = current && publicRosca(current.id, current.rosca, token, Date.now());
  // Con el cupón usado o cancelado ya no hay nada que recordarle.
  return view?.won && !(await isCouponAvailable(view.won.code)) ? null : view;
}

const PROBLEMS: Record<RoscaProblem, string> = {
  soon: 'La rosca todavía no se parte. ¡Vuelve pronto!',
  over: 'La rosca ya se acabó. ¡Gracias por venir!',
  phone: 'Ese número ya partió su rebanada. Es una por persona.',
  browser: 'Ya partiste tu rebanada desde este celular. Es una por persona.',
};
const refuse = (problem: RoscaProblem) => new ApiError(409, PROBLEMS[problem], problem);

/** Sin `slice` solo revisa que pueda jugar, para avisarle antes de partir. Con `slice` le da su premio. */
export async function playRosca(input: unknown, token: string): Promise<PublicRosca | null> {
  const body = (input ?? {}) as Record<string, unknown>;
  const name = cleanName(body.name, 'nombre');
  // Los celulares de México también se escriben con 521: es el mismo número.
  const phone = normalizeWhatsapp(body.phone).replace(/^521(\d{10})$/, '52$1');
  const slice = body.slice === undefined ? null : intBetween(body.slice, 0, SLICES - 1, 'Elige una rebanada.');

  let current = await readCurrent();
  // Si se cortó la conexión al recibirlo, la misma persona puede volver a enviarlo.
  if (current?.rosca.people?.[phone]?.token !== token) {
    const early = roscaProblem(current?.rosca ?? null, phone, token, Date.now());
    if (early) throw refuse(early);
    if (slice === null) return null;
    for (let done = false; !done; ) {
      if (!current) throw refuse('over');
      const { id, rosca } = current;
      const prize = drawPrize(rosca, randomInt);
      // El cupón se crea antes de anotarla: nadie recibe un código que no existe.
      const [code] = (await createNamedCoupons(prize.percent, [name], rosca.validUntil)) as [string];
      const player: RoscaPlayer = { name, news: body.news === true, token, createdAt: Date.now(), slice, ...prize, code, validUntil: rosca.validUntil };
      let problem: RoscaProblem | null = null;
      try {
        const saved = await change(id, (r) => {
          problem = roscaProblem(r, phone, token, Date.now());
          return problem ? r : (addPlayer(r, phone, player) ?? r);
        });
        done = saved?.people?.[phone]?.code === code;
        if (!saved) problem = 'over';
      } finally {
        if (!done) await discardCoupon(code);
      }
      if (problem) throw refuse(problem);
      // Otra persona se llevó el último monito en ese instante: se saca otro premio.
      if (!done) current = await readCurrent();
    }
  }
  const view = await findRosca(token);
  if (!view) throw new ApiError(409, 'Tu cupón ya se usó o venció. ¡Gracias por jugar!', 'over');
  return view;
}

// ---------- Administradora ----------

/** Historial, del lanzamiento más reciente al más antiguo. El primero puede seguir activo. */
export async function listRoscaRounds(): Promise<RoscaRound[]> {
  const now = Date.now();
  return Object.entries(((await roundRef().get()).val() ?? {}) as Record<string, Rosca>)
    .map(([id, { people, ...r }]) => ({
      id,
      ...r,
      active: !isOver(r, now),
      startedAt: r.startsAt,
      endedAt: r.endedAt ?? (isOver(r, now) ? r.closesAt : null),
      people: Object.entries(people ?? {})
        .map(([phone, { token: _, ...p }]) => ({ phone, ...p }))
        .sort((a, b) => b.createdAt - a.createdAt),
    }))
    .sort((a, b) => Number(b.id) - Number(a.id));
}

const date = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** `round` es el lanzamiento que se está editando; null para empezar uno nuevo. */
export async function saveRosca(input: unknown): Promise<void> {
  const body = (input ?? {}) as Record<string, unknown>;
  if (typeof body.enabled !== 'boolean') throw new ApiError(400, 'Falta indicar si la dinámica está activa.');
  const now = Date.now();
  const current = await readCurrent();
  const active = current && !isOver(current.rosca, now) ? current.id : null;
  // Pudo cambiar en otra pestaña: guardar no debe lanzar otra sin querer.
  if ((body.round ?? null) !== active) throw new ApiError(409, 'La dinámica cambió mientras tenías esta página abierta. Recárgala para ver cómo quedó.');

  if (!body.enabled) {
    // Programada y apagada antes de empezar: no hubo lanzamiento que guardar.
    if (active && now < current!.rosca.startsAt && !current!.rosca.people) await roundRef(active).remove();
    else if (active) await change(active, (r) => ({ ...r, endedAt: r.endedAt ?? now }));
    return;
  }
  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  if (name.length > 60) throw new ApiError(400, 'El nombre admite máximo 60 caracteres.');
  const problem = prizesProblem(body.prizes, body.monito);
  if (problem) throw new ApiError(400, problem);
  const prizes = (body.prizes as Prize[]).map(({ percent, chance }) => ({ percent, chance })).sort((a, b) => a.percent - b.percent);
  const { percent, chance, max } = body.monito as Monito;
  const startsAt = date(body.startsAt);
  const closesAt = date(body.closesAt);
  const validUntil = date(body.validUntil);
  if (startsAt === null || closesAt === null || validUntil === null) throw new ApiError(400, 'Pon las tres fechas: cuándo empieza, cuándo termina y hasta cuándo sirven los cupones.');
  if (closesAt <= now) throw new ApiError(400, 'La fecha en que termina debe ser futura.');
  if (startsAt >= closesAt) throw new ApiError(400, 'Debe empezar antes de terminar.');
  if (validUntil < closesAt) throw new ApiError(400, 'Los cupones deben servir al menos hasta que termine la dinámica.');

  const settings = { name, prizes, monito: { percent, chance, max }, startsAt, closesAt, validUntil };
  if (active) {
    await change(active, (r) => (isOver(r, now) ? r : { ...r, ...settings }));
    return;
  }
  const id = String(now);
  await roundRef(id).set({ ...settings, monitos: 0 });
  await currentRef().set(id);
}

/** `{ round, phone }` borra a una persona, `{ round }` un lanzamiento y `{ all: true }` todos los terminados. */
export async function deleteRoscaHistory(input: unknown): Promise<void> {
  const { round, phone, all } = (input ?? {}) as Record<string, unknown>;
  const rounds = await listRoscaRounds();
  if (all === true && round === undefined) {
    const ended = rounds.filter((r) => !r.active);
    if (ended.length) await roundRef().update(Object.fromEntries(ended.map((r) => [r.id, null])));
    return;
  }
  const target = rounds.find((r) => r.id === round);
  if (!target) throw new ApiError(404, 'Ese lanzamiento ya no existe.');
  if (phone !== undefined) {
    if (!target.people.some((p) => p.phone === phone)) throw new ApiError(404, 'Esa persona ya no está en la lista.');
    return roundRef(`${target.id}/people/${phone as string}`).remove();
  }
  if (target.active) throw new ApiError(409, 'Este lanzamiento está activo. Apaga la dinámica antes de eliminarlo.');
  return roundRef(target.id).remove();
}
