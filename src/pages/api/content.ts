// Imágenes para historias (solo administradora).
//   GET → { batches }; con ?themes=1 también { themes }; con ?estimate=1 solo { usd }
//   POST { theme } → 201 { batch }   PATCH { batch, image } → reintenta una que falló   DELETE { batch }
import { handler, json, readJson } from '../../lib/http';
import { requireAdmin } from '../../services/auth/auth.service';
import { createContent, deleteContent, estimateContent, listContent, listThemes, retryContent } from '../../services/content/content.service';

export const prerender = false;

export const GET = handler(async ({ request, url }) => {
  await requireAdmin(request);
  if (url.searchParams.has('estimate')) return json({ usd: await estimateContent() });
  const [batches, themes] = await Promise.all([listContent(), url.searchParams.has('themes') ? listThemes() : undefined]);
  return json({ batches, themes });
});

export const POST = handler(async ({ request }) => {
  await requireAdmin(request);
  return json({ batch: await createContent(await readJson(request)) }, 201);
});

export const PATCH = handler(async ({ request }) => {
  await requireAdmin(request);
  await retryContent(await readJson(request));
  return json({ batches: await listContent() });
});

export const DELETE = handler(async ({ request }) => {
  await requireAdmin(request);
  await deleteContent(await readJson(request));
  return json({ ok: true });
});
