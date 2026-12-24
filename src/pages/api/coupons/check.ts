// Cupón de la clienta — público.
//   POST { code } → { now, code, percent, phase, changesAt }   PUT { code } → lo marca como usado al pedir
import type { APIContext } from 'astro';
import { handler, json, readJson } from '../../../lib/http';
import { clientIp, rateLimiter } from '../../../lib/rate-limit';
import { visitorToken } from '../../../lib/visitor';
import { checkCoupon, orderWithCoupon } from '../../../services/coupons/coupons.service';

export const prerender = false;

const limitChecks = rateLimiter(120, 'Demasiados intentos con cupones. Intenta más tarde.');

async function readCode(ctx: APIContext): Promise<unknown> {
  limitChecks(clientIp(ctx.request, ctx.clientAddress));
  return (await readJson<{ code?: unknown } | null>(ctx.request, 1024))?.code;
}

export const POST = handler(async (ctx) => json(await checkCoupon(await readCode(ctx), visitorToken(ctx))));

export const PUT = handler(async (ctx) => json(await orderWithCoupon(await readCode(ctx), visitorToken(ctx))));
