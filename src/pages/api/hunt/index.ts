// Dinámica de íconos escondidos — público.
//   GET ?product= → { hunt } (null si esa joya no esconde nada)   POST { product, name, phone, news } → 201 { code, percent }
import { handler, json, readJson } from '../../../lib/http';
import { clientIp, rateLimiter } from '../../../lib/rate-limit';
import { visitorToken } from '../../../lib/visitor';
import { claimHunt, findHunt } from '../../../services/hunt/hunt.service';

export const prerender = false;

const limitClaims = rateLimiter(20, 'Recibimos varios intentos desde tu conexión. Intenta más tarde.');

export const GET = handler(async (ctx) => json({ hunt: await findHunt(ctx.url.searchParams.get('product') ?? '', visitorToken(ctx)) }));

export const POST = handler(async (ctx) => {
  limitClaims(clientIp(ctx.request, ctx.clientAddress));
  return json(await claimHunt(await readJson(ctx.request, 4 * 1024), visitorToken(ctx)), 201);
});
