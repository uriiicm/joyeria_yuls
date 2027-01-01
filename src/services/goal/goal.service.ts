// Dinámica "Meta entre todas": las clientas se registran y, si juntas llegan a la meta, todas reciben un cupón.
// Cada lanzamiento, con sus personas, está en `goalRounds/{id}`; `goal/round` señala el más reciente.
// Solo el servidor los lee y escribe. El cierre no usa tareas programadas: se resuelve en la primera consulta posterior.
import { adminDb } from '../firebase/firebase-admin.service';
import { ApiError } from '../../lib/http';
import { giveCodes, joinGoal, joinProblem, prizeOf, publicGoal, settle, type Goal, type GoalMember, type JoinProblem, type PublicGoal } from '../../lib/utils/goal';
import { createNamedCoupons, discardCoupon, intBetween, isCouponAvailable } from '../coupons/coupons.service';
import { cleanName, normalizeWhatsapp } from '../membership/membership.service';

/** Una registrada, como la ve la administradora. */
export interface GoalPerson extends Omit<GoalMember, 'token'> {
  phone: string;
}

/** Un lanzamiento del historial. */
export interface GoalRound extends Omit<Goal, 'people'> {
  id: string;
  active: boolean;
  people: GoalPerson[];
}

const currentRef = () => adminDb().ref('goal/round');
const roundRef = (id = '') => adminDb().ref(`goalRounds/${id}`);

// Firebase puede llamar primero con `null` aunque haya datos: se devuelve tal cual y reintenta con el valor real.
// `false`: sin eso, otra petición simultánea podría leer ese `null` provisional y creer que ya no hay dinámica.
async function change(id: string, fn: (g: Goal) => Goal): Promise<Goal | null> {
  return (await roundRef(id).transaction((g: Goal | null) => g && fn(g), undefined, false)).snapshot.val() as Goal | null;
}

const waiting = (g: Goal) => Object.entries(g.people ?? {}).filter(([, m]) => !m.code);

/** Cierra la meta si ya tocaba y entrega los cupones que falten. Se puede repetir sin duplicar premios. */
async function bringUpToDate(id: string, goal: Goal): Promise<Goal | null> {
  const now = Date.now();
  let g: Goal | null = settle(goal, now) === goal ? goal : await change(id, (x) => settle(x, now));
  const percent = g && prizeOf(g);
  if (!g || !percent) return g;
  const people = waiting(g);
  if (!people.length) return g;

  // Los cupones se crean antes de anotarlos: nadie recibe un código que no existe.
  const codes = await createNamedCoupons(percent, people.map(([, m]) => m.name));
  // Cada cupón lleva el nombre de su dueña: se entrega por teléfono, aunque otra se registre mientras tanto.
  const byPhone = Object.fromEntries(people.map(([phone], i) => [phone, codes[i]!]));
  let given = new Set<string | undefined>();
  try {
    g = await change(id, (x) => giveCodes(x, byPhone, percent));
    given = new Set(Object.values(g?.people ?? {}).map((m) => m.code));
  } finally {
    // Si otra visita los entregó al mismo tiempo, los de aquí sobran.
    await Promise.all(codes.filter((c) => !given.has(c)).map(discardCoupon));
  }
  return g;
}

async function readCurrent(): Promise<{ id: string; goal: Goal } | null> {
  const id = (await currentRef().get()).val() as string | null;
  const saved = id && ((await roundRef(id).get()).val() as Goal | null);
  const goal = id && saved ? await bringUpToDate(id, saved) : null;
  return id && goal ? { id, goal } : null;
}

export async function findGoal(token: string | null): Promise<PublicGoal | null> {
  const current = await readCurrent();
  const view = current && publicGoal(current.goal, token);
  // Con el cupón usado o cancelado ya no hay nada que recordarle.
  return view?.coupon && !(await isCouponAvailable(view.coupon.code)) ? null : view;
}

const PROBLEMS: Record<JoinProblem, string> = {
  over: 'La dinámica ya terminó. ¡Gracias por querer sumarte!',
  phone: 'Ese número ya está registrado. Te enviaremos tu cupón por WhatsApp.',
  browser: 'Ya te registraste desde este celular. Es un registro por persona.',
};

export async function joinCurrentGoal(input: unknown, token: string): Promise<PublicGoal> {
  const body = (input ?? {}) as Record<string, unknown>;
  const name = cleanName(body.name, 'nombre');
  // Los celulares de México también se escriben con 521: es el mismo número.
  const phone = normalizeWhatsapp(body.phone).replace(/^521(\d{10})$/, '52$1');

  const current = await readCurrent();
  // Si se cortó la conexión al registrarse, la misma persona puede volver a enviarlo.
  if (current?.goal.people?.[phone]?.token !== token) {
    let problem = joinProblem(current?.goal ?? null, phone, token);
    if (current && !problem) {
      const member: GoalMember = { name, news: body.news === true, token, createdAt: Date.now() };
      const saved = await change(current.id, (g) => {
        const latest = settle(g, member.createdAt);
        problem = joinProblem(latest, phone, token);
        return problem ? latest : joinGoal(latest, phone, member);
      });
      if (!saved) problem = 'over';
    }
    if (problem) throw new ApiError(409, PROBLEMS[problem], problem);
  }
  // Si con ella se llegó a la meta, aquí mismo se entregan los cupones.
  const view = await findGoal(token);
  if (!view) throw new ApiError(409, PROBLEMS.over, 'over');
  return view;
}

// ---------- Administradora ----------

/** Historial, del lanzamiento más reciente al más antiguo. El primero puede seguir activo. */
export async function listGoalRounds(): Promise<GoalRound[]> {
  await readCurrent();
  return Object.entries(((await roundRef().get()).val() ?? {}) as Record<string, Goal>)
    .map(([id, { people, ...g }]) => ({
      id,
      ...g,
      active: !g.endedAt,
      people: Object.entries(people ?? {})
        .map(([phone, { token: _, ...m }]) => ({ phone, ...m }))
        .sort((a, b) => b.createdAt - a.createdAt),
    }))
    .sort((a, b) => b.startedAt - a.startedAt);
}

/** `round` es el lanzamiento que se está editando; null para empezar uno nuevo. */
export async function saveGoal(input: unknown): Promise<void> {
  const body = (input ?? {}) as Record<string, unknown>;
  if (typeof body.enabled !== 'boolean') throw new ApiError(400, 'Falta indicar si la dinámica está activa.');
  const now = Date.now();
  const current = await readCurrent();
  const active = current && !current.goal.endedAt ? current.id : null;
  // Pudo cerrarse mientras la administradora tenía la página abierta: guardar no debe lanzar otra sin querer.
  if ((body.round ?? null) !== active) throw new ApiError(409, 'La dinámica cambió mientras tenías esta página abierta. Recárgala para ver cómo quedó.');

  if (!body.enabled) {
    if (!active) return;
    const closed = await change(active, (g) => {
      const latest = settle(g, now);
      return { ...latest, endedAt: latest.endedAt ?? now };
    });
    if (closed) await bringUpToDate(active, closed);
    return;
  }

  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  if (name.length > 60) throw new ApiError(400, 'El nombre admite máximo 60 caracteres.');
  const target = intBetween(body.target, 2, 500, 'La meta debe ser de 2 a 500 registros.');
  const percent = intBetween(body.percent, 1, 90, 'El descuento debe ser un número entero entre 1 y 90.');
  const consolation = intBetween(body.consolation, 0, 90, 'El premio menor debe ser un número entero entre 0 y 90.');
  if (consolation >= percent) throw new ApiError(400, 'El premio menor debe ser más bajo que el descuento de la meta.');
  const { closesAt } = body;
  if (typeof closesAt !== 'number' || !Number.isFinite(closesAt) || closesAt <= now) throw new ApiError(400, 'La fecha de cierre debe ser futura.');

  const settings = { name, target, percent, consolation, closesAt, keepOpen: body.keepOpen === true };
  if (active) {
    const saved = await change(active, (g) => (g.endedAt ? g : settle({ ...g, ...settings }, now)));
    if (saved) await bringUpToDate(active, saved);
    return;
  }
  const id = String(now);
  await roundRef(id).set({ ...settings, startedAt: now });
  await currentRef().set(id);
}

/** `{ round, phone }` borra a una persona, `{ round }` un lanzamiento y `{ all: true }` todos los terminados. */
export async function deleteGoalHistory(input: unknown): Promise<void> {
  const { round, phone, all } = (input ?? {}) as Record<string, unknown>;
  const rounds = await listGoalRounds();
  if (all === true && round === undefined) {
    const ended = rounds.filter((r) => !r.active);
    if (ended.length) await roundRef().update(Object.fromEntries(ended.map((r) => [r.id, null])));
    return;
  }
  const target = rounds.find((r) => r.id === round);
  if (!target) throw new ApiError(404, 'Ese lanzamiento ya no existe.');
  if (phone !== undefined) {
    if (!target.people.some((p) => p.phone === phone)) throw new ApiError(404, 'Esa persona ya no está en la lista.');
    return roundRef(`${target.id}/people/${phone}`).remove();
  }
  if (target.active) throw new ApiError(409, 'Este lanzamiento está activo. Apaga la dinámica antes de eliminarlo.');
  return roundRef(target.id).remove();
}
