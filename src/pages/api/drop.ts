// Ajustes del drop de temporada (solo administradora).
//   GET → { settings }   PUT { enabled, name, startsAt, endsAt } → guarda
import { handler, json, readJson } from '../../lib/http';
import { requireAdmin } from '../../services/auth/auth.service';
import { getDropSettings, saveDropSettings } from '../../services/drop/drop.service';

export const prerender = false;

export const GET = handler(async ({ request }) => {
  await requireAdmin(request);
  return json({ settings: await getDropSettings() });
});

export const PUT = handler(async ({ request }) => {
  await requireAdmin(request);
  return json({ settings: await saveDropSettings(await readJson(request)) });
});
