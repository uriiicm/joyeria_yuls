// Fechas del drop, sin dependencias (se prueban con `npm run test:coupons`).
export interface DropDates {
  enabled: boolean;
  startsAt: number | null;
  endsAt: number | null;
}

/** off: sin drop, tienda normal. before y after: tienda cerrada con la página de espera. */
export type DropPhase = 'off' | 'before' | 'open' | 'after';

export function dropPhase(d: DropDates, now: number): DropPhase {
  if (!d.enabled || d.endsAt === null) return 'off';
  if (d.endsAt <= now) return 'after';
  return (d.startsAt ?? 0) > now ? 'before' : 'open';
}
