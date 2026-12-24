import { ApiError } from './http';

const HOUR = 60 * 60 * 1000;

// shortcut: límite en memoria por IP; se reinicia con cada despliegue y no se comparte entre instancias. Basta con una sola instancia en Render.
export function rateLimiter(maxPerHour: number, message: string) {
  const recent = new Map<string, number[]>();
  return (ip: string) => {
    const now = Date.now();
    const hits = (recent.get(ip) ?? []).filter((t) => now - t < HOUR);
    if (hits.length >= maxPerHour) throw new ApiError(429, message);
    hits.push(now);
    recent.set(ip, hits);
    if (recent.size > 5000) recent.clear();
  };
}

/** Render pasa la IP real del visitante en x-forwarded-for. */
export const clientIp = (request: Request, clientAddress: string) =>
  request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || clientAddress || 'unknown';
