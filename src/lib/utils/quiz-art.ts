// Dijes de los cuatro resultados de "¿Qué joya eres?", dibujados en SVG de 400 × 460. La argolla queda arriba, al centro.
// Se usan como imagen (`artUrl`): así los degradados de uno no chocan con los de otro y también sirven en un lienzo.
import type { Jewel } from './quiz';

const GOLD = `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbeec6"/><stop offset=".3" stop-color="#dcb964"/><stop offset=".55" stop-color="#b08d57"/><stop offset=".75" stop-color="#e6ca84"/><stop offset="1" stop-color="#8f6b34"/></linearGradient>`;
const shine = (x: number, y: number, r: number) =>
  `<path fill="#fff" d="M${x} ${y - r}Q${x + r * 0.1} ${y - r * 0.1} ${x + r} ${y}Q${x + r * 0.1} ${y + r * 0.1} ${x} ${y + r}Q${x - r * 0.1} ${y + r * 0.1} ${x - r} ${y}Q${x - r * 0.1} ${y - r * 0.1} ${x} ${y - r}Z"/>`;
/** Piedrita engarzada. */
const stone = (x: number, y: number, r: number) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#g)" stroke="#8a6832" stroke-width="1"/><circle cx="${x}" cy="${y}" r="${r * 0.7}" fill="#fffaf0"/><path d="M${x - r * 0.6} ${y}L${x} ${y - r * 0.6}L${x + r * 0.6} ${y}L${x} ${y + r * 0.6}Z" fill="#efe0c0"/>`;
const bail = `<ellipse cx="200" cy="30" rx="15" ry="23" fill="none" stroke="#8a6832" stroke-width="11"/><ellipse cx="200" cy="30" rx="15" ry="23" fill="none" stroke="url(#g)" stroke-width="8"/>`;

const petal = (angle: number) => `<path transform="rotate(${angle} 200 104)" d="M200 104C176 116 172 146 200 172C228 146 224 116 200 104Z" fill="url(#g)" stroke="#8a6832" stroke-width="1.5"/>`;

const WING = `
  <path d="M206 218C214 150 262 84 342 82C388 82 388 140 366 180C342 222 280 244 208 240Z" fill="url(#w)" stroke="url(#g)" stroke-width="9" stroke-linejoin="round"/>
  <path d="M208 246C268 240 334 262 334 318C334 372 276 396 246 362C224 336 212 292 206 262Z" fill="url(#v)" stroke="url(#g)" stroke-width="9" stroke-linejoin="round"/>
  <g fill="none" stroke="url(#g)" stroke-width="4" stroke-linecap="round"><path d="M212 226C246 186 290 146 344 118M214 230C262 210 318 186 364 168M212 222C222 176 250 130 292 98M212 256C246 276 288 296 322 326M210 262C226 300 246 334 272 362"/></g>`;

const HEART = (s: number) => `<path transform="translate(200 238) scale(${s})" d="M0 138C-30 108-138 48-138-40C-138-92-100-124-62-124C-34-124-12-110 0-86C12-110 34-124 62-124C100-124 138-92 138-40C138 48 30 108 0 138Z"`;

const ART: Record<Jewel, string> = {
  perla: `<defs>${GOLD}
    <radialGradient id="p" cx=".36" cy=".3" r=".78"><stop offset="0" stop-color="#fff"/><stop offset=".28" stop-color="#fff8f0"/><stop offset=".55" stop-color="#f3e2d6"/><stop offset=".8" stop-color="#d9c0ae"/><stop offset=".94" stop-color="#b99a86"/><stop offset="1" stop-color="#cdb3a0"/></radialGradient>
    <radialGradient id="q" cx=".7" cy=".78" r=".45"><stop offset="0" stop-color="#ffe6e0" stop-opacity=".95"/><stop offset="1" stop-color="#ffe6e0" stop-opacity="0"/></radialGradient></defs>
    ${bail}<rect x="195" y="52" width="10" height="38" fill="url(#g)" stroke="#8a6832" stroke-width="1.5"/><circle cx="200" cy="276" r="148" fill="url(#p)"/><circle cx="200" cy="276" r="148" fill="url(#q)"/>
    <ellipse cx="146" cy="216" rx="40" ry="25" transform="rotate(-38 146 216)" fill="#fff" opacity=".9"/><circle cx="110" cy="272" r="9" fill="#fff" opacity=".7"/>
    ${[-74, -37, 0, 37, 74].map(petal).join('')}${[-74, -37, 0, 37, 74].map((a) => `<g transform="rotate(${a} 200 104)">${stone(200, 146, 7)}</g>`).join('')}
    <circle cx="200" cy="96" r="27" fill="url(#g)" stroke="#8a6832" stroke-width="1.5"/>${stone(200, 96, 17)}`,
  corazon: `<defs>${GOLD}
    <radialGradient id="r" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="#fbe5df"/><stop offset=".35" stop-color="#e9bdb4"/><stop offset=".7" stop-color="#c98a80"/><stop offset="1" stop-color="#95564f"/></radialGradient></defs>
    ${bail}<rect x="195" y="52" width="10" height="128" fill="url(#g)" stroke="#8a6832" stroke-width="1.5"/><circle cx="200" cy="82" r="24" fill="url(#g)" stroke="#8a6832" stroke-width="1.5"/>${stone(200, 82, 15)}
    <g transform="translate(0 18)">${HEART(1.2)} fill="url(#g)" stroke="#8a6832" stroke-width="1.5"/>
    ${['#8a6832" stroke-width="15', '#fffaf0" stroke-width="11'].map((stroke) => `${HEART(1.055)} fill="none" stroke-linecap="round" stroke-dasharray="0 22.4" stroke="${stroke}"/>`).join('')}
    ${HEART(0.92)} fill="#8a6832"/>${HEART(0.89)} fill="url(#r)"/>
    <path d="M104 196C100 160 122 142 146 142" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round" opacity=".75"/><circle cx="106" cy="224" r="7" fill="#fff" opacity=".7"/>
    ${shine(262, 178, 26)}</g>`,
  mariposa: `<defs>${GOLD}
    <linearGradient id="w" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#fdf3e4"/><stop offset=".45" stop-color="#f3d5cb"/><stop offset="1" stop-color="#d49c90"/></linearGradient>
    <linearGradient id="v" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6e6"/><stop offset=".6" stop-color="#f0dcb4"/><stop offset="1" stop-color="#cfa65a"/></linearGradient></defs>
    ${bail}${WING}<g transform="matrix(-1 0 0 1 400 0)">${WING}</g>
    ${[60, 340].map((x) => stone(x, 112, 11)).join('')}${[86, 314].map((x) => stone(x, 322, 10)).join('')}${[112, 288].map((x) => stone(x, 190, 7)).join('')}
    <path d="M196 148C190 112 172 92 150 88M204 148C210 112 228 92 250 88" fill="none" stroke="url(#g)" stroke-width="5" stroke-linecap="round"/><circle cx="149" cy="88" r="7" fill="url(#g)"/><circle cx="251" cy="88" r="7" fill="url(#g)"/>
    <rect x="195" y="52" width="10" height="98" fill="url(#g)" stroke="#8a6832" stroke-width="1.5"/>
    <path d="M200 176C216 196 216 250 200 350C184 250 184 196 200 176Z" fill="url(#g)" stroke="#8a6832" stroke-width="1.5"/><circle cx="200" cy="162" r="18" fill="url(#g)" stroke="#8a6832" stroke-width="1.5"/>
    ${stone(200, 206, 9)}${stone(200, 230, 8)}${stone(200, 252, 6.5)}`,
  diamante: `<defs>${GOLD}</defs>${bail}
    <path d="M200 54V92M152 118L200 84L248 118" fill="none" stroke="url(#g)" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/>
    <g stroke="#cbb68f" stroke-width="1.5" stroke-linejoin="round">
      <path d="M108 120H292L372 208L200 420L28 208Z" fill="#fff"/>
      <path fill="#f1e8da" d="M108 120L122 208H28Z"/><path fill="#fff" d="M108 120H160L122 208Z"/><path fill="#e2d3ba" d="M160 120L200 208H122Z"/><path fill="#fffdf8" d="M160 120H240L200 208Z"/><path fill="#f6eee0" d="M240 120L278 208H200Z"/><path fill="#d8c6a6" d="M240 120H292L278 208Z"/><path fill="#fbf6ec" d="M292 120L372 208H278Z"/>
      <path fill="#e6d8bf" d="M28 208H122L200 420Z"/><path fill="#fffefb" d="M122 208H164L200 420Z"/><path fill="#efe4d0" d="M164 208H236L200 420Z"/><path fill="#d3bf9b" d="M236 208H278L200 420Z"/><path fill="#f7efe1" d="M278 208H372L200 420Z"/>
      <path fill="#fff" opacity=".7" d="M28 208H76L200 420Z"/><path fill="#c9b48d" opacity=".55" d="M330 208H372L200 420Z"/>
    </g>
    <path d="M108 120H292L372 208L200 420L28 208Z" fill="none" stroke="url(#g)" stroke-width="8" stroke-linejoin="round"/>
    ${[[108, 120], [292, 120], [372, 208], [28, 208], [200, 420]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11" fill="url(#g)" stroke="#8a6832" stroke-width="1.5"/>`).join('')}
    ${shine(150, 166, 34)}${shine(286, 262, 20)}`,
};

export const ART_RATIO = 460 / 400;

export const artUrl = (jewel: Jewel): string =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="920" viewBox="0 0 400 460">${ART[jewel]}</svg>`)}`;
