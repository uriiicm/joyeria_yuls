// Imagen vertical (1080 × 1920) para presumir la rebanada de la Rosca de Reyes en una historia de Instagram.
// Arriba y abajo no lleva textos: ahí Instagram pone sus botones.
import { SLICES, type RoscaWon } from '../lib/utils/rosca';
import { sliceShift } from './rosca-board';
import { BODY, CX, DISPLAY, divider, drawLogo, drawText, frame, H, loadFonts, loadImage, newCanvas, sitePill, sparkle, toJpeg, W } from './story-canvas';

const CY = 800;
const PLATE = 820;
/** La rosca y el plato se dibujaron a la misma escala: 3.0 y 3.8 de ancho. */
const RING = (PLATE * 3) / 3.8;

export async function roscaStory(won: RoscaWon): Promise<File> {
  const [logo, plate, ring, baby] = await Promise.all([...['/logo.png', '/rosca/plato.webp', '/rosca/rosca.webp', '/rosca/monito.webp'].map(loadImage), loadFonts()]) as HTMLImageElement[];
  const ctx = newCanvas();
  const bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
  bg.addColorStop(0, '#f6d9de');
  bg.addColorStop(0.5, '#fcf6ee');
  bg.addColorStop(1, '#e9def3');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  frame(ctx, '#d9c39a');
  drawLogo(ctx, logo!, 190, false);

  const shadow = (blur: number, y: number, alpha: number) => {
    ctx.shadowColor = `rgb(96 58 44 / ${alpha})`;
    ctx.shadowBlur = blur;
    ctx.shadowOffsetY = y;
  };
  ctx.save();
  shadow(60, 30, 0.28);
  ctx.drawImage(plate!, CX - PLATE / 2, CY - PLATE / 2, PLATE, PLATE);
  ctx.restore();

  for (let i = 0; i < SLICES; i++) {
    const shift = sliceShift(i, i === won.slice ? 11 : 0.8);
    // La sombra se pinta de una copia ya recortada: si no, el recorte también la cortaría.
    const piece = document.createElement('canvas');
    piece.width = piece.height = Math.round(RING);
    const p = piece.getContext('2d')!;
    const c = RING / 2;
    p.beginPath();
    p.moveTo(c, c);
    p.arc(c, c, RING * 0.56, (-(i + 1) * 2 * Math.PI) / SLICES, (-i * 2 * Math.PI) / SLICES);
    p.clip();
    p.drawImage(ring!, 0, 0, RING, RING);
    ctx.save();
    shadow(18, 12, 0.35);
    ctx.drawImage(piece, CX - c + (shift.x / 100) * RING, CY - c + (shift.y / 100) * RING);
    ctx.restore();
  }
  // Los números van en la otra letra: en la de los títulos, un 10 parece "IO" y aquí no se puede cambiar.
  drawText(ctx, `${won.percent}%`, CY + 34, 96, `400 $ ${BODY}`, '#a5596a', 0, 230);

  if (won.monito) {
    const at = sliceShift(won.slice, 48);
    const h = 270;
    const w = (h * baby!.naturalWidth) / baby!.naturalHeight;
    ctx.save();
    shadow(26, 14, 0.4);
    ctx.drawImage(baby!, CX + (at.x / 100) * RING - w / 2, CY + (at.y / 100) * RING - h / 2, w, h);
    ctx.restore();
  }
  for (const [x, y, r, a] of [[150, 470, 30, 0.8], [934, 420, 22, 0.7], [956, 1150, 32, 0.8], [128, 1190, 20, 0.7], [140, 1600, 24, 0.5], [946, 1700, 26, 0.5]] as const) sparkle(ctx, x, y, r, '#c9a55c', a);

  drawText(ctx, 'Rosca de Reyes', 1322, 60, `italic 400 $ ${DISPLAY}`, '#96733c');
  if (won.monito) drawText(ctx, '¡Me salió el monito!', 1430, 118, `500 $ ${DISPLAY}`, '#3d3531');
  else drawText(ctx, `Me tocó ${won.percent}%`, 1428, 104, `400 $ ${BODY}`, '#3d3531');
  divider(ctx, 1496, '#d9c39a', '#96733c');
  drawText(ctx, '¿Y a ti, qué te toca?', 1580, 54, `400 $ ${BODY}`, '#5e544e');
  sitePill(ctx, 1624, '#3d3531', '#fffdf9');
  return toJpeg(ctx, 'mi-rebanada-joyeria-yuls.jpg');
}
