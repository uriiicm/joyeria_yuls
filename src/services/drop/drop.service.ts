// Drop de temporada: nombre y fechas de apertura y cierre que alimentan la barra superior y el modal de entrada.
import { adminDb } from '../firebase/firebase-admin.service';
import { ApiError } from '../../lib/http';
import { closedAfterSave, dropPhase, type DropDates, type DropPhase } from '../../lib/utils/drop';

export interface DropSettings extends DropDates {
  name: string;
}

const SETTINGS = 'settings/drop';

export async function getDropSettings(): Promise<DropSettings> {
  const v = ((await adminDb().ref(SETTINGS).get()).val() ?? {}) as Partial<DropSettings>;
  return {
    enabled: v.enabled === true,
    name: typeof v.name === 'string' ? v.name : '',
    startsAt: typeof v.startsAt === 'number' ? v.startsAt : null,
    endsAt: typeof v.endsAt === 'number' ? v.endsAt : null,
    closedEndsAt: typeof v.closedEndsAt === 'number' ? v.closedEndsAt : null,
  };
}

export interface StoreDrop {
  phase: DropPhase;
  name: string;
  startsAt: number;
  endsAt: number;
}

/** Drop que rige la tienda. Si no se puede leer, la tienda abre normal. */
export async function getStoreDrop(): Promise<StoreDrop> {
  try {
    const d = await getDropSettings();
    return { phase: dropPhase(d, Date.now()), name: d.name, startsAt: d.startsAt ?? 0, endsAt: d.endsAt ?? 0 };
  } catch (err) {
    console.error('[drop]', err);
    return { phase: 'off', name: '', startsAt: 0, endsAt: 0 };
  }
}

/** Antes de abrir y después de cerrar, la tienda muestra la página de espera en lugar de las joyas. */
export const isStoreClosed = ({ phase }: StoreDrop) => phase === 'before' || phase === 'after';

/** Una copia guardada por una CDN no debe seguir mostrando la tienda después del cierre. */
export const storeCache = ({ phase, endsAt }: StoreDrop) =>
  phase === 'open'
    ? `public, s-maxage=${Math.min(60, Math.max(0, Math.floor((endsAt - Date.now()) / 1000)))}`
    : 'public, s-maxage=60, stale-while-revalidate=600';

export async function saveDropSettings(input: unknown): Promise<DropSettings> {
  const body = (input ?? {}) as Record<string, unknown>;
  if (typeof body.enabled !== 'boolean') throw new ApiError(400, 'Falta indicar si el drop está activo.');
  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  const date = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const startsAt = date(body.startsAt);
  const endsAt = date(body.endsAt);
  if (name.length > 60) throw new ApiError(400, 'El nombre del drop admite máximo 60 caracteres.');
  if (body.enabled && !name) throw new ApiError(400, 'Escribe el nombre del drop.');
  if (body.enabled && (endsAt === null || endsAt <= Date.now())) throw new ApiError(400, 'La fecha de cierre debe ser futura.');
  if (body.enabled && (startsAt === null || startsAt >= endsAt!)) throw new ApiError(400, 'Pon la fecha de apertura, antes de la de cierre.');

  const closedEndsAt = closedAfterSave(await getDropSettings(), { enabled: body.enabled, startsAt }, Date.now());
  const settings: DropSettings = { enabled: body.enabled, name, startsAt, endsAt, closedEndsAt };
  await adminDb().ref(SETTINGS).set(settings);
  return settings;
}
