// Prueba las reglas del apartado temporal. Uso: npm run test:holds
import assert from 'node:assert/strict';
import { HOLD_MS, ORDER_HOLD_MS, claim, extend, isMine, release } from '../src/lib/utils/holds.ts';

const now = 1_000_000;
const a = claim(null, 'a', now);
assert.deepEqual(a, { token: 'a', until: now + HOLD_MS, ordered: false });
assert.equal(claim(a, 'a', now + 1000), a, 'volver a tocar no reinicia el tiempo');
assert.equal(claim(a, 'b', now + 1000), a, 'otra persona no puede quitarla');
assert.equal(claim(a, 'b', now + HOLD_MS).token, 'b', 'al vencer queda libre');
assert.equal(isMine(a, 'a', now + HOLD_MS), false);

const o = extend(a, 'a', now + 1000);
assert.deepEqual(o, { token: 'a', until: now + 1000 + ORDER_HOLD_MS, ordered: true });
assert.equal(extend(o, 'a', now + 2000), o, 'solo se amplía una vez');
assert.equal(extend(a, 'b', now + 1000), a, 'no se amplía lo ajeno');
assert.equal(extend(a, 'a', now + HOLD_MS), a, 'no se amplía lo vencido');

assert.equal(release(a, 'a'), null);
assert.equal(release(a, 'b'), a, 'no se libera lo ajeno');
assert.equal(release(o, 'a'), o, 'un pedido hecho no se libera al vaciar el carrito');
console.log('✓ Reglas de apartado correctas');
