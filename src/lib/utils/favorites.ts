// Lista de favoritas como texto de una liga: JOY-000012 y JOY-000015 → "12-15". Se prueba con `npm run test:favorites`.
export const MAX_FAVORITES = 50;

export const favoritesList = (codes: string[]): string => codes.map((c) => Number(c.replace(/\D/g, ''))).join('-');

/** Devuelve los códigos, sin repetir. Vacío si el texto no tiene forma de lista. */
export function parseFavorites(list: string): string[] {
  if (!/^\d{1,9}(-\d{1,9})*$/.test(list)) return [];
  return [...new Set(list.split('-').map((n) => `JOY-${n.padStart(6, '0')}`))].slice(0, MAX_FAVORITES);
}
