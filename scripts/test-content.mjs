// Prueba las temáticas de Admin → Contenido. Uso: npm run test:content
import assert from 'node:assert/strict';
import { buildStoryPrompt, COPY_LIMITS, fillCopy, GROUPS, LAYOUTS, pickFresh, publicBatch, THEMES } from '../src/lib/utils/content.ts';

assert.equal(new Set(THEMES.map((t) => t.id)).size, THEMES.length);
assert.deepEqual([...new Set(THEMES.map((t) => t.group))], [...GROUPS]);
assert.deepEqual(THEMES.filter((t) => t.dynamic).map((t) => t.dynamic), ['hunt', 'goal', 'quiz', 'rosca'], 'una temática por dinámica');

for (const t of THEMES) {
  // El doble de las que se usan: así la siguiente vez no se repite ninguna.
  assert.ok(new Set(t.scenes).size >= LAYOUTS.length * 2 && new Set(t.copies.map((c) => c.title)).size >= LAYOUTS.length * 2, t.id);
  for (const live of [null, { percent: 90, target: 500 }]) {
    for (const c of t.copies.map((x) => fillCopy(x, live))) {
      for (const [k, max] of Object.entries(COPY_LIMITS)) assert.ok(c[k] && c[k].length <= max, `${t.id}: "${c[k]}" (${c[k].length})`);
      assert.ok(!/[{}]/.test(c.text), c.text);
      if (!live) assert.ok(!c.text.includes('%'), 'apagada no promete un porcentaje');
      else if (t.dynamic) assert.ok(c.text.includes('90%'), c.text);
    }
  }
  for (const layout of LAYOUTS) {
    const prompt = buildStoryPrompt(t.scenes[0], layout);
    assert.ok(prompt.includes(t.scenes[0]) && prompt.includes('no text') && prompt.length < 5000);
  }
}

// Tres distintas, y ninguna de la vez anterior.
const random = (max) => Math.floor(Math.random() * max);
for (let i = 0; i < 300; i++) {
  const first = pickFresh(6, 3, [], random);
  const second = pickFresh(6, 3, first, random);
  assert.equal(new Set([...first, ...second]).size, 6);
}
assert.equal(new Set(pickFresh(4, 3, [0, 1], random)).size, 3, 'si no alcanzan, puede repetir');

// El panel no recibe datos internos.
const image = { layout: 'marco', scene: 0, copyIndex: 0, copy: THEMES[0].copies[0], status: 'pending', attempt: 1, submittedAt: 1, statusUrl: 'https://x' };
assert.deepEqual(Object.keys(publicBatch('1', { theme: 'a', title: 'A', model: 'm', createdAt: 1, images: [image] }).images[0]), ['layout', 'copy', 'status', 'key', 'error']);
console.log('✓ Temáticas de Contenido correctas');
