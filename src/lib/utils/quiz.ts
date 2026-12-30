// Reglas de la dinámica "¿Qué joya eres?", sin dependencias (se prueban con `npm run test:quiz`).

/** Resultados posibles. En las tres primeras preguntas, la opción 1 suma a la primera, la 2 a la segunda, etc. */
export const JEWELS = ['perla', 'corazon', 'mariposa', 'diamante'] as const;
export type Jewel = (typeof JEWELS)[number];

export const QUESTIONS = 4;
/** La última pregunta no define el resultado: dice para quién compra. */
export const FOR_WHOM = QUESTIONS - 1;
/** Descuento máximo de un cupón, ya con el extra. */
export const MAX_PERCENT = 90;

export interface QuizQuestion {
  text: string;
  options: string[];
}
export interface QuizResult {
  name: string;
  tagline: string;
  text: string;
}
/** Textos editables, en `quiz/content`. */
export interface QuizContent {
  questions: QuizQuestion[];
  results: Record<Jewel, QuizResult>;
}

/** Largo máximo de cada texto: el nombre y la frase también van en la imagen para compartir. */
export const LIMITS = { question: 80, option: 40, name: 16, tagline: 40, text: 160 } as const;

export const DEFAULT_CONTENT: QuizContent = {
  questions: [
    { text: '¿Cuál es tu plan ideal?', options: ['Cena elegante', 'Café con amigas', 'Día de playa', 'Noche de fiesta'] },
    { text: '¿Qué no falta en tu clóset?', options: ['Un vestido negro', 'Algo blanco', 'Flores', 'Algo brillante'] },
    { text: '¿Cómo te describen?', options: ['Elegante', 'Dulce', 'Libre', 'Atrevida'] },
    { text: '¿Para quién buscas joya?', options: ['Para mí', 'Mi mamá', 'Mi hija', 'Una amiga'] },
  ],
  results: {
    perla: { name: 'Perla', tagline: 'Clásica y elegante', text: 'No necesitas llamar la atención para que todas volteen. Lo tuyo nunca pasa de moda.' },
    corazon: { name: 'Corazón', tagline: 'Dulce y romántica', text: 'Guardas cada detalle y quieres con todo. Tus joyas siempre cuentan una historia.' },
    mariposa: { name: 'Mariposa', tagline: 'Libre y natural', text: 'Vas a tu ritmo y floreces donde te paras. Te quedan las joyas ligeras, con movimiento.' },
    diamante: { name: 'Diamante', tagline: 'Atrevida y brillante', text: 'Llegas y se nota. Lo tuyo son las piezas que atrapan la luz y las miradas.' },
  },
};

export const isJewel = (v: unknown): v is Jewel => JEWELS.includes(v as Jewel);

export const validAnswers = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length === QUESTIONS && v.every((n) => Number.isInteger(n) && n >= 0 && n < JEWELS.length);

/** La joya con más respuestas entre las tres primeras. Si todas son distintas, decide la tercera: cómo la describen. */
export function resultOf(answers: number[]): Jewel {
  const [a, b, c] = answers as [number, number, number];
  return JEWELS[a === b ? a : c]!;
}

export interface QuizPlayer {
  name: string;
  /** Aceptó recibir novedades. */
  news: boolean;
  /** Sin @; vacío si no lo dejó. */
  instagram: string;
  result: Jewel;
  /** Para quién busca joya, como lo leyó. */
  forWhom: string;
  /** Navegador desde el que jugó. */
  token: string;
  createdAt: number;
  code: string;
  /** Descuento actual de su cupón. */
  percent: number;
  /** Extra que se le prometió por compartir; cambiarlo en el panel no la afecta. */
  bonus: number;
  /** Cuándo confirmó la administradora que compartió. */
  sharedAt?: number | null;
}

/** Un lanzamiento, en `quizRounds/{id}`. El más reciente está señalado en `quiz/round`. */
export interface Quiz {
  name: string;
  /** Descuento por jugar. */
  percent: number;
  /** Puntos que se suman por compartir; 0 = sin extra. */
  bonus: number;
  startedAt: number;
  endedAt?: number | null;
  people?: Record<string, QuizPlayer>;
}

export type PlayProblem = 'over' | 'phone' | 'browser';

export const findPlayer = (q: Quiz, token: string): QuizPlayer | null => Object.values(q.people ?? {}).find((p) => p.token === token) ?? null;

/** Por qué no puede recibir cupón; null si sí puede. */
export function playProblem(q: Quiz | null, phone: string, token: string): PlayProblem | null {
  if (!q || q.endedAt) return 'over';
  if (q.people?.[phone]) return 'phone';
  return findPlayer(q, token) ? 'browser' : null;
}

/** Marca o desmarca que compartió, y con eso sube o baja su descuento. Si ya estaba así, no cambia. */
export function markShared(p: QuizPlayer, shared: boolean, now: number): QuizPlayer {
  if (Boolean(p.sharedAt) === shared) return p;
  return { ...p, sharedAt: shared ? now : null, percent: p.percent + (shared ? p.bonus : -p.bonus) };
}

/** Lo que ve la clienta. */
export interface PublicQuiz {
  /** open: puede jugar. won: ya tiene su cupón. */
  phase: 'open' | 'won';
  percent: number;
  bonus: number;
  content: QuizContent;
  won?: { result: Jewel; code: string; percent: number; shared: boolean };
}

/** null: no hay nada que mostrarle. */
export function publicQuiz(q: Quiz, content: QuizContent, token: string | null): PublicQuiz | null {
  const p = token ? findPlayer(q, token) : null;
  if (p) {
    return { phase: 'won', percent: q.percent, bonus: p.bonus, content, won: { result: p.result, code: p.code, percent: p.percent, shared: Boolean(p.sharedAt) } };
  }
  return q.endedAt ? null : { phase: 'open', percent: q.percent, bonus: q.bonus, content };
}

/** Texto y botón de la invitación; se usan igual en el servidor y en el navegador. */
export function quizInvite(v: PublicQuiz): { title: string; text: string; action: string } {
  if (v.won) return { title: `Eres ${v.content.results[v.won.result].name}`, text: `Tu cupón de ${v.won.percent}% ya está listo`, action: 'Ver mi cupón' };
  return { title: '¿Qué joya eres?', text: `Descúbrelo en ${QUESTIONS} preguntas y gana ${v.percent}%`, action: 'Jugar' };
}

/** "@Usuaria", una liga o "usuaria" → "usuaria". null si no es un usuario de Instagram. */
export function cleanInstagram(v: unknown): string | null {
  if (typeof v !== 'string') return '';
  const user = v
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '')
    .replace(/[/?].*$/, '')
    .replace(/^@/, '')
    .toLowerCase();
  return !user || /^[a-z0-9._]{1,30}$/.test(user) ? user : null;
}

// ---------- Estilos de las joyas ----------

const WORDS: Record<Jewel, RegExp> = {
  perla: /\b(perlas?|elegantes?|clasic[oa]s?|minimalistas?|sobri[oa]s?|formal(es)?)\b/,
  corazon: /\b(corazon(es)?|romantic[oa]s?|amor|rosas?|lazos?|monos?|infinitos?|tiern[oa]s?)\b/,
  mariposa: /\b(mariposas?|flor(es)?|floral(es)?|hojas?|natural(es)?|bohemi[oa]s?|libelulas?|conchas?|estrellas? de mar|trebol(es)?|playa|marin[oa]s?)\b/,
  diamante: /\b(diamantes?|brillantes?|zirconias?|circonias?|zircon(es)?|circon(es)?|cristal(es)?|pave|solitarios?|llamativ[oa]s?|glamou?r)\b/,
};

/** Propuesta de estilos (máximo dos) según los textos de la joya, del más importante al menos. */
export function suggestJewels(texts: string[]): Jewel[] {
  const found: Jewel[] = [];
  for (const text of texts) {
    const plain = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    for (const jewel of JEWELS) if (WORDS[jewel].test(plain) && !found.includes(jewel)) found.push(jewel);
  }
  return found.slice(0, 2);
}

/** Se guardan como texto: Firebase borra las listas vacías y "sin estilo" también es una decisión. */
export const parseJewels = (v: string): Jewel[] => v.split(',').filter(isJewel).slice(0, 2);
