// Apartado temporal de piezas — público. La visitante se identifica con una cookie anónima.
//   GET    → { now, holds: { [id]: { until, mine, ordered } } }
//   POST   { id }    → aparta 5 minutos (409 si otra persona la tiene o está agotada)
//   PUT    { ids[] } → amplía una vez a 30 minutos al abrir WhatsApp
//   DELETE { ids[] } → libera
import { ApiError, handler, json, readJson } from '../../lib/http';
import { clientIp, rateLimiter } from '../../lib/rate-limit';
import { visitorToken } from '../../lib/visitor';
import { assertProductId } from '../../lib/validation/product';
import { extendHolds, holdProduct, listHolds, releaseHolds } from '../../services/holds/holds.service';

export const prerender = false;

const MAX_BODY = 8 * 1024;
const limitHolds = rateLimiter(60, 'Apartaste muchas piezas en poco tiempo. Intenta más tarde.');

async function readIds(request: Request): Promise<string[]> {
  const { ids } = (await readJson<{ ids?: unknown } | null>(request, MAX_BODY)) ?? {};
  if (!Array.isArray(ids) || ids.length > 100) throw new ApiError(400, 'Lista de piezas inválida.');
  return [...new Set(ids.map(assertProductId))];
}

export const GET = handler(async (ctx) => {
  const holds = await listHolds(visitorToken(ctx));
  return json({ now: Date.now(), holds });
});

export const POST = handler(async (ctx) => {
  const body = await readJson<{ id?: unknown } | null>(ctx.request, MAX_BODY);
  const id = assertProductId(body?.id);
  limitHolds(clientIp(ctx.request, ctx.clientAddress));
  const hold = await holdProduct(id, visitorToken(ctx));
  return json({ now: Date.now(), hold });
});

export const PUT = handler(async (ctx) => {
  await extendHolds(await readIds(ctx.request), visitorToken(ctx));
  return json({ ok: true });
});

export const DELETE = handler(async (ctx) => {
  await releaseHolds(await readIds(ctx.request), visitorToken(ctx));
  return json({ ok: true });
});
