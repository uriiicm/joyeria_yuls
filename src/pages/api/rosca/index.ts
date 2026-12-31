// Dinámica "Rosca de Reyes" — público.
//   GET → { rosca } (null si no hay nada que mostrarle)
//   POST { name, phone, news } → { rosca: null } si puede jugar   POST { ..., slice } → 201 { rosca } con su premio
import { handler, json, readJson } from '../../../lib/http';
import { clientIp, rateLimiter } from '../../../lib/rate-limit';
import { visitorToken } from '../../../lib/visitor';
import { findRosca, playRosca } from '../../../services/rosca/rosca.service';

export const prerender = false;

// Cada clienta envía dos veces: sus datos y su rebanada. Muchas con datos móviles comparten la misma IP.
const limitPlays = rateLimiter(120, 'Recibimos varios registros desde tu conexión. Intenta más tarde.');

export const GET = handler(async (ctx) => json({ rosca: await findRosca(visitorToken(ctx)) }));

export const POST = handler(async (ctx) => {
  limitPlays(clientIp(ctx.request, ctx.clientAddress));
  const rosca = await playRosca(await readJson(ctx.request, 4 * 1024), visitorToken(ctx));
  return json({ rosca }, rosca ? 201 : 200);
});
