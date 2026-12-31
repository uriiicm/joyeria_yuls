// Reglas de la dinámica "Rosca de Reyes", sin dependencias (se prueban con `npm run test:rosca`).

export const SLICES = 8;
export const MAX_PERCENT = 90;
export const MAX_PRIZES = 6;

/** Un descuento y a cuántas de cada 100 clientas les sale. */
export interface Prize {
  percent: number;
  chance: number;
}
/** El monito: el premio mayor. Con `chance` 0 no hay; al llegar a `max` ya no sale. */
export interface Monito extends Prize {
  max: number;
}

export const DEFAULT_PRIZES: Prize[] = [
  { percent: 5, chance: 50 },
  { percent: 10, chance: 35 },
  { percent: 15, chance: 12 },
];
export const DEFAULT_MONITO: Monito = { percent: 20, chance: 3, max: 5 };

export interface RoscaPlayer {
  name: string;
  /** Aceptó recibir novedades. */
  news: boolean;
  /** Navegador desde el que jugó. */
  token: string;
  createdAt: number;
  /** Rebanada que eligió, desde 0. */
  slice: number;
  percent: number;
  monito: boolean;
  code: string;
  /** Hasta cuándo sirve su cupón; cambiarlo en el panel no la afecta. */
  validUntil: number;
}

/** Un lanzamiento, en `roscaRounds/{id}`. El más reciente está señalado en `rosca/round`. */
export interface Rosca {
  name: string;
  prizes: Prize[];
  monito: Monito;
  startsAt: number;
  closesAt: number;
  /** Hasta cuándo sirven los cupones. */
  validUntil: number;
  /** Monitos que ya salieron. Se cuenta aparte: borrar a una persona no libera otro. */
  monitos: number;
  endedAt?: number | null;
  people?: Record<string, RoscaPlayer>;
}

export const isOver = (r: Rosca, now: number) => Boolean(r.endedAt) || now >= r.closesAt;
export const monitoLeft = (r: Pick<Rosca, 'monito' | 'monitos'>) => r.monito.chance > 0 && r.monitos < r.monito.max;

export interface Drawn {
  percent: number;
  monito: boolean;
}

/** Saca un premio al azar según las probabilidades. Sin monitos, su parte se reparte entre los demás. */
export function drawPrize(r: Pick<Rosca, 'prizes' | 'monito' | 'monitos'>, random: (max: number) => number): Drawn {
  const options = [...r.prizes.map((p) => ({ ...p, monito: false })), ...(monitoLeft(r) ? [{ ...r.monito, monito: true }] : [])];
  let n = random(options.reduce((sum, o) => sum + o.chance, 0));
  const won = options.find((o) => (n -= o.chance) < 0)!;
  return { percent: won.percent, monito: won.monito };
}

export const chanceSum = (prizes: Prize[], monito: Prize) => prizes.reduce((sum, p) => sum + p.chance, monito.chance);
/** Descuento promedio que se regala, con un decimal. */
export const averagePercent = (prizes: Prize[], monito: Prize) =>
  Math.round((prizes.reduce((sum, p) => sum + p.percent * p.chance, monito.percent * monito.chance) / Math.max(1, chanceSum(prizes, monito))) * 10) / 10;

const isInt = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** Qué hay que corregir en los premios; null si están bien. Se usa igual en el panel y en el servidor. */
export function prizesProblem(prizes: unknown, monito: unknown): string | null {
  if (!Array.isArray(prizes) || !prizes.length || prizes.length > MAX_PRIZES) return `Pon entre 1 y ${MAX_PRIZES} premios.`;
  const m = (monito ?? {}) as Partial<Monito>;
  for (const p of prizes as (Partial<Prize> | null)[]) {
    if (!isInt(p?.percent, 1, MAX_PERCENT)) return `Cada descuento debe ser un número entero entre 1 y ${MAX_PERCENT}.`;
    if (!isInt(p.chance, 1, 100)) return 'A cada premio le debe tocar al menos a 1 de cada 100 clientas. Quita los que no quieras dar.';
  }
  if (!isInt(m.chance, 0, 99)) return 'Revisa a cuántas de cada 100 les sale el monito. Con 0 no sale.';
  if (!isInt(m.percent, 1, MAX_PERCENT)) return `El descuento del monito debe ser un número entero entre 1 y ${MAX_PERCENT}.`;
  if (!isInt(m.max, 1, 500)) return 'El máximo de monitos debe ser un número entero entre 1 y 500.';
  const sum = chanceSum(prizes as Prize[], m as Monito);
  return sum === 100 ? null : `Las clientas deben sumar 100 y ahora suman ${sum}.`;
}

export type RoscaProblem = 'soon' | 'over' | 'phone' | 'browser';

export const findPlayer = (r: Rosca, token: string): RoscaPlayer | null => Object.values(r.people ?? {}).find((p) => p.token === token) ?? null;

/** Por qué no puede partir la rosca; null si sí puede. */
export function roscaProblem(r: Rosca | null, phone: string, token: string, now: number): RoscaProblem | null {
  if (!r || isOver(r, now)) return 'over';
  if (now < r.startsAt) return 'soon';
  if (r.people?.[phone]) return 'phone';
  return findPlayer(r, token) ? 'browser' : null;
}

/** Anota su rebanada. null si le tocó un monito y otra persona se llevó el último: hay que sacar otro premio. */
export function addPlayer(r: Rosca, phone: string, player: RoscaPlayer): Rosca | null {
  if (player.monito && !monitoLeft(r)) return null;
  return { ...r, monitos: r.monitos + (player.monito ? 1 : 0), people: { ...r.people, [phone]: player } };
}

/** Lo que le tocó. También se guarda en su navegador. */
export interface RoscaWon extends Drawn {
  slice: number;
  code: string;
  validUntil: number;
}

/** Lo que ve la clienta. */
export interface PublicRosca {
  id: string;
  /** open: puede partirla. won: ya tiene su cupón. */
  phase: 'open' | 'won';
  /** El descuento más alto que todavía puede salir. */
  upTo: number;
  won?: RoscaWon;
}

/** null: no hay nada que mostrarle. */
export function publicRosca(id: string, r: Rosca, token: string | null, now: number): PublicRosca | null {
  const base = { id, upTo: Math.max(...r.prizes.map((p) => p.percent), monitoLeft(r) ? r.monito.percent : 0) };
  const p = token ? findPlayer(r, token) : null;
  if (p) return now < p.validUntil ? { ...base, phase: 'won', won: { slice: p.slice, percent: p.percent, monito: p.monito, code: p.code, validUntil: p.validUntil } } : null;
  return now < r.startsAt || isOver(r, now) ? null : { ...base, phase: 'open' };
}

/** Candado ligero: si este navegador ya partió esta rosca, le toca lo mismo aunque el servidor no lo reconozca. */
export function withSaved(v: PublicRosca | null, saved: unknown): PublicRosca | null {
  const s = saved as Partial<RoscaWon & { round: string }> | null;
  if (v?.phase !== 'open' || !s || s.round !== v.id) return v;
  if (typeof s.code !== 'string' || !isInt(s.slice, 0, SLICES - 1) || !isInt(s.percent, 1, MAX_PERCENT) || typeof s.validUntil !== 'number') return v;
  return { ...v, phase: 'won', won: { slice: s.slice, percent: s.percent, monito: s.monito === true, code: s.code, validUntil: s.validUntil } };
}

/** Texto y botón de la invitación; se usan igual en el servidor y en el navegador. */
export function roscaInvite(v: PublicRosca): { title: string; text: string; action: string } {
  if (v.won) return { title: v.won.monito ? '¡Te salió el monito!' : 'Ya partiste la rosca', text: `Tu cupón de ${v.won.percent}% ya está listo`, action: 'Ver mi cupón' };
  return { title: 'Parte la rosca', text: `Elige tu rebanada y gana hasta ${v.upTo}%`, action: 'Partir la rosca' };
}
