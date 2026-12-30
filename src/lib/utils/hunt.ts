// Reglas de la dinámica de íconos escondidos, sin dependencias (se prueban con `npm run test:hunt`).

export const HUNT_ICONS = ['mariposa', 'corona', 'estrella', 'cupido'] as const;
export type HuntIcon = (typeof HUNT_ICONS)[number];

/** Lugar del ícono sobre la foto, en % desde la izquierda y desde arriba. */
export interface HuntSpot {
  x: number;
  y: number;
}

/** Registro en `hunt`. Cada vez que se activa empieza un lanzamiento nuevo, sin participantes. */
export interface Hunt {
  /** Lanzamiento al que pertenece, en `huntRounds/{round}`. */
  round: string;
  enabled: boolean;
  icon: HuntIcon;
  percent: number;
  /** Cupones del lanzamiento. */
  total: number;
  /** Joyas que esconden un ícono en este momento. */
  spots?: Record<string, HuntSpot>;
  /** Quién ya ganó en este lanzamiento, por teléfono. */
  claims?: Record<string, { token: string; code: string }>;
}

type Random = (max: number) => number;

export const claimedCount = (h: Hunt) => Object.keys(h.claims ?? {}).length;
export const alreadyWon = (h: Hunt, token: string) => Object.values(h.claims ?? {}).some((c) => c.token === token);

/** Cerca de las orillas de la foto, para no tapar la joya, que va al centro. */
function randomSpot(random: Random): HuntSpot {
  const along = 12 + random(77);
  const edge = random(2) ? 12 : 88;
  return random(2) ? { x: along, y: edge } : { x: edge, y: along };
}

/**
 * Deja un ícono por cada cupón que falta, pero nunca en más de una de cada tres joyas: si no, no habría
 * nada que buscar. Conserva los que siguen en una joya disponible y reparte los demás al azar.
 */
export function arrange(h: Hunt, available: string[], random: Random, exclude?: string): Hunt {
  const target = h.enabled ? Math.min(h.total - claimedCount(h), Math.ceil(available.length / 3)) : 0;
  const spots = Object.fromEntries(
    Object.entries(h.spots ?? {})
      .filter(([id]) => id !== exclude && available.includes(id))
      .slice(0, Math.max(0, target)),
  );
  const free = available.filter((id) => !spots[id] && (id !== exclude || available.length === 1));
  while (Object.keys(spots).length < target && free.length) {
    spots[free.splice(random(free.length), 1)[0]!] = randomSpot(random);
  }
  return { ...h, spots };
}

export type ClaimProblem = 'over' | 'moved' | 'repeated';

/** Por qué esta persona no puede ganar con ese ícono; null si sí puede. */
export function claimProblem(h: Hunt | null, product: string, phone: string, token: string): ClaimProblem | null {
  if (h && (h.claims?.[phone] || alreadyWon(h, token))) return 'repeated';
  if (!h?.enabled || claimedCount(h) >= h.total) return 'over';
  return h.spots?.[product] ? null : 'moved';
}

/** Anota a la ganadora y esconde el ícono en otra joya. Con el último cupón, la dinámica se apaga sola. */
export function claimSpot(h: Hunt, product: string, phone: string, token: string, code: string, available: string[], random: Random): Hunt {
  const next: Hunt = { ...h, claims: { ...h.claims, [phone]: { token, code } } };
  next.enabled = claimedCount(next) < next.total;
  return arrange(next, available, random, product);
}
