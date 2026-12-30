// Dinámica "Meta entre todas" (solo administradora).
//   GET → { rounds }   PUT { round, enabled, name, target, percent, consolation, closesAt, keepOpen } → { rounds }
//   DELETE { round, phone } → borra a una persona; { round }, un lanzamiento; { all: true }, todos los terminados
import { handler, json, readJson } from '../../../lib/http';
import { requireAdmin } from '../../../services/auth/auth.service';
import { deleteGoalHistory, listGoalRounds, saveGoal } from '../../../services/goal/goal.service';

export const prerender = false;

export const GET = handler(async ({ request }) => {
  await requireAdmin(request);
  return json({ rounds: await listGoalRounds() });
});

export const PUT = handler(async ({ request }) => {
  await requireAdmin(request);
  await saveGoal(await readJson(request));
  return json({ rounds: await listGoalRounds() });
});

export const DELETE = handler(async ({ request }) => {
  await requireAdmin(request);
  await deleteGoalHistory(await readJson(request));
  return json({ ok: true });
});
