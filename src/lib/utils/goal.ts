// Reglas de la dinámica "Meta entre todas", sin dependencias (se prueban con `npm run test:goal`).

export interface GoalMember {
  name: string;
  /** Aceptó recibir novedades. */
  news: boolean;
  /** Navegador desde el que se registró. */
  token: string;
  createdAt: number;
  /** Su cupón y su descuento, cuando ya se decidió el premio. */
  code?: string;
  percent?: number;
}

/** Un lanzamiento, en `goalRounds/{id}`. El más reciente está señalado en `goal/round`. */
export interface Goal {
  name: string;
  /** Registros que hay que juntar. */
  target: number;
  /** Descuento para todas si se llega. */
  percent: number;
  /** Descuento si no se llega; 0 = sin premio. */
  consolation: number;
  closesAt: number;
  /** Al llegar a la meta, sigue recibiendo registros hasta el cierre. */
  keepOpen: boolean;
  startedAt: number;
  /** Cuándo se llegó. Desde entonces el premio ya no se pierde. */
  reachedAt?: number | null;
  endedAt?: number | null;
  people?: Record<string, GoalMember>;
}

export const memberCount = (g: Goal) => Object.keys(g.people ?? {}).length;

/** Pone al día la meta: si ya se llegó y si ya cerró. Si nada cambia, devuelve el mismo objeto. */
export function settle(g: Goal, now: number): Goal {
  const reachedAt = g.reachedAt ?? (!g.endedAt && memberCount(g) >= g.target ? now : null);
  const expired = now >= g.closesAt;
  const endedAt = g.endedAt ?? (expired ? g.closesAt : reachedAt && !g.keepOpen ? reachedAt : null);
  return reachedAt === (g.reachedAt ?? null) && endedAt === (g.endedAt ?? null) ? g : { ...g, reachedAt, endedAt };
}

/** Descuento que ya ganaron las registradas; null si todavía no se decide y 0 si no hubo premio. */
export const prizeOf = (g: Goal): number | null => (g.reachedAt ? g.percent : g.endedAt ? g.consolation : null);

export type JoinProblem = 'over' | 'phone' | 'browser';

/** Por qué no puede registrarse; null si sí puede. */
export function joinProblem(g: Goal | null, phone: string, token: string): JoinProblem | null {
  if (g?.people?.[phone]) return 'phone';
  if (g && findMember(g, token)) return 'browser';
  return !g || g.endedAt ? 'over' : null;
}

export const joinGoal = (g: Goal, phone: string, member: GoalMember): Goal =>
  settle({ ...g, people: { ...g.people, [phone]: member } }, member.createdAt);

/** Reparte los códigos entre quienes todavía no tienen cupón. */
export function giveCodes(g: Goal, codes: string[], percent: number): Goal {
  const left = [...codes];
  const people = Object.fromEntries(
    Object.entries(g.people ?? {}).map(([phone, m]) => {
      const code = m.code ?? left.shift();
      return [phone, m.code || !code ? m : { ...m, code, percent }];
    }),
  );
  return { ...g, people };
}

/** La registrada desde este navegador y qué número le tocó. */
export function findMember(g: Goal, token: string): { member: GoalMember; number: number } | null {
  const members = Object.values(g.people ?? {}).sort((a, b) => a.createdAt - b.createdAt);
  const i = members.findIndex((m) => m.token === token);
  return i < 0 ? null : { member: members[i]!, number: i + 1 };
}

/** Lo que ve la clienta. */
export interface PublicGoal {
  /** open: puede registrarse. joined: ya está dentro. won: ya tiene su cupón. */
  phase: 'open' | 'joined' | 'won';
  count: number;
  target: number;
  percent: number;
  consolation: number;
  closesAt: number;
  reached: boolean;
  /** Su lugar en la lista, si ya se registró. */
  number?: number;
  coupon?: { code: string; percent: number };
}

/** null: no hay nada que mostrarle. */
export function publicGoal(g: Goal, token: string | null): PublicGoal | null {
  const { target, percent, consolation, closesAt } = g;
  const mine = token ? findMember(g, token) : null;
  const base = { count: memberCount(g), target, percent, consolation, closesAt, reached: Boolean(g.reachedAt) };
  if (mine?.member.code) {
    return { ...base, phase: 'won', number: mine.number, coupon: { code: mine.member.code, percent: mine.member.percent ?? percent } };
  }
  if (g.endedAt) return null;
  return mine ? { ...base, phase: 'joined', number: mine.number } : { ...base, phase: 'open' };
}

const missing = (n: number) => (n === 1 ? 'Falta 1' : `Faltan ${n}`);

/** Texto y botón de la barra; se usan igual en el servidor y en el navegador. */
export function goalBar(v: PublicGoal): { text: string; action: string } {
  if (v.coupon) return { text: `Tu cupón de ${v.coupon.percent}% ya está listo`, action: 'Ver mi cupón' };
  if (v.phase === 'joined') return { text: `Ya somos ${v.count} de ${v.target}. ${missing(v.target - v.count)} para tu ${v.percent}%`, action: 'Invitar' };
  if (v.reached) return { text: `¡Llegamos a la meta! Súmate y llévate ${v.percent}%`, action: 'Quiero sumarme' };
  if (!v.count) return { text: `Si llegamos a ${v.target}, ${v.percent}% para todas`, action: 'Ser la primera' };
  return { text: `Ya ${v.count === 1 ? 'hay 1' : `somos ${v.count}`} de ${v.target}. Si llegamos, ${v.percent}% para todas`, action: 'Quiero sumarme' };
}

export const goalProgress = (v: PublicGoal) => Math.min(100, Math.round((v.count / v.target) * 100));
