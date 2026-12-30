// Dinámica "¿Qué joya eres?": la clienta contesta cuatro preguntas, ve su resultado, deja sus datos y recibe un cupón.
// Si comparte su resultado en Instagram, la administradora lo confirma y ese mismo cupón sube de descuento.
// Cada lanzamiento, con sus personas, está en `quizRounds/{id}`; `quiz` guarda cuál es el más reciente (`round`),
// los textos (`content`) y los estilos de cada joya (`styles/{producto}`). Solo el servidor los lee y escribe.
import { randomInt } from 'node:crypto';
import { adminDb } from '../firebase/firebase-admin.service';
import { ApiError } from '../../lib/http';
import {
  cleanInstagram,
  DEFAULT_CONTENT,
  FOR_WHOM,
  isJewel,
  JEWELS,
  LIMITS,
  markShared,
  MAX_PERCENT,
  parseJewels,
  playProblem,
  publicQuiz,
  resultOf,
  suggestJewels,
  validAnswers,
  type Jewel,
  type PlayProblem,
  type PublicQuiz,
  type Quiz,
  type QuizContent,
  type QuizPlayer,
  type QuizResult,
} from '../../lib/utils/quiz';
import type { CatalogItem } from '../../types/product';
import { createNamedCoupons, discardCoupon, intBetween, isCouponAvailable, setCouponPercent } from '../coupons/coupons.service';
import { getStoreDrop, isStoreClosed } from '../drop/drop.service';
import { cleanName, normalizeWhatsapp } from '../membership/membership.service';
import { listCatalog } from '../products/catalog.service';

/** Una participante, como la ve la administradora. */
export interface QuizPerson extends Omit<QuizPlayer, 'token'> {
  phone: string;
}

/** Un lanzamiento del historial. */
export interface QuizRound extends Omit<Quiz, 'people'> {
  id: string;
  active: boolean;
  people: QuizPerson[];
}

/** Joya recomendada en el resultado. */
export interface QuizPick {
  name: string;
  price: number;
  image: string | null;
  url: string;
}

/** Una joya publicada con sus estilos, para el panel. */
export interface StyledItem {
  id: string;
  code: string;
  name: string;
  image: string | null;
  available: boolean;
  styles: Jewel[];
  /** Nadie los ha elegido: son la propuesta automática. */
  suggested: boolean;
}

const quizRef = (path: 'round' | 'content' | 'styles') => adminDb().ref(`quiz/${path}`);
const roundRef = (id = '') => adminDb().ref(`quizRounds/${id}`);

// Firebase puede llamar primero con `null` aunque haya datos: se devuelve tal cual y reintenta con el valor real.
// `false`: sin eso, otra petición simultánea podría leer ese `null` provisional y creer que ya no hay dinámica.
async function change(id: string, fn: (q: Quiz) => Quiz): Promise<Quiz | null> {
  return (await roundRef(id).transaction((q: Quiz | null) => q && fn(q), undefined, false)).snapshot.val() as Quiz | null;
}

async function readCurrent(): Promise<{ id: string; quiz: Quiz } | null> {
  const id = (await quizRef('round').get()).val() as string | null;
  const quiz = id && ((await roundRef(id).get()).val() as Quiz | null);
  return id && quiz ? { id, quiz } : null;
}

export const getQuizContent = async (): Promise<QuizContent> => ((await quizRef('content').get()).val() as QuizContent | null) ?? DEFAULT_CONTENT;

export async function findQuiz(token: string | null): Promise<PublicQuiz | null> {
  const [current, content] = await Promise.all([readCurrent(), getQuizContent()]);
  const view = current && publicQuiz(current.quiz, content, token);
  // Con el cupón usado o cancelado ya no hay nada que recordarle.
  return view?.won && !(await isCouponAvailable(view.won.code)) ? null : view;
}

const PROBLEMS: Record<PlayProblem, string> = {
  over: 'La dinámica ya terminó. ¡Gracias por jugar!',
  phone: 'Ese número ya recibió su cupón. Es uno por persona.',
  browser: 'Ya recibiste tu cupón desde este celular. Es uno por persona.',
};

export async function playQuiz(input: unknown, token: string): Promise<PublicQuiz> {
  const body = (input ?? {}) as Record<string, unknown>;
  if (!validAnswers(body.answers)) throw new ApiError(400, 'Faltan respuestas. Vuelve a empezar el juego.');
  const { answers } = body;
  const name = cleanName(body.name, 'nombre');
  // Los celulares de México también se escriben con 521: es el mismo número.
  const phone = normalizeWhatsapp(body.phone).replace(/^521(\d{10})$/, '52$1');
  const instagram = cleanInstagram(body.instagram);
  if (instagram === null) throw new ApiError(400, 'Ese usuario de Instagram no es válido. Escríbelo como aparece en tu perfil.');

  const current = await readCurrent();
  // Si se cortó la conexión al recibirlo, la misma persona puede volver a enviarlo.
  if (current?.quiz.people?.[phone]?.token !== token) {
    let problem = playProblem(current?.quiz ?? null, phone, token);
    if (!current || problem) throw new ApiError(409, PROBLEMS[problem ?? 'over'], problem ?? 'over');
    const forWhom = (await getQuizContent()).questions[FOR_WHOM]!.options[answers[FOR_WHOM]!]!;
    const { percent, bonus } = current.quiz;
    // El cupón se crea antes de anotarla: nadie recibe un código que no existe.
    const [code] = (await createNamedCoupons(percent, [name])) as [string];
    const player: QuizPlayer = { name, news: body.news === true, instagram, result: resultOf(answers), forWhom, token, createdAt: Date.now(), code, percent, bonus };
    let kept = false;
    try {
      const saved = await change(current.id, (q) => {
        problem = playProblem(q, phone, token);
        return problem ? q : { ...q, people: { ...q.people, [phone]: player } };
      });
      kept = saved?.people?.[phone]?.code === code;
    } finally {
      if (!kept) await discardCoupon(code);
    }
    if (!kept) throw new ApiError(409, PROBLEMS[problem ?? 'over'], problem ?? 'over');
  }
  const view = await findQuiz(token);
  if (!view) throw new ApiError(409, 'Tu cupón ya se usó. ¡Gracias por jugar!', 'over');
  return view;
}

// ---------- Estilos de las joyas ----------

/** Estilos de una joya: los que eligió la administradora o, si no ha elegido, la propuesta. */
function stylesOf(item: CatalogItem, saved: Record<string, string>): { styles: Jewel[]; suggested: boolean } {
  const chosen = saved[item.id];
  if (chosen !== undefined) return { styles: parseJewels(chosen), suggested: false };
  return { styles: suggestJewels([item.name, item.stone ?? '', item.style, item.features.join(' '), item.description]), suggested: true };
}

async function readStyled(): Promise<{ item: CatalogItem; styles: Jewel[]; suggested: boolean }[]> {
  const [items, snap] = await Promise.all([listCatalog(), quizRef('styles').get()]);
  const saved = (snap.val() ?? {}) as Record<string, string>;
  return items.map((item) => ({ item, ...stylesOf(item, saved) }));
}

const cover = (i: CatalogItem) => i.thumbnails?.[0] ?? i.images[0] ?? null;

/** Hasta cuatro joyas disponibles de ese estilo, al azar. Con la tienda cerrada no se revela ninguna. */
export async function pickJewels(result: unknown): Promise<QuizPick[]> {
  if (!isJewel(result)) throw new ApiError(400, 'Resultado inválido.');
  if (isStoreClosed(await getStoreDrop())) return [];
  const fit = (await readStyled()).filter(({ item, styles }) => item.availability === 'available' && styles.includes(result)).map(({ item }) => item);
  for (let i = fit.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [fit[i], fit[j]] = [fit[j]!, fit[i]!];
  }
  return fit.slice(0, 4).map((i) => ({ name: i.name, price: i.price, image: cover(i), url: `/producto/${i.id}` }));
}

// ---------- Administradora ----------

export const listStyledItems = async (): Promise<StyledItem[]> =>
  (await readStyled()).map(({ item, styles, suggested }) => ({
    id: item.id,
    code: item.code,
    name: item.name,
    image: cover(item),
    available: item.availability === 'available',
    styles,
    suggested,
  }));

/** Historial, del lanzamiento más reciente al más antiguo. El primero puede seguir activo. */
export async function listQuizRounds(): Promise<QuizRound[]> {
  return Object.entries(((await roundRef().get()).val() ?? {}) as Record<string, Quiz>)
    .map(([id, { people, ...q }]) => ({
      id,
      ...q,
      active: !q.endedAt,
      people: Object.entries(people ?? {})
        .map(([phone, { token: _, ...p }]) => ({ phone, ...p }))
        .sort((a, b) => b.createdAt - a.createdAt),
    }))
    .sort((a, b) => b.startedAt - a.startedAt);
}

/** `round` es el lanzamiento que se está editando; null para empezar uno nuevo. */
export async function saveQuiz(input: unknown): Promise<void> {
  const body = (input ?? {}) as Record<string, unknown>;
  if (typeof body.enabled !== 'boolean') throw new ApiError(400, 'Falta indicar si la dinámica está activa.');
  const now = Date.now();
  const current = await readCurrent();
  const active = current && !current.quiz.endedAt ? current.id : null;
  // Pudo cambiar en otra pestaña: guardar no debe lanzar otra sin querer.
  if ((body.round ?? null) !== active) throw new ApiError(409, 'La dinámica cambió mientras tenías esta página abierta. Recárgala para ver cómo quedó.');

  if (!body.enabled) {
    if (active) await change(active, (q) => ({ ...q, endedAt: q.endedAt ?? now }));
    return;
  }
  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  if (name.length > 60) throw new ApiError(400, 'El nombre admite máximo 60 caracteres.');
  const percent = intBetween(body.percent, 1, MAX_PERCENT, `El descuento por jugar debe ser un número entero entre 1 y ${MAX_PERCENT}.`);
  const bonus = intBetween(body.bonus, 0, MAX_PERCENT, `El extra por compartir debe ser un número entero entre 0 y ${MAX_PERCENT}.`);
  if (percent + bonus > MAX_PERCENT) throw new ApiError(400, `Los dos descuentos juntos no pueden pasar de ${MAX_PERCENT}%.`);

  if (active) {
    await change(active, (q) => (q.endedAt ? q : { ...q, name, percent, bonus }));
    return;
  }
  const id = String(now);
  await roundRef(id).set({ name, percent, bonus, startedAt: now });
  await quizRef('round').set(id);
}

function line(v: unknown, max: number, label: string): string {
  const s = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  if (!s) throw new ApiError(400, `Falta escribir ${label}.`);
  if (s.length > max) throw new ApiError(400, `Acorta ${label}: admite máximo ${max} caracteres.`);
  return s;
}

async function saveContent(input: unknown): Promise<void> {
  const { questions, results } = (input ?? {}) as { questions?: unknown; results?: unknown };
  const list = Array.isArray(questions) ? (questions as { text?: unknown; options?: unknown }[]) : [];
  const content: QuizContent = {
    questions: DEFAULT_CONTENT.questions.map((_, i) => {
      const options = Array.isArray(list[i]?.options) ? (list[i].options as unknown[]) : [];
      return {
        text: line(list[i]?.text, LIMITS.question, `la pregunta ${i + 1}`),
        options: JEWELS.map((_, n) => line(options[n], LIMITS.option, `la opción ${n + 1} de la pregunta ${i + 1}`)),
      };
    }),
    results: Object.fromEntries(
      JEWELS.map((jewel) => {
        const r = ((results ?? {}) as Record<string, Partial<Record<keyof QuizResult, unknown>> | undefined>)[jewel];
        const of = `del resultado "${DEFAULT_CONTENT.results[jewel].name}"`;
        return [jewel, { name: line(r?.name, LIMITS.name, `el nombre ${of}`), tagline: line(r?.tagline, LIMITS.tagline, `la frase ${of}`), text: line(r?.text, LIMITS.text, `el texto ${of}`) }];
      }),
    ) as Record<Jewel, QuizResult>,
  };
  await quizRef('content').set(content);
}

async function saveStyles(product: unknown, styles: unknown): Promise<void> {
  if (!Array.isArray(styles) || styles.length > 2 || !styles.every(isJewel)) throw new ApiError(400, 'Elige máximo dos estilos por joya.');
  if (!(await listCatalog()).some((i) => i.id === product)) throw new ApiError(404, 'Esa joya ya no está en el catálogo.');
  await quizRef('styles').child(product as string).set([...new Set(styles)].join(','));
}

/** Confirma (o deshace) que compartió: su mismo cupón sube (o baja) de descuento. */
async function setShared(round: unknown, phone: unknown, shared: boolean): Promise<void> {
  const target = (await listQuizRounds()).find((r) => r.id === round);
  if (!target?.people.some((p) => p.phone === phone)) throw new ApiError(404, 'Esa persona ya no está en la lista.');
  const ref = roundRef(`${target.id}/people/${phone as string}`);
  const saved = (await ref.transaction((p: QuizPlayer | null) => p && markShared(p, shared, Date.now()), undefined, false)).snapshot.val() as QuizPlayer | null;
  if (!saved) throw new ApiError(404, 'Esa persona ya no está en la lista.');
  if (await setCouponPercent(saved.code, saved.percent)) return;
  // Ya lo usó, se canceló o se borró: la lista vuelve a decir el descuento que de verdad tuvo.
  await ref.transaction((p: QuizPlayer | null) => p && markShared(p, !shared, Date.now()), undefined, false);
  throw new ApiError(409, 'Su cupón ya se usó o se canceló, así que su descuento no puede cambiar.');
}

/** `{ content }` guarda los textos, `{ product, styles }` los estilos de una joya y `{ round, phone, shared }` si compartió. */
export async function updateQuiz(input: unknown): Promise<void> {
  const body = (input ?? {}) as Record<string, unknown>;
  if (body.content !== undefined) return saveContent(body.content);
  if (body.product !== undefined) return saveStyles(body.product, body.styles);
  if (typeof body.shared !== 'boolean') throw new ApiError(400, 'Falta indicar qué cambiar.');
  return setShared(body.round, body.phone, body.shared);
}

/** `{ round, phone }` borra a una persona, `{ round }` un lanzamiento y `{ all: true }` todos los terminados. */
export async function deleteQuizHistory(input: unknown): Promise<void> {
  const { round, phone, all } = (input ?? {}) as Record<string, unknown>;
  const rounds = await listQuizRounds();
  if (all === true && round === undefined) {
    const ended = rounds.filter((r) => !r.active);
    if (ended.length) await roundRef().update(Object.fromEntries(ended.map((r) => [r.id, null])));
    return;
  }
  const target = rounds.find((r) => r.id === round);
  if (!target) throw new ApiError(404, 'Ese lanzamiento ya no existe.');
  if (phone !== undefined) {
    if (!target.people.some((p) => p.phone === phone)) throw new ApiError(404, 'Esa persona ya no está en la lista.');
    return roundRef(`${target.id}/people/${phone as string}`).remove();
  }
  if (target.active) throw new ApiError(409, 'Este lanzamiento está activo. Apaga la dinámica antes de eliminarlo.');
  return roundRef(target.id).remove();
}
