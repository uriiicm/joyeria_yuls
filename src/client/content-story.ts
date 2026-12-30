// Arma la imagen final de Admin → Contenido: la foto que creó la IA con el logo, las letras y los colores de la tienda.
// Arriba y abajo no lleva textos: ahí Instagram pone sus botones.
import type { Layout, StoryCopy } from '../lib/utils/content';
import { BODY, CX, DISPLAY, divider, drawLogo, drawText, frame, H, loadFonts, loadImage, newCanvas, sitePill, sparkle, toJpeg, W } from './story-canvas';

type Ctx = CanvasRenderingContext2D;
interface Colors {
  ink: string;
  accent: string;
  soft: string;
  line: string;
  button: string;
  onButton: string;
}
const LIGHT: Colors = { ink: '#3d3531', accent: '#96733c', soft: '#5e544e', line: '#c9a55c', button: '#3d3531', onButton: '#fffdf9' };
const DARK: Colors = { ink: '#fffdf9', accent: '#ecd9b0', soft: '#efe5d8', line: '#b08d57', button: '#d9c39a', onButton: '#2b2420' };

const TITLE = `500 $ ${DISPLAY}`;
const TEXT = `400 $ ${BODY}`;
const PILL_TOP = 1622;

/** Llena el rectángulo con la foto, recortando lo que sobre. */
function cover(ctx: Ctx, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / s;
  const sh = h / s;
  ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
}

/** Velo de un color sobre la foto: `stops` son [altura, opacidad]. */
function veil(ctx: Ctx, rgb: string, stops: [number, number][]) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  for (const [y, alpha] of stops) g.addColorStop(y / H, `rgb(${rgb} / ${alpha})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/** Parte el texto en renglones parejos: así no queda una palabra sola al final. */
function wrap(ctx: Ctx, value: string, size: number, font: string, max: number): string[] {
  ctx.font = font.replace('$', `${size}px`);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  const words = value.split(' ');
  const fit = (limit: number) => {
    const lines: string[] = [];
    for (const word of words) {
      const next = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && ctx.measureText(next).width <= limit) lines[lines.length - 1] = next;
      else lines.push(word);
    }
    return lines;
  };
  const best = fit(max);
  let limit = max;
  while (limit > max * 0.5 && fit(limit - 20).length === best.length) limit -= 20;
  return fit(limit);
}

/** Mide antetítulo, título, separador y texto. `draw` los escribe a partir de esa altura. */
function layoutCopy(ctx: Ctx, c: StoryCopy, t: Colors, largest = 124) {
  let size = largest;
  let title = wrap(ctx, c.title, size, TITLE, 850);
  while (title.length > 2 && size > 92) title = wrap(ctx, c.title, (size -= 8), TITLE, 850);
  const text = wrap(ctx, c.text, 42, TEXT, 800);
  const leading = size * 0.96;
  const height = 24 + 40 + title.length * leading + 40 + 74 + (text.length - 1) * 54 + 10;

  const draw = (top: number) => {
    let y = top + 24;
    drawText(ctx, c.eyebrow.toUpperCase(), y, 34, `500 $ ${BODY}`, t.accent, 8);
    y += 40;
    for (const line of title) {
      drawText(ctx, line, y + size * 0.72, size, TITLE, t.ink);
      y += leading;
    }
    y += 40;
    divider(ctx, y, t.line, t.accent);
    y += 74;
    for (const line of text) {
      drawText(ctx, line, y, 42, TEXT, t.soft);
      y += 54;
    }
  };
  return { height, draw };
}

/** Foto a toda la pantalla que se desvanece en crema, con doble marco. */
function marco(ctx: Ctx, photo: HTMLImageElement, logo: HTMLImageElement, c: StoryCopy) {
  const text = layoutCopy(ctx, c, LIGHT);
  const top = PILL_TOP - 50 - text.height;
  cover(ctx, photo, 0, 0, W, H);
  veil(ctx, '251 247 241', [[0, 0.9], [420, 0.72], [600, 0], [top - 260, 0], [top - 10, 0.92], [H, 0.98]]);
  frame(ctx, LIGHT.line);
  drawLogo(ctx, logo, 262, false);
  text.draw(top);
  sitePill(ctx, PILL_TOP, LIGHT.button, LIGHT.onButton);
}

/** Foto dentro de un arco, como la vitrina de una boutique, sobre rosa. */
function arco(ctx: Ctx, photo: HTMLImageElement, logo: HTMLImageElement, c: StoryCopy) {
  const bg = ctx.createLinearGradient(0, 0, W * 0.35, H);
  ['#f7e7e3', '#fcf5f3', '#efd3cd'].forEach((color, i) => bg.addColorStop(i / 2, color));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  drawLogo(ctx, logo, 214, false);

  const [x, top, w, bottom] = [240, 380, 600, 990];
  const arch = (gap: number) => {
    ctx.beginPath();
    ctx.moveTo(x - gap, bottom + gap);
    ctx.lineTo(x - gap, top + w / 2);
    ctx.arc(CX, top + w / 2, w / 2 + gap, Math.PI, 0);
    ctx.lineTo(x + w + gap, bottom + gap);
    ctx.closePath();
  };
  ctx.save();
  arch(0);
  ctx.shadowColor = 'rgb(61 40 25 / 0.28)';
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 24;
  ctx.fillStyle = '#e9dece';
  ctx.fill();
  ctx.restore();
  ctx.save();
  arch(0);
  ctx.clip();
  cover(ctx, photo, x, top, w, bottom - top);
  ctx.restore();
  ctx.strokeStyle = LIGHT.line;
  for (const [gap, width] of [[0, 4], [20, 2]] as const) {
    ctx.lineWidth = width;
    arch(gap);
    ctx.stroke();
  }
  for (const [sx, sy, r, a] of [[128, 520, 30, 0.85], [952, 610, 24, 0.75], [118, 960, 18, 0.6], [964, 1010, 32, 0.8], [900, 440, 14, 0.7], [180, 400, 14, 0.6]] as const) {
    sparkle(ctx, sx, sy, r, '#c9a55c', a);
  }

  // Centrado entre el arco y la dirección.
  const text = layoutCopy(ctx, c, LIGHT, 112);
  text.draw(bottom + 20 + (PILL_TOP - bottom - 20 - text.height) / 2);
  sitePill(ctx, PILL_TOP, LIGHT.button, LIGHT.onButton);
}

/** De noche: los textos arriba y la foto abajo, con luz dorada. */
function noche(ctx: Ctx, photo: HTMLImageElement, logo: HTMLImageElement, c: StoryCopy) {
  const text = layoutCopy(ctx, c, DARK);
  const end = 490 + text.height;
  cover(ctx, photo, 0, 0, W, H);
  veil(ctx, '36 29 25', [[0, 0.95], [end, 0.84], [end + 280, 0.12], [1450, 0.05], [1620, 0.55], [H, 0.9]]);
  frame(ctx, DARK.line);
  drawLogo(ctx, logo, 262, true);
  text.draw(490);
  sitePill(ctx, PILL_TOP, DARK.button, DARK.onButton);
}

const DRAW: Record<Layout, typeof marco> = { marco, arco, noche };

export async function contentStory(layout: Layout, copy: StoryCopy, photoUrl: string, name: string): Promise<File> {
  const [photo, logo] = await Promise.all([loadImage(photoUrl), loadImage('/logo.png'), loadFonts()]);
  const ctx = newCanvas();
  DRAW[layout](ctx, photo, logo, copy);
  return toJpeg(ctx, `${name}.jpg`);
}
