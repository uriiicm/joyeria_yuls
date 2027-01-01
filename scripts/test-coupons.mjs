// Prueba las reglas del drop y de los cupones. Uso: npm run test:coupons
import assert from 'node:assert/strict';
import { canReopen, couponPhase, deleteFinished, discountOf, discountedPrice, isExpired, makeCode, normalizeCode, useForOrder } from '../src/lib/utils/coupons.ts';
import { dropPhase } from '../src/lib/utils/drop.ts';
import { ORDER_HOLD_MS } from '../src/lib/utils/holds.ts';

const drop = { enabled: true, startsAt: 1000, endsAt: 2000 };
assert.deepEqual([999, 1000, 1999, 2000].map((t) => dropPhase(drop, t)), ['before', 'open', 'open', 'after']);
assert.equal(dropPhase({ ...drop, enabled: false }, 1500), 'off');
assert.equal(dropPhase({ ...drop, startsAt: null }, 500), 'open', 'drop antiguo sin fecha de apertura');

// El cupón no vence: espera entre drops y vuelve a servir en el siguiente.
assert.deepEqual(couponPhase(drop, 900), { phase: 'waiting', changesAt: 1000 });
assert.deepEqual(couponPhase(drop, 1000), { phase: 'active', changesAt: 2000 });
assert.deepEqual(couponPhase(drop, 2000), { phase: 'waiting', changesAt: null });
assert.deepEqual(couponPhase({ enabled: true, startsAt: 5000, endsAt: 6000 }, 5500), { phase: 'active', changesAt: 6000 });
assert.equal(couponPhase({ ...drop, enabled: false }, 1500).phase, 'waiting');

const c = { percent: 15, note: '', createdAt: 500, state: 'available' };
const used = useForOrder(c, 'a', 1100);
assert.deepEqual(used, { ...c, state: 'used', order: { token: 'a', until: 1100 + ORDER_HOLD_MS } });
assert.equal(useForOrder(used, 'b', 1200), used, 'otra persona no lo toma');
assert.equal(canReopen(used, 'a', 1200), true);
assert.equal(canReopen(used, 'b', 1200), false);
assert.equal(canReopen(used, 'a', 1100 + ORDER_HOLD_MS), false);
const cancelled = { ...c, state: 'cancelled' };
assert.equal(useForOrder(cancelled, 'a', 1100), cancelled);
assert.equal(useForOrder(null, 'a', 1100), null);
assert.equal(deleteFinished(c), c, 'uno disponible no se elimina');
assert.equal(deleteFinished(used), null);
assert.equal(deleteFinished(cancelled), null);

// Los de una dinámica con fecha límite sí vencen, también a mitad de un drop.
const limited = { ...c, expiresAt: 1500 };
assert.deepEqual([1499, 1500].map((t) => isExpired(limited, t)), [false, true]);
assert.equal(isExpired(c, 9e15), false);
assert.equal(isExpired({ ...limited, state: 'used' }, 1600), false, 'el pedido ya hecho conserva su descuento');
assert.deepEqual(couponPhase(drop, 1200, 1500), { phase: 'active', changesAt: 1500 });
assert.deepEqual(couponPhase(drop, 1200, 5000), { phase: 'active', changesAt: 2000 });
assert.equal(useForOrder(limited, 'a', 1499).state, 'used');
assert.equal(useForOrder(limited, 'a', 1500), limited);
assert.equal(deleteFinished(limited, 1400), limited);
assert.equal(deleteFinished(limited, 1500), null);

assert.equal(discountOf(999.99, 15), 150);
assert.equal(discountOf(350, 10), 35);

// Los precios rebajados de las tarjetas suman lo mismo que el total de la bolsa.
assert.equal(discountedPrice(450, 20), 360);
assert.equal(discountedPrice(199, 15), 169.15);
const prices = [129, 199, 333, 450, 1287];
const sum = prices.reduce((n, p) => n + p, 0);
for (let percent = 1; percent <= 90; percent++)
  assert.equal(prices.reduce((n, p) => n + Math.round(discountedPrice(p, percent) * 100), 0), Math.round((sum - discountOf(sum, percent)) * 100));
const code = makeCode(() => 3);
assert.equal(normalizeCode(code), code);
assert.equal(normalizeCode(' yuli 555555 '), 'YULI-555555');
assert.equal(normalizeCode('555555'), 'YULI-555555');
for (const bad of ['', 'YULI-12', 'YULI-00OOII', '../holds', null, 5]) assert.equal(normalizeCode(bad), null);
console.log('✓ Reglas del drop y de cupones correctas');
