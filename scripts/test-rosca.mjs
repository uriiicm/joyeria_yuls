// Prueba las reglas de la dinámica "Rosca de Reyes". Uso: npm run test:rosca
import assert from 'node:assert/strict';
import { addPlayer, averagePercent, DEFAULT_MONITO, DEFAULT_PRIZES, drawPrize, prizesProblem, publicRosca, roscaInvite, roscaProblem, withSaved } from '../src/lib/utils/rosca.ts';

const rosca = { name: '', prizes: DEFAULT_PRIZES, monito: DEFAULT_MONITO, startsAt: 100, closesAt: 200, validUntil: 300, monitos: 0 };

// Premios: con cada número del 0 al 99 salen exactamente las cantidades configuradas.
const count = (r, total) => {
  const seen = {};
  for (let n = 0; n < total; n++) {
    const p = drawPrize(r, (max) => (assert.equal(max, total), n));
    const key = p.monito ? 'monito' : p.percent;
    seen[key] = (seen[key] ?? 0) + 1;
  }
  return seen;
};
assert.deepEqual(count(rosca, 100), { 5: 50, 10: 35, 15: 12, monito: 3 });
assert.deepEqual(count({ ...rosca, monitos: 5 }, 97), { 5: 50, 10: 35, 15: 12 }, 'al llegar al máximo ya no sale');
assert.deepEqual(count({ ...rosca, prizes: [{ percent: 8, chance: 100 }], monito: { ...DEFAULT_MONITO, chance: 0 } }, 100), { 8: 100 });
assert.equal(averagePercent(DEFAULT_PRIZES, DEFAULT_MONITO), 8.4);

// Lo que la administradora puede guardar.
assert.equal(prizesProblem(DEFAULT_PRIZES, DEFAULT_MONITO), null);
assert.match(prizesProblem([{ percent: 5, chance: 50 }], DEFAULT_MONITO), /suman 53/);
for (const [prizes, monito] of [
  [[], DEFAULT_MONITO],
  [null, DEFAULT_MONITO],
  [[null], DEFAULT_MONITO],
  [[{ percent: 0, chance: 97 }], DEFAULT_MONITO],
  [[{ percent: 91, chance: 97 }], DEFAULT_MONITO],
  [[{ percent: 5.5, chance: 97 }], DEFAULT_MONITO],
  [[{ percent: NaN, chance: 97 }], DEFAULT_MONITO],
  [[{ percent: 5, chance: 0 }, { percent: 6, chance: 97 }], DEFAULT_MONITO],
  [DEFAULT_PRIZES, null],
  [DEFAULT_PRIZES, { ...DEFAULT_MONITO, max: 0 }],
  [DEFAULT_PRIZES, { ...DEFAULT_MONITO, percent: '20' }],
  [Array(7).fill({ percent: 5, chance: 10 }), { ...DEFAULT_MONITO, chance: 30 }],
]) assert.ok(prizesProblem(prizes, monito), JSON.stringify([prizes, monito]));

// Quién puede partir la rosca.
const player = { name: 'Ana', news: false, token: 't1', createdAt: 150, slice: 2, percent: 10, monito: false, code: 'A', validUntil: 300 };
const played = addPlayer(rosca, '521', player);
assert.equal(roscaProblem(null, '529', 't9', 150), 'over');
assert.equal(roscaProblem(rosca, '529', 't9', 99), 'soon');
assert.equal(roscaProblem(rosca, '529', 't9', 200), 'over');
assert.equal(roscaProblem({ ...rosca, endedAt: 120 }, '529', 't9', 150), 'over');
assert.equal(roscaProblem(played, '521', 't9', 150), 'phone');
assert.equal(roscaProblem(played, '529', 't1', 150), 'browser');
assert.equal(roscaProblem(played, '529', 't9', 150), null);

// El máximo de monitos se respeta aunque dos personas jueguen a la vez.
const almost = { ...rosca, monitos: 4 };
const last = addPlayer(almost, '522', { ...player, percent: 20, monito: true });
assert.equal(last.monitos, 5);
assert.equal(addPlayer(last, '523', { ...player, monito: true }), null);
assert.equal(addPlayer(last, '523', player).monitos, 5);

// Lo que ve cada quien.
assert.equal(publicRosca('1', rosca, null, 99), null, 'no aparece antes de empezar');
assert.deepEqual(publicRosca('1', rosca, null, 150), { id: '1', upTo: 20, phase: 'open' });
assert.equal(publicRosca('1', last, null, 150).upTo, 15, 'sin monitos no promete su descuento');
assert.equal(publicRosca('1', rosca, null, 200), null);
const mine = publicRosca('1', played, 't1', 250);
assert.deepEqual(mine.won, { slice: 2, percent: 10, monito: false, code: 'A', validUntil: 300 }, 'al terminar sigue viendo su cupón');
assert.equal(publicRosca('1', played, 't1', 300), null, 'hasta que vence');
assert.equal(roscaInvite(mine).action, 'Ver mi cupón');

// Candado del navegador.
const open = publicRosca('1', rosca, null, 150);
const saved = { round: '1', slice: 3, percent: 15, monito: false, code: 'B', validUntil: 300 };
assert.deepEqual(withSaved(open, saved).won, { slice: 3, percent: 15, monito: false, code: 'B', validUntil: 300 });
assert.equal(withSaved(open, { ...saved, round: '2' }), open, 'un lanzamiento nuevo se vuelve a jugar');
assert.equal(withSaved(mine, saved), mine, 'manda lo que dice el servidor');
for (const bad of [null, 5, 'x', {}, { ...saved, slice: 8 }, { ...saved, code: 1 }]) assert.equal(withSaved(open, bad), open);
assert.equal(withSaved(null, saved), null);
console.log('✓ Reglas de la Rosca de Reyes correctas');
