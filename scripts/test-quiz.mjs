// Prueba las reglas de la dinámica "¿Qué joya eres?". Uso: npm run test:quiz
import assert from 'node:assert/strict';
import { cleanInstagram, DEFAULT_CONTENT, JEWELS, LIMITS, markShared, parseJewels, playProblem, publicQuiz, quizInvite, resultOf, suggestJewels, validAnswers } from '../src/lib/utils/quiz.ts';

// Resultado: gana la mayoría de las tres primeras; la cuarta no cuenta.
assert.equal(resultOf([0, 0, 3, 3]), 'perla');
assert.equal(resultOf([1, 2, 1, 0]), 'corazon');
assert.equal(resultOf([3, 2, 2, 0]), 'mariposa');
assert.equal(resultOf([0, 1, 3, 1]), 'diamante', 'sin mayoría decide la tercera');
assert.ok(validAnswers([0, 1, 2, 3]));
for (const bad of [null, [0, 1, 2], [0, 1, 2, 4], [0, 1, 2, -1], [0, 1, 2, '3'], [0, 1, 2, 1.5]]) assert.ok(!validAnswers(bad));

// Quién puede recibir cupón.
const player = { name: 'Ana', news: false, instagram: 'ana', result: 'perla', forWhom: 'Para mí', token: 't1', createdAt: 1, code: 'A', percent: 10, bonus: 10 };
const quiz = { name: '', percent: 12, bonus: 5, startedAt: 0, people: { 521: player } };
assert.equal(playProblem(null, '529', 't9'), 'over');
assert.equal(playProblem({ ...quiz, endedAt: 5 }, '529', 't9'), 'over');
assert.equal(playProblem(quiz, '521', 't9'), 'phone');
assert.equal(playProblem(quiz, '529', 't1'), 'browser');
assert.equal(playProblem(quiz, '529', 't9'), null);

// Compartir sube su descuento una sola vez, con el extra que se le prometió, y se puede deshacer.
const shared = markShared(player, true, 50);
assert.equal(shared.percent, 20);
assert.equal(markShared(shared, true, 60), shared);
assert.equal(markShared(shared, false, 70).percent, 10);

// Lo que ve cada quien.
assert.equal(publicQuiz(quiz, DEFAULT_CONTENT, null).percent, 12);
assert.deepEqual(publicQuiz(quiz, DEFAULT_CONTENT, 't1').won, { result: 'perla', code: 'A', percent: 10, shared: false });
assert.equal(publicQuiz({ ...quiz, endedAt: 5 }, DEFAULT_CONTENT, 'otra'), null);
assert.ok(publicQuiz({ ...quiz, endedAt: 5 }, DEFAULT_CONTENT, 't1'), 'quien ganó sigue viendo su cupón al terminar');
assert.deepEqual(quizInvite(publicQuiz(quiz, DEFAULT_CONTENT, null)), { title: '¿Qué joya eres?', text: 'Descúbrelo en 4 preguntas y gana 12%', action: 'Jugar' });

// Instagram.
assert.equal(cleanInstagram(' @Ana.Lopez_1 '), 'ana.lopez_1');
assert.equal(cleanInstagram('https://www.instagram.com/ana/?hl=es'), 'ana');
assert.equal(cleanInstagram(''), '');
assert.equal(cleanInstagram('ana lopez'), null);

// Estilos: propuesta y lo guardado.
assert.deepEqual(suggestJewels(['Collar Corazón de Perla', '', 'romántico']), ['perla', 'corazon']);
assert.deepEqual(suggestJewels(['Anillo solitario', 'Zirconia']), ['diamante']);
assert.deepEqual(suggestJewels(['Aretes de aro']), []);
assert.deepEqual(parseJewels(''), []);
assert.deepEqual(parseJewels('mariposa,otra,perla'), ['mariposa', 'perla']);

// Los textos de fábrica caben en sus límites.
for (const q of DEFAULT_CONTENT.questions) {
  assert.ok(q.text.length <= LIMITS.question && q.options.length === JEWELS.length);
  assert.ok(q.options.every((o) => o.length <= LIMITS.option));
}
for (const j of JEWELS) for (const k of ['name', 'tagline', 'text']) assert.ok(DEFAULT_CONTENT.results[j][k].length <= LIMITS[k], `${j}.${k}`);
console.log('✓ Reglas de "¿Qué joya eres?" correctas');
