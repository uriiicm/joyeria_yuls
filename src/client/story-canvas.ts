// Piezas comunes de las imágenes para historias (1080 × 1920): las de "¿Qué joya eres?" y las de la sección Contenido.
import { PUBLIC_SITE_URL } from 'astro:env/client';

export const W = 1080;
export const H = 1920;
export const CX = W / 2;
export const DISPLAY = '"Cormorant Garamond", serif';
export const BODY = 'Jost, sans-serif';

export const loadImage = async (src: string) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
};

export const loadFonts = () =>
  Promise.all([`500 20px ${DISPLAY}`, `italic 400 20px ${DISPLAY}`, `400 20px ${BODY}`, `500 20px ${BODY}`].map((f) => document.fonts.load(f, 'Aaéñ¿?').catch(() => [])));

export function newCanvas(): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  return canvas.getContext('2d')!;
}

export async function toJpeg(ctx: CanvasRenderingContext2D, name: string): Promise<File> {
  const blob = await new Promise<Blob | null>((resolve) => ctx.canvas.toBlob(resolve, 'image/jpeg', 0.94));
  if (!blob) throw new Error('No se pudo crear la imagen.');
  return new File([blob], name, { type: 'image/jpeg' });
}

export function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number) {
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

/** Doble marco, como el de los cupones. */
export function frame(ctx: CanvasRenderingContext2D, color: string) {
  ctx.strokeStyle = color;
  for (const [inset, width, radius] of [[36, 3, 34], [52, 1.5, 24]] as const) {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.roundRect(inset, inset, W - inset * 2, H - inset * 2, radius);
    ctx.stroke();
  }
}

/** Logo centrado. En fondos oscuros se aclara un poco. */
export function drawLogo(ctx: CanvasRenderingContext2D, logo: HTMLImageElement, y: number, dark: boolean) {
  const width = 430;
  ctx.save();
  if (dark) ctx.filter = 'brightness(1.25)';
  ctx.drawImage(logo, CX - width / 2, y, width, (width * logo.naturalHeight) / logo.naturalWidth);
  ctx.restore();
}

/** Escribe una línea centrada. `$` en la letra es el tamaño; un texto largo se achica en lugar de salirse. */
export function drawText(ctx: CanvasRenderingContext2D, value: string, y: number, size: number, font: string, color: string, spacing = 0, max = 860) {
  ctx.textAlign = 'center';
  const set = (px: number) => {
    ctx.font = font.replace('$', `${px}px`);
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${(spacing * px) / size}px`;
  };
  set(size);
  const width = ctx.measureText(value).width;
  if (width > max) set((size * max) / width);
  ctx.fillStyle = color;
  // El espacio de la última letra no debe mover el centro.
  ctx.fillText(value, CX + spacing / 2, y);
}

/** Separador con un destello al centro. */
export function divider(ctx: CanvasRenderingContext2D, y: number, line: string, accent: string) {
  ctx.strokeStyle = line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const s of [-1, 1]) {
    ctx.moveTo(CX + s * 34, y);
    ctx.lineTo(CX + s * 190, y);
  }
  ctx.stroke();
  sparkle(ctx, CX, y, 18, accent, 1);
}

/** Dirección de la tienda, dentro de un botón. `y` es la orilla de arriba. */
export function sitePill(ctx: CanvasRenderingContext2D, y: number, color: string, onColor: string) {
  const host = new URL(PUBLIC_SITE_URL ?? location.origin).host.replace(/^www\./, '');
  ctx.font = `500 34px ${BODY}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '1px';
  const pill = Math.min(ctx.measureText(host).width, 760) + 96;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(CX - pill / 2, y, pill, 76, 38);
  ctx.fill();
  drawText(ctx, host, y + 50, 34, `500 $ ${BODY}`, onColor, 1, 760);
}
