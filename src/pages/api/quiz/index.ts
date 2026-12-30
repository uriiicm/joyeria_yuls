// Dinámica "¿Qué joya eres?" — público.
//   GET → { quiz } (null si no hay nada que mostrarle)   GET ?picks=perla → { picks }, joyas de ese estilo
//   POST { answers, name, phone, instagram, news } → 201 { quiz }
import { handler, json, readJson } from '../../../lib/http';
import { clientIp, rateLimiter } from '../../../lib/rate-limit';
import { visitorToken } from '../../../lib/visitor';
import { findQuiz, pickJewels, playQuiz } from '../../../services/quiz/quiz.service';

export const prerender = false;

// Más alto que en otros formularios: muchas clientas con datos móviles comparten la misma IP.
const limitPlays = rateLimiter(60, 'Recibimos varios registros desde tu conexión. Intenta más tarde.');

export const GET = handler(async (ctx) => {
  const result = ctx.url.searchParams.get('picks');
  return json(result === null ? { quiz: await findQuiz(visitorToken(ctx)) } : { picks: await pickJewels(result) });
});

export const POST = handler(async (ctx) => {
  limitPlays(clientIp(ctx.request, ctx.clientAddress));
  return json({ quiz: await playQuiz(await readJson(ctx.request, 4 * 1024), visitorToken(ctx)) }, 201);
});
