// Apartado temporal de piezas únicas en `holds/{productId}`. Todo pasa por el servidor (Admin SDK)
// y cada cambio es una transacción: si dos personas tocan a la vez, solo una la aparta.
import { adminDb } from '../firebase/firebase-admin.service';
import { ApiError } from '../../lib/http';
import { claim, extend, isActive, isMine, release, type Hold } from '../../lib/utils/holds';
import { getStoreDrop, isStoreClosed } from '../drop/drop.service';
import { getCatalogItem } from '../products/catalog.service';

/** Lo que ve el navegador: nunca incluye el identificador de quien apartó. */
export interface PublicHold {
  until: number;
  mine: boolean;
  ordered: boolean;
}

const toPublic = (h: Hold, token: string): PublicHold => ({ until: h.until, mine: h.token === token, ordered: h.ordered });

// Firebase puede llamar primero con `null` aunque haya datos y reintentar con el valor real:
// por eso las reglas devuelven siempre un valor y nunca `undefined`, que cancelaría sin consultar.
async function change(id: string, fn: (h: Hold | null) => Hold | null): Promise<Hold | null> {
  const { snapshot } = await adminDb().ref(`holds/${id}`).transaction(fn);
  return snapshot.val() as Hold | null;
}

export async function listHolds(token: string): Promise<Record<string, PublicHold>> {
  const all = ((await adminDb().ref('holds').get()).val() ?? {}) as Record<string, Hold>;
  const now = Date.now();
  return Object.fromEntries(
    Object.entries(all)
      .filter(([, h]) => isActive(h, now))
      .map(([id, h]) => [id, toPublic(h, token)]),
  );
}

export async function holdProduct(id: string, token: string): Promise<PublicHold> {
  const [item, drop] = await Promise.all([getCatalogItem(id), getStoreDrop()]);
  if (isStoreClosed(drop)) throw new ApiError(409, 'El drop está cerrado. Espera a que abra para apartar piezas.', 'closed');
  if (item?.availability !== 'available') throw new ApiError(409, 'Esta pieza ya no está disponible.', 'sold_out');
  const now = Date.now();
  const hold = await change(id, (h) => claim(h, token, now));
  if (!isMine(hold, token, now)) throw new ApiError(409, 'Alguien acaba de apartar esta pieza. Si no hace su pedido, volverá a estar libre.', 'held');
  return toPublic(hold, token);
}

export async function extendHolds(ids: string[], token: string): Promise<void> {
  const now = Date.now();
  await Promise.all(ids.map((id) => change(id, (h) => extend(h, token, now))));
}

export async function releaseHolds(ids: string[], token: string): Promise<void> {
  await Promise.all(ids.map((id) => change(id, (h) => release(h, token))));
}
