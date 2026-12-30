import type { APIContext } from 'astro';

const COOKIE = 'hold-token';

/** Identificador anónimo de la visitante, para apartar piezas y cupones sin cuenta. */
export function visitorToken({ cookies }: APIContext): string {
  const current = cookies.get(COOKIE)?.value;
  const token = current && /^[0-9a-f-]{36}$/.test(current) ? current : crypto.randomUUID();
  // Se renueva en cada visita: 30 días desde la última, no desde la primera.
  cookies.set(COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', secure: import.meta.env.PROD, maxAge: 60 * 60 * 24 * 30 });
  return token;
}
