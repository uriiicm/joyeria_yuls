// POST /api/membership/apply { firstName, lastName, whatsapp, website? } — público.
// Registra a una interesada en "Vende con nosotras" (solo si la página está activa).
import { handler, json, readJson } from '../../../lib/http';
import { clientIp } from '../../../lib/rate-limit';
import { createApplication } from '../../../services/membership/membership.service';

export const prerender = false;

export const POST = handler(async ({ request, clientAddress }) => {
  await createApplication(await readJson(request, 4 * 1024), clientIp(request, clientAddress));
  return json({ ok: true }, 201);
});
