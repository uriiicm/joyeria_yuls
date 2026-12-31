// Imágenes para historias (Admin → Contenido). Cada generación crea 3 de la misma temática, con diseño, foto y texto distintos.
// Higgsfield crea los fondos; al terminar se guardan en R2 y el panel les pone los textos y el logo.
import { randomInt } from 'node:crypto';
import { adminDb } from '../firebase/firebase-admin.service';
import { ApiError } from '../../lib/http';
import {
  buildStoryPrompt,
  fillCopy,
  LAYOUTS,
  pickFresh,
  publicBatch,
  THEMES,
  type ContentBatch,
  type ContentImage,
  type ContentTheme,
  type DynamicKey,
  type LiveDynamic,
  type PublicBatch,
} from '../../lib/utils/content';
import { monitoLeft } from '../../lib/utils/rosca';
import { buildStoryBody, downloadResult, estimateCost, getGenerationStatus, STORY_MODEL, submitGeneration } from '../ai/higgsfield.service';
import { listGoalRounds } from '../goal/goal.service';
import { getAdminHunt } from '../hunt/hunt.service';
import { listQuizRounds } from '../quiz/quiz.service';
import { listRoscaRounds } from '../rosca/rosca.service';
import { optimizeForStory } from '../storage/image-optimizer.service';
import { deletePrefix, putObject, sniffImageType } from '../storage/r2.service';

/** Una temática, como la ve el panel. */
export interface ThemeOption extends Pick<ContentTheme, 'id' | 'group' | 'title' | 'description'> {
  /** null si no es de una dinámica. */
  active: boolean | null;
}

/** Si una imagen lleva más de esto "en curso", se da por fallida y se puede reintentar. */
const STALE_MS = 45 * 60 * 1000;

const batchRef = (id = '') => adminDb().ref(`content/${id}`);

async function readBatches(): Promise<[string, ContentBatch][]> {
  return Object.entries(((await batchRef().get()).val() ?? {}) as Record<string, ContentBatch>).sort(([, a], [, b]) => b.createdAt - a.createdAt);
}

/** Cambia una imagen. Si mientras tanto borraron la generación, no la vuelve a crear. */
async function changeImage(id: string, n: number, fn: (i: ContentImage) => ContentImage): Promise<ContentImage | null> {
  return (await batchRef(`${id}/images/${n}`).transaction((i: ContentImage | null) => i && fn(i), undefined, false)).snapshot.val() as ContentImage | null;
}

const LIVE: Record<DynamicKey, () => Promise<LiveDynamic | null>> = {
  hunt: async () => {
    const h = await getAdminHunt();
    return h.enabled ? { percent: h.percent } : null;
  },
  goal: async () => {
    const r = (await listGoalRounds()).find((x) => x.active);
    return r ? { percent: r.percent, target: r.target } : null;
  },
  quiz: async () => {
    const r = (await listQuizRounds()).find((x) => x.active);
    return r ? { percent: r.percent } : null;
  },
  rosca: async () => {
    const r = (await listRoscaRounds()).find((x) => x.active);
    return r ? { percent: Math.max(...r.prizes.map((p) => p.percent), monitoLeft(r) ? r.monito.percent : 0), upTo: true } : null;
  },
};

export const listThemes = (): Promise<ThemeOption[]> =>
  Promise.all(
    THEMES.map(async ({ id, group, title, description, dynamic }) => ({ id, group, title, description, active: dynamic ? Boolean(await LIVE[dynamic]()) : null })),
  );

/** Costo aproximado de una generación completa, en USD. */
export async function estimateContent(): Promise<number> {
  const usd = Number(await estimateCost(STORY_MODEL, buildStoryBody(buildStoryPrompt(THEMES[0]!.scenes[0]!, 'marco'))));
  return usd * LAYOUTS.length;
}

const message = (err: unknown) => (err instanceof Error ? err.message : 'No se pudo crear la imagen.');

async function submit(id: string, n: number, image: ContentImage, theme: ContentTheme): Promise<ContentImage> {
  const { statusUrl: _, error: __, ...base } = image;
  try {
    const body = buildStoryBody(buildStoryPrompt(theme.scenes[image.scene]!, image.layout));
    const { statusUrl } = await submitGeneration(STORY_MODEL, body, `content-${id}-${n}-${image.attempt}`);
    return { ...base, status: 'pending', statusUrl };
  } catch (err) {
    return { ...base, status: 'failed', error: message(err) };
  }
}

export async function createContent(input: unknown): Promise<PublicBatch> {
  const { theme: wanted } = (input ?? {}) as { theme?: unknown };
  const theme = THEMES.find((t) => t.id === wanted);
  if (!theme) throw new ApiError(400, 'Elige qué imágenes quieres generar.');

  const [batches, live] = await Promise.all([readBatches(), theme.dynamic ? LIVE[theme.dynamic]() : null]);
  const last = batches.find(([, b]) => b.theme === theme.id)?.[1].images ?? [];
  const scenes = pickFresh(theme.scenes.length, LAYOUTS.length, last.map((i) => i.scene), randomInt);
  const copies = pickFresh(theme.copies.length, LAYOUTS.length, last.map((i) => i.copyIndex), randomInt);

  const now = Date.now();
  const id = String(now);
  const images: ContentImage[] = [];
  // Una por una, para no llenar la cola de Higgsfield.
  for (const [n, layout] of LAYOUTS.entries()) {
    const copyIndex = copies[n]!;
    const image: ContentImage = { layout, scene: scenes[n]!, copyIndex, copy: fillCopy(theme.copies[copyIndex]!, live), status: 'pending', attempt: 1, submittedAt: now };
    images.push(await submit(id, n, image, theme));
  }
  // Si no salió ninguna, es un problema general (saldo, clave): se avisa sin dejar una generación vacía.
  if (images.every((i) => i.status === 'failed')) throw new ApiError(502, images[0]!.error!, 'higgsfield_error');

  const batch: ContentBatch = { theme: theme.id, title: theme.title, model: STORY_MODEL, createdAt: now, images };
  await batchRef(id).set(batch);
  return publicBatch(id, batch);
}

async function refreshImage(id: string, n: number, image: ContentImage): Promise<void> {
  const fail = (error: string) =>
    changeImage(id, n, (i) => {
      const { statusUrl: _, ...rest } = i;
      return i.attempt === image.attempt ? { ...rest, status: 'failed', error } : i;
    });
  try {
    const result = await getGenerationStatus(image.statusUrl!);
    if (result.status === 'completed') {
      if (!result.imageUrl) return void (await fail('Higgsfield no devolvió ninguna imagen.'));
      const bytes = await downloadResult(result.imageUrl);
      if (!sniffImageType(bytes)) return void (await fail('El archivo generado no es una imagen válida.'));
      const key = `content/${id}/${n}-${image.attempt}.webp`;
      await putObject(key, await optimizeForStory(bytes), 'image/webp');
      const saved = await changeImage(id, n, (i) => {
        const { statusUrl: _, error: __, ...rest } = i;
        return { ...rest, status: 'ready', key };
      });
      // La borraron mientras se guardaba.
      if (!saved) await deletePrefix(`content/${id}/`);
      return;
    }
    if (result.status === 'nsfw') return void (await fail('Higgsfield no permitió esta imagen. Inténtalo de nuevo.'));
    if (result.status === 'failed' || result.status === 'canceled') return void (await fail(result.error ?? 'La generación falló.'));
  } catch (err) {
    // Error de red o de descarga: se intenta otra vez en la siguiente consulta.
    console.error('[content] refresh', id, n, err);
  }
  if (Date.now() - image.submittedAt > STALE_MS) await fail('Tardó demasiado. Inténtalo de nuevo.');
}

async function refresh(): Promise<void> {
  for (const [id, batch] of await readBatches()) {
    for (const [n, image] of batch.images.entries()) {
      if (image.status === 'pending' && image.statusUrl) await refreshImage(id, n, image);
    }
  }
}

// Con el panel abierto en dos pestañas, las dos esperan la misma consulta en lugar de descargar todo dos veces.
let refreshing: Promise<void> | null = null;

/** Generaciones, de la más reciente a la más antigua. Antes guarda las que ya terminaron. */
export async function listContent(): Promise<PublicBatch[]> {
  refreshing ??= refresh().finally(() => (refreshing = null));
  await refreshing;
  return (await readBatches()).map(([id, b]) => publicBatch(id, b));
}

async function findBatch(id: unknown): Promise<[string, ContentBatch]> {
  const found = (await readBatches()).find(([key]) => key === id);
  if (!found) throw new ApiError(404, 'Esas imágenes ya no existen.');
  return found;
}

/** Vuelve a pedir una imagen que falló, con la misma idea y el mismo texto. */
export async function retryContent(input: unknown): Promise<void> {
  const body = (input ?? {}) as { batch?: unknown; image?: unknown };
  const [id, batch] = await findBatch(body.batch);
  const theme = THEMES.find((t) => t.id === batch.theme);
  const n = LAYOUTS.findIndex((_, i) => i === body.image);
  if (n < 0 || !theme) throw new ApiError(400, 'Imagen inválida.');
  let claimed = false;
  const image = await changeImage(id, n, (i) => {
    claimed = i.status === 'failed';
    if (!claimed) return i;
    const { error: _, ...rest } = i;
    return { ...rest, status: 'pending', attempt: i.attempt + 1, submittedAt: Date.now() };
  });
  if (!image || !claimed) throw new ApiError(409, 'Esa imagen ya se está generando.', 'in_progress');
  const sent = await submit(id, n, image, theme);
  await changeImage(id, n, () => sent);
  if (sent.status === 'failed') throw new ApiError(502, sent.error!, 'higgsfield_error');
}

export async function deleteContent(input: unknown): Promise<void> {
  const [id] = await findBatch(((input ?? {}) as { batch?: unknown }).batch);
  await batchRef(id).remove();
  await deletePrefix(`content/${id}/`);
}
