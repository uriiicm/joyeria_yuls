// Temáticas de Admin → Contenido, sin dependencias (se prueban con `npm run test:content`).
// La IA solo crea la foto de fondo, sin letras. Los textos, el logo y la dirección los pone `src/client/content-story.ts`:
// así siempre salen bien escritos y con el estilo de la tienda.

/** Imágenes por generación: una de cada diseño, para que ninguna se parezca a otra. */
export const LAYOUTS = ['marco', 'arco', 'noche'] as const;
export type Layout = (typeof LAYOUTS)[number];

export interface StoryCopy {
  eyebrow: string;
  title: string;
  text: string;
}
export const COPY_LIMITS: StoryCopyLimits = { eyebrow: 28, title: 40, text: 110 };
type StoryCopyLimits = Record<keyof StoryCopy, number>;

export const GROUPS = ['Lanzamiento', 'Dinámicas', 'Invitación'] as const;
type Group = (typeof GROUPS)[number];
export type DynamicKey = 'hunt' | 'goal' | 'quiz' | 'rosca';

/** Datos de una dinámica que está en curso, para que la imagen diga el premio de verdad. */
export interface LiveDynamic {
  percent: number;
  /** El descuento es al azar: `percent` es el más alto. */
  upTo?: boolean;
  target?: number;
}

export interface ContentTheme {
  id: string;
  group: Group;
  title: string;
  description: string;
  dynamic?: DynamicKey;
  /** Qué se ve en la foto. En inglés, que es como mejor los siguen los modelos. */
  scenes: string[];
  /** `{premio}` y `{meta}` se llenan con los datos de la dinámica. */
  copies: StoryCopy[];
}

const copy = (eyebrow: string, title: string, text: string): StoryCopy => ({ eyebrow, title, text });

export const THEMES: ContentTheme[] = [
  {
    id: 'trabajando',
    group: 'Lanzamiento',
    title: 'Estamos trabajando para ti',
    description: 'Mientras preparas lo nuevo, para que sepan que viene algo.',
    scenes: [
      'A jeweler workbench seen from above: fine pliers, a velvet tray, loose pearls and a coil of thin gold chain',
      'Feminine hands with nude manicure tying a satin ribbon around a small jewelry gift box',
      'Neat stacks of small blank jewelry boxes, tissue paper and a spool of satin ribbon on a boutique table',
      'A velvet tray with a few fine gold rings and chains being arranged by a feminine hand',
      'A quiet boutique desk with a blank notebook, dried flowers, a small ceramic dish holding thin gold chains and a cup of coffee',
      'Close-up of fingertips fastening the clasp of a thin gold chain over soft linen',
    ],
    copies: [
      copy('Muy pronto', 'Estamos trabajando para ti', 'Elegimos cada pieza con calma, para que encuentres la tuya.'),
      copy('Detrás de la vitrina', 'Preparando algo bonito', 'Nuevas joyas están por llegar. Quédate cerca.'),
      copy('Hecho con cariño', 'Cada detalle cuenta', 'Estamos dejando todo listo para ti.'),
      copy('Paciencia, ya casi', 'Lo bueno se prepara', 'Falta poco para mostrarte lo que elegimos.'),
      copy('En proceso', 'Tu próxima joya viene en camino', 'La estamos eligiendo, empacando y pensando en ti.'),
      copy('Manos a la obra', 'Estamos en los últimos detalles', 'Activa las notificaciones y entérate primero.'),
    ],
  },
  {
    id: 'brillar',
    group: 'Lanzamiento',
    title: 'Algo está por brillar',
    description: 'Misterio antes de un drop: se insinúa, no se enseña.',
    scenes: [
      'Mysterious jewelry silhouette covered by flowing translucent silk, only soft golden glints showing through',
      'A slightly open velvet jewelry box with warm golden light glowing from inside, its content not visible',
      'Golden light rays and fine sparkling dust falling over folds of satin',
      'A keyhole-like gap between heavy velvet curtains with warm golden light shining through',
      'Defocused golden bokeh reflected on a glossy surface next to one closed elegant ring box',
      'A feminine hand lifting the edge of a silk cloth, golden sparkle escaping from beneath',
    ],
    copies: [
      copy('Muy pronto', 'Algo está por brillar', 'Todavía no podemos enseñártelo, pero ya falta menos.'),
      copy('Shhh…', 'Guardamos un secreto', 'Lo conocerás cuando llegue el momento.'),
      copy('Mantente cerca', 'Falta muy poco', 'Lo que viene no se repite.'),
      copy('Próximamente', 'Lo sentirás brillar', 'Nuevas piezas están a punto de salir a la luz.'),
      copy('No parpadees', 'Se acerca algo especial', 'Una sola pieza de cada una. ¿Cuál será la tuya?'),
      copy('Cuenta con ello', 'Pronto se abre la puerta', 'Visita la página y entérate antes que nadie.'),
    ],
  },
  {
    id: 'llegaron',
    group: 'Lanzamiento',
    title: 'Ya llegaron',
    description: 'Para el día en que abres y las joyas ya se pueden pedir.',
    scenes: [
      'An open elegant jewelry box with delicate gold necklaces and rings resting on satin, sunlight sparkle',
      'Fine gold jewelry, thin chains, small hoops and rings, elegantly scattered on a marble and silk surface',
      'Layered delicate gold necklaces displayed on a minimal plaster bust with soft window light',
      'A feminine hand reaching for delicate gold rings displayed on small stone pedestals',
      'Pearl and gold earrings hanging from a minimal brass stand beside fresh blush roses',
      'Several fine gold bracelets draped over a sculptural stone arch with petals around',
    ],
    copies: [
      copy('Ya disponibles', 'La espera terminó', 'Las joyas nuevas ya están en la página.'),
      copy('Recién llegadas', 'Ya puedes conocerlas', 'Una sola pieza de cada una. Elige la tuya.'),
      copy('Hoy se abre', 'Lo nuevo ya está aquí', 'Entra, enamórate y apártala.'),
      copy('Nueva colección', 'Llegó tu próxima favorita', 'Cuando una se va, ya no regresa.'),
      copy('Abrimos la vitrina', 'Míralas brillar', 'Todas las piezas nuevas te esperan en la página.'),
      copy('Ya es momento', 'Encuentra la tuya', 'Piezas únicas, por tiempo limitado.'),
    ],
  },
  {
    id: 'iconos',
    group: 'Dinámicas',
    title: 'Íconos escondidos',
    description: 'Invita a buscar el ícono en las fotos y ganar un cupón.',
    dynamic: 'hunt',
    scenes: [
      'A tiny golden butterfly charm half hidden among folds of silk and fine jewelry, treasure hunt feeling',
      'A brass magnifying glass over a velvet tray with delicate jewelry, a small golden glint inside the lens',
      'A small golden star charm peeking out between rose petals and pearls',
      'A delicate golden crown charm hidden among several half open jewelry boxes',
      'A trail of golden sparkle leading between elegant perfume bottles and jewelry boxes',
      'A feminine hand parting soft petals to discover a tiny glowing golden charm',
    ],
    copies: [
      copy('Dinámica', '¿Ya lo encontraste?', 'Hay íconos escondidos en nuestras joyas. Encuentra uno y gana {premio}.'),
      copy('Busca y gana', 'Hay algo escondido', 'Abre las fotos, mira bien y gana {premio}.'),
      copy('Ojos bien abiertos', 'El tesoro está en la página', 'Encuentra el ícono dorado y llévate {premio}.'),
      copy('A jugar', 'Encuéntralo antes que nadie', 'Los cupones se acaban. Quien lo toca, gana {premio}.'),
      copy('Reto del día', '¿Qué tan observadora eres?', 'Un ícono dorado se esconde entre las joyas. Vale {premio}.'),
      copy('Pista', 'Mira con atención', 'Está sobre la foto de una joya. Si lo tocas, ganas {premio}.'),
    ],
  },
  {
    id: 'meta',
    group: 'Dinámicas',
    title: 'Meta entre todas',
    description: 'Invita a registrarse para que todas ganen.',
    dynamic: 'goal',
    scenes: [
      'Several feminine hands of different skin tones together in the center, each wearing a delicate gold bracelet',
      'Many fine gold chains linked together forming one continuous elegant strand on satin',
      'A circle of small identical gift boxes with ribbons arranged around a warm golden glow',
      'Three feminine wrists side by side wearing matching fine gold bracelets, friendship mood',
      'Dozens of pearls gathering together into a heart shape on soft fabric',
      'Feminine hands holding champagne glasses in a toast, delicate rings and bracelets, faces out of frame',
    ],
    copies: [
      copy('Dinámica', 'Juntas ganamos todas', '{meta}, cada una recibe {premio}.'),
      copy('Súmate', 'Entre más somos, mejor', '{meta}, todas ganan {premio}.'),
      copy('Invita a tus amigas', 'Una meta, un premio para todas', '{meta}, hay {premio} para cada una.'),
      copy('¿Te apuntas?', 'Faltas tú', 'Regístrate en la página. {meta}, ganas {premio}.'),
      copy('En equipo', 'Brillamos juntas', '{meta}, todas se llevan {premio}.'),
      copy('Comparte y gana', 'Pásale la voz a tus amigas', '{meta}, el premio es {premio} para cada una.'),
    ],
  },
  {
    id: 'que-joya-eres',
    group: 'Dinámicas',
    title: '¿Qué joya eres?',
    description: 'Invita a contestar el juego y descubrir su joya.',
    dynamic: 'quiz',
    scenes: [
      'Four small gold pendants in a row on velvet: a pearl, a heart, a butterfly and a diamond',
      'An elegant hand mirror on satin surrounded by a pearl, a heart charm and a butterfly charm',
      'A pearl pendant and a heart pendant hanging side by side from fine gold chains, dreamy background',
      'Four closed elegant jewelry boxes in different pastel tones arranged in a grid, playful choice',
      'A feminine hand choosing between several delicate gold charms laid on a tray',
      'A golden butterfly charm resting on a round pearl among blush flowers',
    ],
    copies: [
      copy('Juega y gana', '¿Qué joya eres?', 'Descúbrelo en 4 preguntas y gana {premio}.'),
      copy('4 preguntas', 'Hay una joya que te describe', 'Contesta, conoce la tuya y llévate {premio}.'),
      copy('Descúbrete', '¿Perla, corazón, mariposa o diamante?', 'Haz el juego en la página y gana {premio}.'),
      copy('Solo toma un minuto', '¿Cuál va contigo?', 'Tu resultado viene con {premio}.'),
      copy('Reta a tus amigas', '¿Qué joya eres tú?', 'Jueguen, comparen su resultado y ganen {premio}.'),
      copy('Un juego para ti', 'Tu joya ya te eligió', 'Averigua cuál es y recibe {premio}.'),
    ],
  },
  {
    id: 'rosca-de-reyes',
    group: 'Dinámicas',
    title: 'Rosca de Reyes',
    description: 'Invita a partir la rosca y descubrir su descuento.',
    dynamic: 'rosca',
    scenes: [
      'A Mexican rosca de reyes, ring-shaped sweet bread topped with pastel pink, cream and lavender sugar paste, on a pink porcelain plate with gold rim, seen from above',
      'Close-up of a ring-shaped sweet bread with pastel sugar crust and candied fruit, a fine gold necklace resting beside it on satin',
      'Feminine hands with delicate gold rings cutting a slice of a pastel rosca de reyes with an elegant knife',
      'A slice of rosca de reyes on a small pastel plate next to a cup of hot chocolate and a tiny jewelry gift box',
      'A pastel rosca de reyes in the center of a table with candles, blush flowers and three small gift boxes with ribbons',
      'Three small golden crowns, pearls and a pastel sugar-topped ring bread on soft linen, warm morning light',
    ],
    copies: [
      copy('Rosca de Reyes', 'Parte la rosca', 'Elige tu rebanada en la página y gana {premio}.'),
      copy('Solo una rebanada', '¿Cuál vas a elegir?', 'Cada una esconde una sorpresa: {premio}.'),
      copy('Día de Reyes', '¿Te saldrá el monito?', 'Parte tu rebanada en la página y llévate {premio}.'),
      copy('Los Reyes ya llegaron', 'Tu regalo está en la rosca', 'Entra a la página, pártela y recibe {premio}.'),
      copy('Sin poner los tamales', 'Aquí el monito sí se celebra', 'Parte la rosca y gana {premio}.'),
      copy('Invita a tus amigas', 'Hay rosca para todas', 'Cada quien parte su rebanada y gana {premio}.'),
    ],
  },
  {
    id: 'pagina',
    group: 'Invitación',
    title: 'Conoce la página',
    description: 'Para que nuevas clientas entren a ver el catálogo.',
    scenes: [
      'An elegant boutique vitrine with delicate gold jewelry on small pedestals, inviting warm light',
      'An open arched doorway to a small luxurious jewelry boutique, soft curtains and golden light',
      'A feminine vanity table with a round mirror, a jewelry stand with fine chains and fresh flowers',
      'A woman seen from behind the shoulder, neck and ear only, wearing delicate gold earrings and a fine chain',
      'A shopping paper bag without any print, tissue paper and a small jewelry box on a boutique counter',
      'A marble table set with delicate rings, earrings and a silk scarf in morning light',
    ],
    copies: [
      copy('Te invitamos', 'Conoce nuestra tienda', 'Mira el catálogo completo y pide por WhatsApp.'),
      copy('Pasa a ver', 'Tu nueva joyería favorita', 'Anillos, collares, aretes y pulseras en un solo lugar.'),
      copy('Desde tu celular', 'Encuentra tu próxima joya', 'Elige, agrega a tu bolsa y te atendemos por WhatsApp.'),
      copy('Bienvenida', 'Hay algo aquí para ti', 'Entra a la página y descubre piezas que no se repiten.'),
      copy('Date una vuelta', 'La vitrina está abierta', 'Guarda tus favoritas y compártelas con quien quieras.'),
      copy('¿Ya nos conoces?', 'Joyas para cada momento', 'Visítanos en línea, cuando quieras.'),
    ],
  },
  {
    id: 'unicas',
    group: 'Invitación',
    title: 'Piezas únicas',
    description: 'Recuerda que solo hay una de cada joya.',
    scenes: [
      'A single delicate gold ring on a tall stone pedestal, spotlight, vast negative space',
      'One solitary pearl pendant hanging in the air in front of flowing silk',
      'A single elegant gold earring resting on a smooth stone beside one rose petal',
      'One fine gold bracelet inside an open velvet box, centered, precious mood',
      'A close-up of a woman hand wearing one single delicate gold ring, relaxed pose',
      'One golden chain laid as a gentle curve on textured handmade paper',
    ],
    copies: [
      copy('Piezas únicas', 'Solo hay una', 'Ninguna se repite. La que ves hoy, mañana puede no estar.'),
      copy('Como tú', 'Única, igual que tú', 'Cada joya de la tienda es una sola pieza.'),
      copy('Sin repetir', 'Nadie más la tendrá', 'Cuando la eliges, es solo tuya.'),
      copy('Una de cada una', 'Si te gustó, es para ti', 'No la dejes ir: no hay otra igual en la tienda.'),
      copy('Edición de una', 'La tuya te está esperando', 'Encuéntrala antes de que alguien más la vea.'),
      copy('Irrepetible', 'Hay joyas que no regresan', 'Descubre las que todavía están disponibles.'),
    ],
  },
  {
    id: 'regalo',
    group: 'Invitación',
    title: 'Un regalo especial',
    description: 'Para cumpleaños, aniversarios y fechas importantes.',
    scenes: [
      'A small elegant gift box with a satin ribbon, a delicate gold necklace spilling out',
      'Two hands exchanging a tiny jewelry gift box, warm affectionate mood, faces out of frame',
      'A gift box next to a bouquet of blush peonies and a blank folded card',
      'A satin ribbon forming an elegant bow around a velvet ring box',
      'A breakfast tray with flowers and a small open jewelry box holding fine gold earrings',
      'Several small wrapped gifts with ribbons and one open box with a glowing gold pendant',
    ],
    copies: [
      copy('Para alguien especial', 'Regala algo que se quede', 'Una joya se guarda para siempre.'),
      copy('Un detalle', 'Dilo con una joya', 'Encuentra una pieza única para esa persona.'),
      copy('Ideas para regalar', 'El regalo que no se repite', 'Solo hay una de cada pieza. Elige la suya.'),
      copy('De ti, para ti', 'También te lo mereces', 'Date ese gusto que llevas tiempo pensando.'),
      copy('Fechas importantes', 'Hay momentos que merecen brillar', 'Cumpleaños, aniversarios o solo porque sí.'),
      copy('Con cariño', 'Sorpréndela', 'Te ayudamos a elegir por WhatsApp.'),
    ],
  },
];

/** Luz y composición de cada diseño: dejan tranquila la zona donde van los textos. */
const LOOKS: Record<Layout, string> = {
  marco: `Bright and airy, soft diffused daylight, palette of warm cream, ivory and blush pink with champagne gold accents.
The subject sits in the upper middle of the frame; the lower half is calm, soft and uncluttered.`,
  arco: `Romantic boutique still life, gentle golden hour light with long soft shadows, palette of blush pink, dusty rose and beige with champagne gold accents.
The subject is centered with generous space on every side.`,
  noche: `Dramatic and intimate evening light, low key, deep espresso brown and dark chocolate background with a warm golden glow on the subject.
The subject sits in the lower middle of the frame; the upper half is dark, smooth and uncluttered.`,
};

export function buildStoryPrompt(scene: string, layout: Layout): string {
  return `Vertical background photograph for a luxury jewelry boutique Instagram story.
${scene}.
${LOOKS[layout]}
Photorealistic, high-end editorial advertising photography, elegant, feminine, minimalist, shallow depth of field, fine realistic textures, natural anatomy with correct number of fingers.
This is only a background: absolutely no text, no letters, no numbers, no logos, no brand names, no labels, no watermarks, no frames, no borders, no user interface, and no visible faces.`;
}

type Random = (max: number) => number;

/** Elige al azar sin repetir y, si alcanza, sin usar los de la vez anterior. */
export function pickFresh(total: number, count: number, used: number[], random: Random): number[] {
  const all = [...Array(total).keys()];
  const fresh = all.filter((i) => !used.includes(i));
  const pool = fresh.length >= count ? fresh : all;
  const picked: number[] = [];
  while (picked.length < count && pool.length) picked.push(pool.splice(random(pool.length), 1)[0]!);
  return picked;
}

/** Llena los textos. Con la dinámica apagada no se promete ningún porcentaje. */
export function fillCopy(c: StoryCopy, live: LiveDynamic | null): StoryCopy {
  const premio = live ? `${live.upTo ? 'hasta ' : ''}${live.percent}% de descuento` : 'un cupón de descuento';
  const meta = live?.target ? `Si llegamos a ${live.target} registradas` : 'Si llegamos a la meta';
  return { ...c, text: c.text.replace('{premio}', premio).replace('{meta}', meta) };
}

// ---------- Lo que se guarda y lo que ve el panel ----------

export type ContentStatus = 'pending' | 'ready' | 'failed';

/** Una imagen en `content/{id}/images/{n}`. */
export interface ContentImage {
  layout: Layout;
  scene: number;
  copyIndex: number;
  copy: StoryCopy;
  status: ContentStatus;
  attempt: number;
  submittedAt: number;
  statusUrl?: string;
  /** Fondo guardado en R2. */
  key?: string;
  error?: string;
}

/** Una generación en `content/{id}`. */
export interface ContentBatch {
  theme: string;
  title: string;
  model: string;
  createdAt: number;
  images: ContentImage[];
}

export interface PublicBatch {
  id: string;
  title: string;
  createdAt: number;
  images: { layout: Layout; copy: StoryCopy; status: ContentStatus; key: string | null; error: string | null }[];
}

export const publicBatch = (id: string, b: ContentBatch): PublicBatch => ({
  id,
  title: b.title,
  createdAt: b.createdAt,
  images: b.images.map(({ layout, copy: c, status, key, error }) => ({ layout, copy: c, status, key: key ?? null, error: error ?? null })),
});
