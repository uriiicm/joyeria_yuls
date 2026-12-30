// Imagen vertical (1080 × 1920) para compartir el resultado de "¿Qué joya eres?" en una historia de Instagram.
// Usa los colores, las letras y el logo de la tienda. Arriba y abajo no lleva textos: ahí Instagram pone sus botones.
import { PUBLIC_SITE_URL } from 'astro:env/client';
import { ART_RATIO, artUrl } from '../lib/utils/quiz-art';
import type { Jewel, QuizResult } from '../lib/utils/quiz';

const W = 1080;
const H = 1920;
const CX = W / 2;
const DISPLAY = '"Cormorant Garamond", serif';
const BODY = 'Jost, sans-serif';

interface Theme {
  /** Fondo, de arriba abajo. */
  bg: [string, string, string];
  glow: string;
  ink: string;
  accent: string;
  soft: string;
  line: string;
  button: string;
  onButton: string;
}
const LIGHT = { glow: 'rgb(255 253 249 / 0.95)', ink: '#3d3531', accent: '#96733c', soft: '#5e544e', line: '#d9c39a', button: '#3d3531', onButton: '#fffdf9' };
const THEMES: Record<Jewel, Theme> = {
  perla: { ...LIGHT, bg: ['#f3ece2', '#fbf7f1', '#e9dece'] },
  corazon: { ...LIGHT, bg: ['#efd3cd', '#fcf5f3', '#efd3cd'] },
  mariposa: { ...LIGHT, bg: ['#f7e7e3', '#fbf5ea', '#ecdcbd'] },
  // La atrevida va de noche, con el fondo oscuro de la página de espera.
  diamante: { bg: ['#2b2420', '#4a3c33', '#241d19'], glow: 'rgb(236 217 176 / 0.34)', ink: '#fffdf9', accent: '#ecd9b0', soft: '#e9dece', line: '#b08d57', button: '#d9c39a', onButton: '#2b2420' },
};

const load = async (src: string) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
};

/** Puntos de la cadena, a la misma distancia: baja de una orilla, sostiene el dije y vuelve a subir. */
function chain(bottom: number): { x: number; y: number; angle: number }[] {
  const at = (t: number) => ({ x: CX + t * 455, y: bottom - (bottom + 30) * Math.abs(t) ** 2.1 });
  const points = [];
  const STEP = 17;
  for (const side of [-1, 1]) {
    let last = at(0);
    for (let t = 0; t <= 1; t += 0.0005) {
      const p = at(t * side);
      if (Math.hypot(p.x - last.x, p.y - last.y) < STEP) continue;
      points.push({ x: (p.x + last.x) / 2, y: (p.y + last.y) / 2, angle: Math.atan2(p.y - last.y, p.x - last.x) });
      last = p;
    }
  }
  return points;
}

function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  for (let i = 1; i <= 4; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 2;
    ctx.quadraticCurveTo(0, 0, Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.fill();
  ctx.restore();
}

/** Dibuja la imagen y la entrega lista para compartir. */
export async function storyImage(jewel: Jewel, result: QuizResult): Promise<File> {
  const [logo, art] = await Promise.all([
    load('/logo.png'),
    load(artUrl(jewel)),
    ...[`500 20px ${DISPLAY}`, `italic 400 20px ${DISPLAY}`, `400 20px ${BODY}`, `500 20px ${BODY}`].map((f) => document.fonts.load(f, 'Aaéñ¿?').catch(() => [])),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const t = THEMES[jewel];

  // ---------- Fondo ----------
  const bg = ctx.createLinearGradient(0, 0, W * 0.35, H);
  t.bg.forEach((c, i) => bg.addColorStop(i / 2, c));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(CX, 790, 40, CX, 790, 640);
  glow.addColorStop(0, t.glow);
  glow.addColorStop(1, t.glow.replace(/[\d.]+\)$/, '0)'));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Doble marco, como el de los cupones, y un halo detrás del dije.
  ctx.strokeStyle = t.line;
  for (const [inset, width, radius] of [[36, 3, 34], [52, 1.5, 24]] as const) {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.roundRect(inset, inset, W - inset * 2, H - inset * 2, radius);
    ctx.stroke();
  }
  ctx.lineWidth = 1.5;
  for (const [r, alpha] of [[318, 0.9], [340, 0.45]] as const) {
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(CX, 790, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // ---------- Cadena y dije ----------
  const artW = 480;
  const artTop = 530;
  chain(artTop + 14).forEach(({ x, y, angle }, i) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.ellipse(0, 0, 11.5, i % 2 ? 6.5 : 3, 0, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#8a6832';
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = i % 2 ? '#e3c57c' : '#c9a55c';
    ctx.stroke();
    ctx.restore();
  });
  ctx.save();
  ctx.shadowColor = 'rgb(61 40 25 / 0.35)';
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 26;
  ctx.drawImage(art, CX - artW / 2, artTop - 8, artW, artW * ART_RATIO);
  ctx.restore();

  const star = jewel === 'diamante' ? '#fff6df' : '#c9a55c';
  for (const [x, y, r, a] of [[214, 640, 34, 0.9], [872, 700, 26, 0.8], [180, 930, 18, 0.7], [896, 968, 38, 0.9], [262, 1050, 14, 0.7], [822, 560, 14, 0.7], [132, 1440, 22, 0.55], [958, 1236, 18, 0.6], [930, 1690, 26, 0.45], [150, 1730, 16, 0.5]] as const) {
    sparkle(ctx, x, y, r, star, a);
  }

  // ---------- Textos ----------
  ctx.textAlign = 'center';
  const text = (value: string, y: number, size: number, font: string, color: string, spacing = 0, max = 860) => {
    const set = (px: number) => {
      ctx.font = font.replace('$', `${px}px`);
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${(spacing * px) / size}px`;
    };
    set(size);
    // Un texto largo se achica en lugar de salirse.
    const width = ctx.measureText(value).width;
    if (width > max) set((size * max) / width);
    ctx.fillStyle = color;
    // El espacio de la última letra no debe mover el centro.
    ctx.fillText(value, CX + spacing / 2, y);
  };

  const logoW = 430;
  ctx.save();
  if (jewel === 'diamante') ctx.filter = 'brightness(1.25)';
  ctx.drawImage(logo, CX - logoW / 2, 268, logoW, (logoW * logo.naturalHeight) / logo.naturalWidth);
  ctx.restore();

  text('Soy', 1190, 92, `italic 400 $ ${DISPLAY}`, t.accent);
  text(result.name, 1354, 196, `500 $ ${DISPLAY}`, t.ink);
  text(result.tagline.toUpperCase(), 1452, 37, `400 $ ${BODY}`, t.soft, 7);

  ctx.strokeStyle = t.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const s of [-1, 1]) {
    ctx.moveTo(CX + s * 34, 1506);
    ctx.lineTo(CX + s * 190, 1506);
  }
  ctx.stroke();
  sparkle(ctx, CX, 1506, 18, t.accent, 1);

  text('¿Y tú, qué joya eres?', 1586, 72, `italic 400 $ ${DISPLAY}`, t.ink);
  const host = new URL(PUBLIC_SITE_URL ?? location.origin).host.replace(/^www\./, '');
  ctx.font = `500 34px ${BODY}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '1px';
  const pill = Math.min(ctx.measureText(host).width, 760) + 96;
  ctx.fillStyle = t.button;
  ctx.beginPath();
  ctx.roundRect(CX - pill / 2, 1622, pill, 76, 38);
  ctx.fill();
  text(host, 1672, 34, `500 $ ${BODY}`, t.onButton, 1, 760);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.94));
  if (!blob) throw new Error('No se pudo crear la imagen.');
  return new File([blob], `soy-${jewel}-joyeria-yuls.jpg`, { type: 'image/jpeg' });
}
