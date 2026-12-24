// Cuenta regresiva del drop. Antes de `data-drop-starts` cuenta hacia la apertura; después, hacia el cierre,
// y cada `[data-drop-ends]` se quita solo al llegar a cero (la página puede venir de caché).
const pad = (n: number) => String(n).padStart(2, '0');

export function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(s / 86400);
  return `${days ? `${days} d ` : ''}${pad(Math.floor(s / 3600) % 24)} h ${pad(Math.floor(s / 60) % 60)} m ${pad(s % 60)} s`;
}

function tick() {
  const now = Date.now();
  document.querySelectorAll<HTMLElement>('[data-drop-ends]').forEach((el) => {
    const ends = Number(el.dataset.dropEnds);
    if (ends - now < 1000) return el.remove();
    const starts = Number(el.dataset.dropStarts ?? 0);
    const label = el.querySelector('[data-countdown-label]');
    if (label) label.textContent = starts > now ? 'Abre en' : 'Termina en';
    el.querySelector('[data-countdown]')!.textContent = formatCountdown((starts > now ? starts : ends) - now);
  });
}
tick();
setInterval(tick, 1000);
