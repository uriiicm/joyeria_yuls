// Datos al día de una lista de favoritas — público, solo lo que ya muestra el catálogo.
//   GET ?list=12-15-20 → { closed, items }
import { handler, json } from '../../lib/http';
import { FALLBACK_IMAGE } from '../../lib/utils/images';
import { getStoreDrop, isStoreClosed } from '../../services/drop/drop.service';
import { listFavorites } from '../../services/products/catalog.service';

export const prerender = false;

export const GET = handler(async ({ url }) => {
  // Con el drop cerrado no se muestra ninguna joya.
  if (isStoreClosed(await getStoreDrop())) return json({ closed: true, items: [] });
  const items = await listFavorites(url.searchParams.get('list') ?? '');
  return json({
    closed: false,
    items: items.map((i) => ({
      code: i.code,
      name: i.name,
      price: i.price,
      image: i.thumbnails?.[0] ?? i.images[0] ?? FALLBACK_IMAGE,
      url: `/producto/${i.id}`,
      available: i.availability === 'available',
    })),
  });
});
