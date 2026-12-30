// Imagen vertical (1080 × 1920) para compartir el resultado de "¿Qué joya eres?" en una historia de Instagram.
// Usa los colores, las letras y el logo de la tienda. Arriba y abajo no lleva textos: ahí Instagram pone sus botones.
import { ART_RATIO, artUrl } from '../lib/utils/quiz-art';
import type { Jewel, QuizResult } from '../lib/utils/quiz';
import { BODY, CX, DISPLAY, divider, drawLogo, drawText, frame, H, loadFonts, loadImage, newCanvas, sitePill, sparkle, toJpeg, W } from './story-canvas';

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

/** Dibuja la imagen y la entrega lista para compartir. */
export async function storyImage(jewel: Jewel, result: QuizResult): Promise<File> {
  const [logo, art] = await Promise.all([loadImage('/logo.png'), loadImage(artUrl(jewel)), loadFonts()]);
  const ctx = newCanvas();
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

  // Doble marco y un halo detrás del dije.
  frame(ctx, t.line);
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
  const text = (value: string, y: number, size: number, font: string, color: string, spacing = 0) => drawText(ctx, value, y, size, font, color, spacing);
  drawLogo(ctx, logo, 268, jewel === 'diamante');

  text('Soy', 1190, 92, `italic 400 $ ${DISPLAY}`, t.accent);
  text(result.name, 1354, 196, `500 $ ${DISPLAY}`, t.ink);
  text(result.tagline.toUpperCase(), 1452, 37, `400 $ ${BODY}`, t.soft, 7);

  divider(ctx, 1506, t.line, t.accent);

  text('¿Y tú, qué joya eres?', 1586, 72, `italic 400 $ ${DISPLAY}`, t.ink);
  sitePill(ctx, 1622, t.button, t.onButton);

  return toJpeg(ctx, `soy-${jewel}-joyeria-yuls.jpg`);
}
