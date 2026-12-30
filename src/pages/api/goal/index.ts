// Dinámica "Meta entre todas" — público.
//   GET → { goal } (null si no hay nada que mostrarle)   POST { name, phone, news } → 201 { goal }
import { handler, json, readJson } from '../../../lib/http';
import { clientIp, rateLimiter } from '../../../lib/rate-limit';
import { visitorToken } from '../../../lib/visitor';
import { findGoal, joinCurrentGoal } from '../../../services/goal/goal.service';

export const prerender = false;

// Más alto que en otros formularios: muchas clientas con datos móviles comparten la misma IP.
const limitJoins = rateLimiter(60, 'Recibimos varios registros desde tu conexión. Intenta más tarde.');

export const GET = handler(async (ctx) => json({ goal: await findGoal(visitorToken(ctx)) }));

export const POST = handler(async (ctx) => {
  limitJoins(clientIp(ctx.request, ctx.clientAddress));
  return json({ goal: await joinCurrentGoal(await readJson(ctx.request, 4 * 1024), visitorToken(ctx)) }, 201);
});
