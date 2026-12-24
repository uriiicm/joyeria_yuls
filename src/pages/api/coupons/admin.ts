// Cupones impresos (solo administradora).
//   GET → { coupons, phase, changesAt }   POST { percent, count, note? } → 201 { codes }
//   PATCH { code, state?, note? } → { ok }   DELETE { code } → { ok } (solo usados o cancelados)
import { handler, json, readJson } from '../../../lib/http';
import { requireAdmin } from '../../../services/auth/auth.service';
import { createCoupons, deleteCoupon, listCoupons, updateCoupon } from '../../../services/coupons/coupons.service';

export const prerender = false;

export const GET = handler(async ({ request }) => {
  await requireAdmin(request);
  return json(await listCoupons());
});

export const POST = handler(async ({ request }) => {
  await requireAdmin(request);
  return json({ codes: await createCoupons(await readJson(request)) }, 201);
});

export const PATCH = handler(async ({ request }) => {
  await requireAdmin(request);
  await updateCoupon(await readJson(request));
  return json({ ok: true });
});

export const DELETE = handler(async ({ request }) => {
  await requireAdmin(request);
  await deleteCoupon(await readJson(request));
  return json({ ok: true });
});
