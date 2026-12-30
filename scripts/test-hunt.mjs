// Prueba las reglas de la dinámica de íconos escondidos. Uso: npm run test:hunt
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { alreadyWon, arrange, claimedCount, claimProblem, claimSpot } from '../src/lib/utils/hunt.ts';

const ids = Array.from({ length: 30 }, (_, i) => `joya-${i}`);
const base = { round: '1', enabled: true, icon: 'mariposa', percent: 10, total: 20 };
const spotsOf = (h) => Object.keys(h.spots);

let h = arrange(base, ids, randomInt);
assert.equal(spotsOf(h).length, 10, 'como mucho una de cada tres joyas');
assert.equal(spotsOf(arrange({ ...base, total: 4 }, ids, randomInt)).length, 4, 'un ícono por cupón');
assert.equal(spotsOf(arrange(base, ['a'], randomInt)).length, 1);
assert.deepEqual(arrange(base, [], randomInt).spots, {});
assert.deepEqual(arrange({ ...h, enabled: false }, ids, randomInt).spots, {}, 'apagada no esconde nada');
for (const { x, y } of Object.values(h.spots)) {
  assert.ok([x, y].every((n) => n >= 12 && n <= 88) && [x, y].some((n) => n === 12 || n === 88), 'en la orilla, sin salirse');
}
assert.deepEqual(arrange(h, ids, randomInt), h, 'si nada cambia, no se mueven');

// Una joya vendida pierde su ícono, que pasa a otra; los demás se quedan.
const [sold, ...rest] = spotsOf(h);
const moved = arrange(h, ids.filter((id) => id !== sold), randomInt);
assert.equal(moved.spots[sold], undefined);
assert.equal(spotsOf(moved).length, 10);
for (const id of rest) assert.deepEqual(moved.spots[id], h.spots[id]);

// Reglas para ganar.
const empty = ids.find((id) => !h.spots[id]);
assert.equal(claimProblem(null, sold, '1', 'a'), 'over');
assert.equal(claimProblem({ ...h, enabled: false }, sold, '1', 'a'), 'over');
assert.equal(claimProblem(h, empty, '1', 'a'), 'moved');
assert.equal(claimProblem(h, sold, '1', 'a'), null);
const won = claimSpot(h, sold, '1', 'a', 'YULI-222222', ids, randomInt);
assert.equal(won.spots[sold], undefined, 'el ícono encontrado cambia de joya');
assert.equal(spotsOf(won).length, 10);
assert.equal(alreadyWon(won, 'a'), true);
const next = spotsOf(won)[0];
assert.equal(claimProblem(won, next, '1', 'b'), 'repeated', 'mismo teléfono');
assert.equal(claimProblem(won, next, '2', 'a'), 'repeated', 'mismo navegador');
assert.equal(claimProblem(won, next, '2', 'b'), null);

// Se entregan exactamente los cupones configurados y se apaga sola.
for (let i = 0; h.enabled; i++) h = claimSpot(h, spotsOf(h)[0], `t${i}`, `v${i}`, 'x', ids, randomInt);
assert.equal(claimedCount(h), 20);
assert.deepEqual(h.spots, {});
// Con una sola joya, el ícono se queda en ella mientras haya cupones.
const single = claimSpot(arrange(base, ['a'], randomInt), 'a', '1', 'a', 'x', ['a'], randomInt);
assert.deepEqual(spotsOf(single), ['a']);
console.log('✓ Reglas de la dinámica de íconos correctas');
