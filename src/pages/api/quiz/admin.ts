// Dinámica "¿Qué joya eres?" (solo administradora).
//   GET → { rounds, content, items }   PUT { round, enabled, name, percent, bonus } → { rounds }
//   PATCH { content } | { product, styles } | { round, phone, shared } → { ok }
//   DELETE { round, phone } → borra a una persona; { round }, un lanzamiento; { all: true }, todos los terminados
import { handler, json, readJson } from '../../../lib/http';
import { requireAdmin } from '../../../services/auth/auth.service';
import { deleteQuizHistory, getQuizContent, listQuizRounds, listStyledItems, saveQuiz, updateQuiz } from '../../../services/quiz/quiz.service';

export const prerender = false;

export const GET = handler(async ({ request }) => {
  await requireAdmin(request);
  const [rounds, content, items] = await Promise.all([listQuizRounds(), getQuizContent(), listStyledItems()]);
  return json({ rounds, content, items });
});

export const PUT = handler(async ({ request }) => {
  await requireAdmin(request);
  await saveQuiz(await readJson(request));
  return json({ rounds: await listQuizRounds() });
});

export const PATCH = handler(async ({ request }) => {
  await requireAdmin(request);
  await updateQuiz(await readJson(request));
  return json({ ok: true });
});

export const DELETE = handler(async ({ request }) => {
  await requireAdmin(request);
  await deleteQuizHistory(await readJson(request));
  return json({ ok: true });
});
