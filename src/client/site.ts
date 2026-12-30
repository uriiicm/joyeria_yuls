import { PUBLIC_SITE_URL } from 'astro:env/client';

/** Dirección pública de la tienda, sin "/" final. Va en todo lo que se comparte, aunque se haya entrado por otra dirección. */
export const siteUrl = () => new URL(PUBLIC_SITE_URL ?? location.origin).origin;
