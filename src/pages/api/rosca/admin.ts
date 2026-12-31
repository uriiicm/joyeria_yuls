// Dinámica "Rosca de Reyes" (solo administradora).
//   GET → { rounds, drop }
//   PUT { round, enabled, name, prizes, monito, startsAt, closesAt, validUntil } → { rounds }
//   DELETE { round, phone } → borra a una persona; { round }, un lanzamiento; { all: true }, todos los terminados
import { handler, json, readJson } from '../../../lib/http';
import { requireAdmin } from '../../../services/auth/auth.service';
import { getDropSettings } from '../../../services/drop/drop.service';
import { deleteRoscaHistory, listRoscaRounds, saveRosca } from '../../../services/rosca/rosca.service';

export const prerender = false;

export const GET = handler(async ({ request }) => {
  await requireAdmin(request);
  const [rounds, drop] = await Promise.all([listRoscaRounds(), getDropSettings()]);
  return json({ rounds, drop });
});

export const PUT = handler(async ({ request }) => {
  await requireAdmin(request);
  await saveRosca(await readJson(request));
  return json({ rounds: await listRoscaRounds() });
});

export const DELETE = handler(async ({ request }) => {
  await requireAdmin(request);
  await deleteRoscaHistory(await readJson(request));
  return json({ ok: true });
});
