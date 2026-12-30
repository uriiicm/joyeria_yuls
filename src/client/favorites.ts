// Favoritas de la visitante: solo los códigos, en su navegador. Precio y disponibilidad se piden al abrir la lista.
import { MAX_FAVORITES } from '../lib/utils/favorites';
import { toast } from './ui';

const KEY = 'joyeria-favorites-v1';
export const FAVORITES_EVENT = 'favorites:change';
/** Solo cuando la visitante guarda una joya; se emite después de FAVORITES_EVENT. */
export const FAVORITE_ADDED_EVENT = 'favorites:added';

function read(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((c): c is string => typeof c === 'string' && /^JOY-\d{6,9}$/.test(c)) : [];
  } catch {
    return [];
  }
}

// En memoria por si localStorage no está disponible.
let codes = read();
export const currentFavorites = () => codes;

export function saveFavorites(next: string[]) {
  codes = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(codes));
  } catch {
    // Se queda solo en memoria durante esta visita.
  }
  window.dispatchEvent(new CustomEvent(FAVORITES_EVENT));
}

export function toggleFavorite(code: string) {
  if (codes.includes(code)) return saveFavorites(codes.filter((c) => c !== code));
  if (codes.length >= MAX_FAVORITES) return toast(`Tu lista admite hasta ${MAX_FAVORITES} joyas. Quita alguna para agregar esta.`, 'error');
  saveFavorites([...codes, code]);
  window.dispatchEvent(new CustomEvent(FAVORITE_ADDED_EVENT));
}

// Sincroniza pestañas abiertas.
window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  codes = read();
  window.dispatchEvent(new CustomEvent(FAVORITES_EVENT));
});
