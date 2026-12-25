// Lectura del catálogo público (solo datos de `catalog/`, nunca de `products/`).
import { adminDb } from '../firebase/firebase-admin.service';
import { parseFavorites } from '../../lib/utils/favorites';
import type { CatalogItem } from '../../types/product';

function normalize(item: CatalogItem): CatalogItem {
  const images = item.images ?? [];
  return {
    ...item,
    description: item.description ?? '',
    apparentMaterial: item.apparentMaterial ?? '',
    colors: item.colors ?? [],
    stone: item.stone ?? null,
    style: item.style ?? '',
    features: item.features ?? [],
    images,
    thumbnails: item.thumbnails ?? images,
  };
}

export async function listCatalog(): Promise<CatalogItem[]> {
  const snap = await adminDb().ref('catalog').get();
  const items = Object.values((snap.val() ?? {}) as Record<string, CatalogItem>).map(normalize);
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getCatalogItem(id: string): Promise<CatalogItem | null> {
  if (!/^[A-Za-z0-9_-]{10,40}$/.test(id)) return null;
  const snap = await adminDb().ref(`catalog/${id}`).get();
  return snap.exists() ? normalize(snap.val() as CatalogItem) : null;
}

/** Joyas de una lista de favoritas, en el orden de la lista. Omite las que ya no están en el catálogo. */
export async function listFavorites(list: string): Promise<CatalogItem[]> {
  const codes = parseFavorites(list);
  if (!codes.length) return [];
  const byCode = new Map((await listCatalog()).map((i) => [i.code, i]));
  return codes.flatMap((code) => byCode.get(code) ?? []);
}
