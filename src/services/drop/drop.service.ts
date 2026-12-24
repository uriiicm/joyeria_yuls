// Drop de temporada: nombre y fecha de cierre que alimentan la barra superior y el modal de entrada.
import { adminDb } from '../firebase/firebase-admin.service';
import { ApiError } from '../../lib/http';

export interface DropSettings {
  enabled: boolean;
  name: string;
  endsAt: number | null;
}

const SETTINGS = 'settings/drop';

export async function getDropSettings(): Promise<DropSettings> {
  const v = ((await adminDb().ref(SETTINGS).get()).val() ?? {}) as Partial<DropSettings>;
  return {
    enabled: v.enabled === true,
    name: typeof v.name === 'string' ? v.name : '',
    endsAt: typeof v.endsAt === 'number' ? v.endsAt : null,
  };
}

/** El drop vigente, o null si está apagado, ya cerró o no se pudo leer (la tienda debe cargar igual). */
export async function getActiveDrop(): Promise<{ name: string; endsAt: number } | null> {
  try {
    const { enabled, name, endsAt } = await getDropSettings();
    return enabled && endsAt !== null && endsAt > Date.now() ? { name, endsAt } : null;
  } catch (err) {
    console.error('[drop]', err);
    return null;
  }
}

export async function saveDropSettings(input: unknown): Promise<DropSettings> {
  const body = (input ?? {}) as Record<string, unknown>;
  if (typeof body.enabled !== 'boolean') throw new ApiError(400, 'Falta indicar si el drop está activo.');
  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  const endsAt = typeof body.endsAt === 'number' && Number.isFinite(body.endsAt) ? body.endsAt : null;
  if (name.length > 60) throw new ApiError(400, 'El nombre del drop admite máximo 60 caracteres.');
  if (body.enabled && !name) throw new ApiError(400, 'Escribe el nombre del drop.');
  if (body.enabled && (endsAt === null || endsAt <= Date.now())) throw new ApiError(400, 'La fecha de cierre debe ser futura.');

  const settings: DropSettings = { enabled: body.enabled, name, endsAt };
  await adminDb().ref(SETTINGS).set(settings);
  return settings;
}
