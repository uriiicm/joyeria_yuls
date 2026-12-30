// Dinámica de íconos escondidos (solo administradora).
//   GET → { hunt, rounds }   PUT { enabled, name, icon, percent, total } → { hunt }
//   DELETE { round, phone } → borra a una persona; { round }, un lanzamiento; { all: true }, todos los terminados
import { handler, json, readJson } from '../../../lib/http';
import { requireAdmin } from '../../../services/auth/auth.service';
import { deleteHuntHistory, getAdminHunt, listHuntRounds, saveHunt } from '../../../services/hunt/hunt.service';

export const prerender = false;

export const GET = handler(async ({ request }) => {
  await requireAdmin(request);
  const [hunt, rounds] = await Promise.all([getAdminHunt(), listHuntRounds()]);
  return json({ hunt, rounds });
});

export const PUT = handler(async ({ request }) => {
  await requireAdmin(request);
  return json({ hunt: await saveHunt(await readJson(request)) });
});

export const DELETE = handler(async ({ request }) => {
  await requireAdmin(request);
  await deleteHuntHistory(await readJson(request));
  return json({ ok: true });
});
