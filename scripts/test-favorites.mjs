// Prueba la liga de favoritas. Uso: npm run test:favorites
import assert from 'node:assert/strict';
import { MAX_FAVORITES, favoritesList, parseFavorites } from '../src/lib/utils/favorites.ts';

const codes = ['JOY-000012', 'JOY-000003', 'JOY-1234567'];
assert.equal(favoritesList(codes), '12-3-1234567');
assert.deepEqual(parseFavorites(favoritesList(codes)), codes, 'ida y vuelta, en el mismo orden');
assert.deepEqual(parseFavorites('5-5-7'), ['JOY-000005', 'JOY-000007'], 'sin repetir');
for (const bad of ['', '-', '5-', 'abc', '5/7', '5-<b>', '1234567890']) assert.deepEqual(parseFavorites(bad), [], bad);
assert.equal(parseFavorites(Array.from({ length: 80 }, (_, i) => i + 1).join('-')).length, MAX_FAVORITES);
console.log('Favoritas: OK');
