// Historial de lanzamientos de una dinámica en el panel: lista, personas, WhatsApp y borrado.
// Va con `src/components/admin/RoundHistory.astro`.
import { PUBLIC_STORE_NAME } from 'astro:env/client';
import { api } from './admin-session';
import { busy, escapeHtml, toast } from './ui';

interface Person {
  phone: string;
  name: string;
  news: boolean;
  createdAt: number;
  /** Puede no tener cupón todavía. */
  code?: string;
  percent?: number;
}

interface Round<P> {
  id: string;
  active: boolean;
  startedAt: number;
  endedAt?: number | null;
  people: P[];
}

interface Options<P, R> {
  /** GET → { rounds }   DELETE { round, phone } | { round } | { all: true } */
  endpoint: string;
  title: (r: R) => string;
  /** HTML de 36 px. */
  icon: (r: R) => string;
  prize: (r: R) => string;
  result: (r: R) => string;
  /** Mensaje de WhatsApp para una persona. */
  message: (p: P, r: R) => string;
  /** HTML con más datos o botones de una persona. */
  extra?: (p: P, r: R) => string;
  /** Texto cuando nadie participó. */
  empty: string;
  /** Después de borrar, con la lista nueva. */
  onDelete?: (rounds: R[]) => void;
}

const fmtDay = (ts: number) => new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(ts);
const fmtDate = (ts: number) => new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(ts);
const fmtPhone = (d: string) => (d.length === 12 && d.startsWith('52') ? `${d.slice(2, 5)} ${d.slice(5, 8)} ${d.slice(8)}` : `+${d}`);

export const couponMessage = (name: string, percent: number, code: string) =>
  `Hola ${name}, te escribimos de ${PUBLIC_STORE_NAME}. Tu cupón de ${percent}% de descuento es ${code} (un solo uso).`;

/** Devuelve la función que pinta los lanzamientos; con `null` avisa que no se pudieron cargar. */
export function roundHistory<P extends Person, R extends Round<P>>(o: Options<P, R>): (rounds: R[] | null) => void {
  const host = document.querySelector<HTMLElement>('[data-rounds]')!;
  const deleteAll = document.querySelector<HTMLButtonElement>('[data-delete-all]')!;

  const person = (p: P, r: R) => `
      <li class="person" data-phone="${escapeHtml(p.phone)}"${p.code ? ' data-won' : ''}>
        <div>
          <div class="person__name">${escapeHtml(p.name)}</div>
          <div class="muted small">${escapeHtml(fmtPhone(p.phone))} · ${escapeHtml(fmtDate(p.createdAt))}</div>
          <div class="small">${p.code ? `${escapeHtml(p.code)} · ${p.percent}% ` : ''}<span class="badge${p.news ? ' badge--available' : ''}">${p.news ? 'Acepta novedades' : 'Sin novedades'}</span></div>
          ${o.extra?.(p, r) ?? ''}
        </div>
        <a class="btn btn--whatsapp btn--sm" href="https://wa.me/${escapeHtml(p.phone)}?text=${encodeURIComponent(o.message(p, r))}" target="_blank" rel="noopener">WhatsApp</a>
        <button class="person__delete" type="button" data-delete aria-label="Eliminar a ${escapeHtml(p.name)}" title="Eliminar">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.2a1.5 1.5 0 0 0 1.5 1.3h6.2a1.5 1.5 0 0 0 1.5-1.3L17.5 7M10 11v5.5M14 11v5.5" /></svg>
        </button>
      </li>`;

  const dates = (r: R) =>
    r.active ? `Desde el ${fmtDay(r.startedAt)}` : `${fmtDay(r.startedAt)}${r.endedAt && fmtDay(r.endedAt) !== fmtDay(r.startedAt) ? ` al ${fmtDay(r.endedAt)}` : ''}`;

  const card = (r: R, open: boolean) => `
      <details class="round card" data-round="${escapeHtml(r.id)}"${open ? ' open' : ''}>
        <summary>
          ${o.icon(r)}
          <span class="round__info">
            <strong>${escapeHtml(o.title(r))}</strong>
            <small class="muted">${escapeHtml(dates(r))} · ${escapeHtml(o.prize(r))}</small>
            <small>${escapeHtml(o.result(r))}</small>
          </span>
          <span class="badge${r.active ? ' badge--available' : ''}">${r.active ? 'Activa' : 'Terminada'}</span>
        </summary>
        ${r.people.length ? `<ul class="people">${r.people.map((p) => person(p, r)).join('')}</ul>` : `<p class="people muted small">${escapeHtml(o.empty)}</p>`}
        ${r.active ? '' : '<div class="round__foot"><button class="btn btn--danger btn--sm" type="button" data-delete-round>Eliminar este lanzamiento</button></div>'}
      </details>`;

  function render(rounds: R[] | null) {
    if (!rounds) return void (host.innerHTML = '<p class="empty-state">No se pudieron cargar los datos.</p>');
    // Conserva abiertos los que la administradora estaba viendo; al entrar, abre el más reciente.
    const shown = [...host.querySelectorAll<HTMLDetailsElement>('details')];
    const open = new Set(shown.length ? shown.filter((d) => d.open).map((d) => d.dataset.round) : [rounds[0]?.id]);
    const ended = rounds.filter((r) => !r.active).length;
    deleteAll.hidden = !ended;
    deleteAll.dataset.count = String(ended);
    host.innerHTML = rounds.length
      ? rounds.map((r) => card(r, open.has(r.id))).join('')
      : '<p class="empty-state">Aún no la has lanzado. Aquí verás cada lanzamiento con sus participantes.</p>';
  }

  function remove(btn: HTMLButtonElement, body: object, done: string) {
    busy(btn, async () => {
      await api(o.endpoint, { method: 'DELETE', body: JSON.stringify(body) });
      toast(done, 'success');
      const { rounds } = await api<{ rounds: R[] }>(o.endpoint);
      render(rounds);
      o.onDelete?.(rounds);
    }).catch((err: Error) => err.message !== 'busy' && toast(err.message, 'error', 7000));
  }

  host.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLButtonElement>('[data-delete], [data-delete-round]');
    if (!btn) return;
    const round = btn.closest<HTMLElement>('[data-round]')!;
    const row = btn.closest<HTMLElement>('[data-phone]');
    if (row) {
      const coupon = 'won' in row.dataset ? ' Su cupón sigue sirviendo.' : '';
      if (!confirm(`¿Eliminar los datos de ${row.querySelector('.person__name')?.textContent ?? ''}?${coupon}`)) return;
      return remove(btn, { round: round.dataset.round, phone: row.dataset.phone }, 'Datos eliminados.');
    }
    if (!confirm(`¿Eliminar "${round.querySelector('strong')?.textContent ?? ''}" con los datos de sus participantes? No se puede deshacer. Los cupones entregados siguen sirviendo.`)) return;
    remove(btn, { round: round.dataset.round }, 'Lanzamiento eliminado.');
  });

  deleteAll.addEventListener('click', () => {
    const count = Number(deleteAll.dataset.count);
    const what = count === 1 ? 'el lanzamiento terminado' : `los ${count} lanzamientos terminados`;
    if (!confirm(`¿Eliminar ${what} con los datos de sus participantes? No se puede deshacer. Los cupones entregados siguen sirviendo.`)) return;
    remove(deleteAll, { all: true }, 'Historial eliminado.');
  });

  return render;
}
