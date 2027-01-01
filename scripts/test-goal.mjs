// Prueba las reglas de la dinámica "Meta entre todas". Uso: npm run test:goal
import assert from 'node:assert/strict';
import { findMember, giveCodes, goalBar, goalProgress, joinGoal, joinProblem, memberCount, prizeOf, publicGoal, settle } from '../src/lib/utils/goal.ts';

const base = { name: '', target: 3, percent: 15, consolation: 5, closesAt: 1000, keepOpen: false, startedAt: 0 };
const join = (g, n, at = n) => joinGoal(g, `52${n}`, { name: `P${n}`, news: false, token: `t${n}`, createdAt: at });

// Mientras se junta.
let g = join(join(base, 1), 2);
assert.equal(settle(g, 10), g, 'si nada cambia, no se escribe');
assert.equal(prizeOf(g), null, 'el premio aún no se decide');
assert.equal(joinProblem(g, '521', 'otro'), 'phone');
assert.equal(joinProblem(g, '529', 't1'), 'browser');
assert.equal(joinProblem(g, '529', 't9'), null);
assert.equal(joinProblem(null, '529', 't9'), 'over');
assert.equal(findMember(g, 't2').number, 2);
assert.equal(publicGoal(g, 't2').phase, 'joined');
assert.equal(publicGoal(g, null).phase, 'open');
assert.equal(goalBar(publicGoal(g, 't2')).text, 'Ya somos 2 de 3. Falta 1 para tu 15%');
assert.equal(goalProgress(publicGoal(g, null)), 67);

// Se llega a la meta: cierra y todas ganan el descuento completo.
const full = join(g, 3);
assert.equal(full.reachedAt, 3);
assert.equal(full.endedAt, 3);
assert.equal(prizeOf(full), 15);
assert.equal(joinProblem(full, '529', 't9'), 'over');
const won = giveCodes(full, { 521: 'A', 522: 'B', 523: 'C' }, 15);
assert.deepEqual(Object.values(won.people).map((m) => m.code), ['A', 'B', 'C']);
assert.deepEqual(giveCodes(won, { 521: 'X', 522: 'Y', 523: 'Z' }, 15), won, 'nadie recibe dos cupones');
assert.deepEqual(publicGoal(won, 't1').coupon, { code: 'A', percent: 15 });
assert.equal(publicGoal(won, 'otra'), null, 'quien no se registró ya no ve nada');

// Abierta hasta el cierre: quien llega después también gana.
const open = join({ ...g, keepOpen: true }, 3);
assert.equal(open.endedAt ?? null, null);
assert.equal(prizeOf(open), 15);
const late = giveCodes(join(giveCodes(open, { 521: 'A', 522: 'B', 523: 'C' }, 15), 4), { 524: 'D' }, 15);
assert.equal(late.people['524'].code, 'D');
// El cupón lleva el nombre de su dueña: si otra se registra mientras se crea, no se lo queda.
const crossed = giveCodes(join(open, 0), { 521: 'A', 522: 'B', 523: 'C' }, 15);
assert.equal(crossed.people['521'].code, 'A');
assert.equal(crossed.people['520'].code, undefined);
assert.equal(settle(late, 1000).endedAt, 1000);
// Borrar a alguien después de llegar no quita el premio.
const { 521: _, ...rest } = open.people;
assert.equal(prizeOf(settle({ ...open, people: rest }, 1000)), 15);

// No se llega: premio menor, o ninguno.
const short = settle(g, 5000);
assert.equal(short.endedAt, 1000, 'cierra en su fecha aunque nadie entre a esa hora');
assert.equal(prizeOf(short), 5);
assert.equal(prizeOf(settle({ ...g, consolation: 0 }, 5000)), 0);
assert.equal(publicGoal(settle({ ...g, consolation: 0 }, 5000), 't1'), null);

// Bajar la meta a lo que ya se juntó también la cumple.
assert.equal(prizeOf(settle({ ...g, target: 2 }, 10)), 15);
assert.equal(memberCount(base), 0);
console.log('✓ Reglas de la meta entre todas correctas');
