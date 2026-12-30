// GET /api/download?key=products/...&name=JOY-000001-product — sirve una imagen de R2 como descarga.
// El bucket público no envía CORS, así que el navegador no puede bajarla directo con un nombre propio.
// Las imágenes ya son públicas en R2; solo se aceptan claves de productos y de la sección Contenido.
import { handler, ApiError } from '../../lib/http';
import { fetchStoredImage } from '../../services/storage/r2.service';

export const prerender = false;

const KEY_RE = /^(products\/[\w-]+\/(original|generated)|content\/\d+)\/[\w.-]+\.(jpe?g|png|webp)$/;

export const GET = handler(async ({ url }) => {
  const key = url.searchParams.get('key') ?? '';
  if (!KEY_RE.test(key) || key.includes('..')) throw new ApiError(400, 'Imagen inválida.');
  const ext = key.split('.').pop()!;
  const name = (url.searchParams.get('name') ?? 'joya').replace(/[^\w-]/g, '').slice(0, 60) || 'joya';
  const image = await fetchStoredImage(key).catch(() => {
    throw new ApiError(404, 'No se encontró la imagen.');
  });
  return new Response(Buffer.from(image.bytes), {
    headers: {
      'Content-Type': image.contentType,
      'Content-Disposition': `attachment; filename="${name}.${ext}"`,
      'Cache-Control': 'private, max-age=300',
    },
  });
});
