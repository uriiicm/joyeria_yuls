// Dinámica de íconos escondidos (solo administradora).
//   GET → { hunt, contacts }   PUT { enabled, icon, percent, total } → { hunt }   DELETE { phone } → borra un contacto
import { handler, json, readJson } from '../../../lib/http';
import { requireAdmin } from '../../../services/auth/auth.service';
import { deleteHuntContact, getAdminHunt, listHuntContacts, saveHunt } from '../../../services/hunt/hunt.service';

export const prerender = false;

export const GET = handler(async ({ request }) => {
  await requireAdmin(request);
  const [hunt, contacts] = await Promise.all([getAdminHunt(), listHuntContacts()]);
  return json({ hunt, contacts });
});

export const PUT = handler(async ({ request }) => {
  await requireAdmin(request);
  return json({ hunt: await saveHunt(await readJson(request)) });
});

export const DELETE = handler(async ({ request }) => {
  await requireAdmin(request);
  await deleteHuntContact((await readJson<{ phone?: unknown } | null>(request))?.phone);
  return json({ ok: true });
});
