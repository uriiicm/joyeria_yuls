// POST /api/membership/apply { firstName, lastName, whatsapp, website? } — público.
// Registra a una interesada en "Vende con nosotras" (solo si la página está activa).
import { handler, json, readJson } from '../../../lib/http';
import { createApplication } from '../../../services/membership/membership.service';

export const prerender = false;

export const POST = handler(async ({ request, clientAddress }) => {
  // Render pasa la IP real del visitante en x-forwarded-for.
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || clientAddress || 'unknown';
  await createApplication(await readJson(request, 4 * 1024), ip);
  return json({ ok: true }, 201);
});
