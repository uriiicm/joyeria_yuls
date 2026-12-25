// Cupón individual en PDF para enviarlo por WhatsApp. Repite el diseño de la hoja impresa
// (`.cupon` en admin/coupons.astro): si cambia uno, hay que cambiar el otro.
import { encode } from 'uqr';

const W = 100; // mm
const H = 62;
const SCALE = 20; // píxeles por mm
const DISPLAY = '"Cormorant Garamond", serif';
// Mismo diseño, con números alineados: canvas no permite pedir `lining-nums` como el CSS de la hoja.
const DIGITS = '"Cormorant Infant", "Cormorant Garamond", serif';
const BODY = 'Jost, sans-serif';
const PT = 25.4 / 72;

/** Fuentes y logo. Se cargan antes del toque: el menú de compartir solo abre justo después de él. */
export async function loadCouponAssets(): Promise<HTMLImageElement> {
  const logo = new Image();
  logo.src = '/logo.webp';
  await new Promise((resolve) => {
    const link = Object.assign(document.createElement('link'), {
      rel: 'stylesheet',
      href: 'https://fonts.googleapis.com/css2?family=Cormorant+Infant:wght@500&text=0123456789%25&display=swap',
      onload: resolve,
      onerror: resolve, // Sin ella se usa la fuente normal.
    });
    document.head.append(link);
  });
  await Promise.all([
    logo.decode(),
    ...[`italic 400 20px ${DISPLAY}`, `500 20px ${DIGITS}`, `400 20px ${BODY}`, `500 20px ${BODY}`].map((f) => document.fonts.load(f, '0123456789% aé')),
  ]);
  return logo;
}

function draw(c: { code: string; percent: number; note: string }, url: string, logo: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d')!;
  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => css.getPropertyValue(name).trim();
  const mm = (n: number) => n * SCALE;

  const text = (value: string, x: number, y: number, pt: number, font: string, fill: string, maxWidth = W) => {
    const set = (size: number) => (ctx.font = font.replace('$', `${mm(size * PT)}px`));
    set(pt);
    // Un nombre largo se achica en lugar de salirse.
    const width = ctx.measureText(value).width;
    if (width > mm(maxWidth)) set((pt * mm(maxWidth)) / width);
    ctx.fillStyle = fill;
    ctx.fillText(value, mm(x), mm(y));
    return ctx.measureText(value).width / SCALE;
  };
  const frame = (inset: number, radius: number, width: number, stroke: string) => {
    ctx.beginPath();
    ctx.roundRect(mm(inset), mm(inset), mm(W - inset * 2), mm(H - inset * 2), mm(radius));
    ctx.lineWidth = mm(width);
    ctx.strokeStyle = stroke;
    ctx.stroke();
  };

  const bg = ctx.createLinearGradient(0, 0, mm(W), mm(H));
  bg.addColorStop(0, color('--rose-50'));
  bg.addColorStop(0.6, color('--cream'));
  bg.addColorStop(1, '#f6eedf');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, mm(W), mm(H));
  frame(2, 2, 0.3, color('--gold'));
  frame(3.2, 1.2, 0.15, color('--gold-soft'));

  const ink = color('--ink');
  const left = 34;
  const logoH = (36 * logo.naturalHeight) / logo.naturalWidth;
  ctx.drawImage(logo, mm(left - 18), mm(7), mm(36), mm(logoH));

  ctx.textAlign = 'center';
  text(c.note ? `Un regalo para ${c.note}` : 'Un regalo para ti', left, 24, 14, `italic 400 $ ${DISPLAY}`, color('--gold'), 54);

  // El número y el "%" llevan tamaños distintos: se centran como un solo bloque.
  const big = `500 $ ${DIGITS}`;
  const measure = (value: string, pt: number) => {
    ctx.font = big.replace('$', `${mm(pt * PT)}px`);
    return ctx.measureText(value).width / SCALE;
  };
  const number = String(c.percent);
  const start = left - (measure(number, 50) + measure('%', 26)) / 2;
  ctx.textAlign = 'left';
  const numberWidth = text(number, start, 40.5, 50, big, ink);
  text('%', start + numberWidth, 40.5, 26, big, ink);

  ctx.textAlign = 'center';
  text('de descuento en nuestro drop', left, 46.5, 9.5, `400 $ ${BODY}`, ink);
  text('Toca este cupón para usarlo en la tienda', left, 54, 7.5, `400 $ ${BODY}`, color('--ink-soft'));

  const side = 78;
  const qr = encode(url, { border: 0 });
  const cell = Math.floor(mm(27) / qr.size); // píxeles enteros: sin líneas entre módulos
  const x0 = mm(side) - (cell * qr.size) / 2;
  const y0 = mm(12);
  ctx.fillStyle = ink;
  qr.data.forEach((row, y) => row.forEach((on, x) => on && ctx.fillRect(x0 + x * cell, y0 + y * cell, cell, cell)));
  text(c.code, side, 45, 10.5, `500 $ ${BODY}`, ink);
  text('Un solo uso', side, 49.5, 8, `400 $ ${BODY}`, color('--ink-soft'));
  return canvas;
}

/** PDF de una página con la imagen del cupón; al tocarlo abre `url`. */
export function couponPdf(c: { code: string; percent: number; note: string }, url: string, logo: HTMLImageElement): File {
  const canvas = draw(c, url, logo);
  const jpeg = Uint8Array.from(atob(canvas.toDataURL('image/jpeg', 0.92).split(',')[1]!), (ch) => ch.charCodeAt(0));
  const w = (W / PT).toFixed(2);
  const h = (H / PT).toFixed(2);
  const content = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
  const uri = url.replace(/[\\()]/g, '\\$&');

  const parts: (string | Uint8Array<ArrayBuffer>)[] = ['%PDF-1.4\n'];
  let size = parts[0]!.length;
  const push = (part: string | Uint8Array<ArrayBuffer>) => {
    parts.push(part);
    size += part.length;
  };
  const offsets: number[] = [];
  const object = (...body: (string | Uint8Array<ArrayBuffer>)[]) => {
    offsets.push(size);
    push(`${offsets.length} 0 obj\n`);
    body.forEach(push);
    push('\nendobj\n');
  };
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R /Annots [6 0 R] >>`);
  object(
    `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    jpeg,
    '\nendstream',
  );
  object(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  object(`<< /Type /Annot /Subtype /Link /Rect [0 0 ${w} ${h}] /Border [0 0 0] /A << /S /URI /URI (${uri}) >> >>`);
  const xref = size;
  push(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  push(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new File(parts, `Cupon-${c.code}.pdf`, { type: 'application/pdf' });
}
