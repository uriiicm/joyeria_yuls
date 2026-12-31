// La rosca sobre su plato: ocho rebanadas, el cuchillo que sigue al puntero y el corte.
// El marcado está en `src/components/catalog/RoscaModal.astro`. Solo dibuja: el premio lo decide el servidor.
import { SLICES, type Drawn } from '../lib/utils/rosca';
import { sleep } from './ui';

const STEP = 360 / SLICES;
const rad = (deg: number) => (deg * Math.PI) / 180;
/** Punto a `r` % del centro de una caja. Los ángulos van en contra del reloj, desde la derecha. */
const at = (deg: number, r: number) => ({ x: 50 + r * Math.cos(rad(deg)), y: 50 - r * Math.sin(rad(deg)) });

/** Recorte de una rebanada: deja fuera el hueco de la rosca para que ahí no se pueda elegir nada. */
export const sliceClip = (i: number): string => {
  const from = i * STEP;
  const outer = [0, 1, 2, 3].map((n) => at(from + (n * STEP) / 3, 54));
  const inner = [at(from + STEP, 14), at(from, 14)];
  return `polygon(${[...outer, ...inner].map((p) => `${p.x.toFixed(2)}% ${p.y.toFixed(2)}%`).join(',')})`;
};

/** Hacia dónde se separa una rebanada, en % del tamaño de la rosca. */
export const sliceShift = (i: number, r: number) => {
  const p = at((i + 0.5) * STEP, r);
  return { x: p.x - 50, y: p.y - 50 };
};

/** Con esta inclinación descansa y sigue al puntero: la punta arriba a la izquierda y el mango hacia la mano. */
const HELD = -38;

export function roscaBoard(board: HTMLElement) {
  const ring = board.querySelector<HTMLElement>('[data-board-ring]')!;
  const knife = board.querySelector<HTMLElement>('[data-board-knife]')!;
  const prize = board.querySelector<HTMLElement>('[data-board-prize]')!;
  const baby = board.querySelector<HTMLElement>('[data-board-baby]')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pick: ((slice: number) => void) | null = null;

  const slices = Array.from({ length: SLICES }, (_, i) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'slice' });
    button.setAttribute('aria-label', `Rebanada ${i + 1} de ${SLICES}`);
    const { x, y } = sliceShift(i, 1);
    button.style.setProperty('--dx', x.toFixed(3));
    button.style.setProperty('--dy', y.toFixed(3));
    button.style.setProperty('--i', String(i));
    const piece = document.createElement('span');
    piece.style.clipPath = sliceClip(i);
    button.append(piece);
    button.addEventListener('click', () => pick?.(i));
    return button;
  });
  ring.replaceChildren(...slices);

  const pose = (x: number, y: number, deg: number, scale = 1) => `translate(${x}px, ${y}px) rotate(${deg}deg) scale(${scale})`;
  /** Punto de la rosca, en px del plato. */
  const spot = (deg: number, r: number) => {
    const p = at(deg, r);
    return { x: ring.offsetLeft + (ring.offsetWidth * p.x) / 100, y: ring.offsetTop + (ring.offsetHeight * p.y) / 100 };
  };

  // Con ratón, el cuchillo es el puntero.
  board.addEventListener('pointermove', (e) => {
    if (!pick || e.pointerType !== 'mouse') return;
    const box = board.getBoundingClientRect();
    board.classList.add('is-held');
    knife.style.transform = pose(e.clientX - box.left, e.clientY - box.top, HELD);
  });
  const rest = () => {
    board.classList.remove('is-held');
    knife.style.transform = '';
  };
  board.addEventListener('pointerleave', rest);

  /** Baja el cuchillo por los dos lados de la rebanada. */
  async function cut(slice: number) {
    if (still) return;
    knife.classList.add('is-cutting');
    let turn = HELD;
    // Al tocar con el dedo no hay cuchillo a la vista: entra desde arriba a la derecha.
    let from = knife.style.transform || pose(board.offsetWidth, -40, HELD, 1.3);
    for (const deg of [slice * STEP, (slice + 1) * STEP]) {
      // La hoja va sobre la línea del corte, con la punta hacia el centro.
      // Gira por el lado más corto.
      turn += ((((-90 - deg - turn) % 360) + 540) % 360) - 180;
      const [far, near] = [spot(deg, 34), spot(deg, 15)];
      const frames = [
        { transform: from, offset: 0 },
        { transform: pose(far.x, far.y, turn, 1.12), offset: 0.42, easing: 'ease-in' },
        { transform: pose(near.x, near.y, turn), offset: 0.7 },
        { transform: pose(far.x, far.y, turn), offset: 0.86 },
        { transform: pose(near.x, near.y, turn), offset: 1 },
      ];
      await knife.animate(frames, { duration: 720, easing: 'ease-in-out', fill: 'forwards' }).finished;
      from = pose(near.x, near.y, turn);
    }
  }

  function release() {
    knife.getAnimations().forEach((a) => a.cancel());
    knife.classList.remove('is-cutting');
    rest();
  }

  return {
    /** Espera una rebanada. `onPick` se llama una sola vez. */
    choose(onPick: (slice: number) => void) {
      this.reset();
      board.classList.add('is-ready');
      slices.forEach((s) => (s.disabled = false));
      pick = (slice) => {
        pick = null;
        board.classList.remove('is-ready');
        slices.forEach((s) => (s.disabled = true));
        slices[slice]!.classList.add('is-chosen');
        onPick(slice);
      };
    },
    /** Rosca completa, sin poder elegir. */
    reset() {
      pick = null;
      release();
      board.classList.remove('is-ready', 'is-open', 'is-monito');
      slices.forEach((s) => {
        s.disabled = true;
        s.classList.remove('is-chosen');
      });
    },
    cut,
    /** Separa la rebanada y muestra su premio. */
    async reveal(slice: number, won: Drawn, animate: boolean) {
      this.reset();
      slices[slice]!.classList.add('is-chosen');
      const { x, y } = sliceShift(slice, 40);
      baby.style.setProperty('--x', `${50 + x}%`);
      baby.style.setProperty('--y', `${50 + y}%`);
      prize.textContent = `${won.percent}%`;
      board.classList.toggle('is-instant', !animate);
      board.classList.add('is-open');
      board.classList.toggle('is-monito', won.monito);
      if (animate && !still) await sleep(won.monito ? 1500 : 1100);
    },
  };
}
