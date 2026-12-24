// Cuenta regresiva del drop. Cada `[data-drop-ends]` se quita solo al llegar a cero
// (la página puede venir de caché y mostrarse después del cierre).
const pad = (n: number) => String(n).padStart(2, '0');

function tick() {
  document.querySelectorAll<HTMLElement>('[data-drop-ends]').forEach((el) => {
    const s = Math.floor((Number(el.dataset.dropEnds) - Date.now()) / 1000);
    if (s <= 0) return el.remove();
    const days = Math.floor(s / 86400);
    const parts = [`${pad(Math.floor(s / 3600) % 24)} h`, `${pad(Math.floor(s / 60) % 60)} m`, `${pad(s % 60)} s`];
    el.querySelector('[data-countdown]')!.textContent = `${days ? `${days} d ` : ''}${parts.join(' ')}`;
  });
}
tick();
setInterval(tick, 1000);
