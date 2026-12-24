// Prueba las reglas del drop y de los cupones. Uso: npm run test:coupons
import assert from 'node:assert/strict';
import { canReopen, couponPhase, couponStatus, deleteFinished, discountOf, makeCode, normalizeCode, useForOrder } from '../src/lib/utils/coupons.ts';
import { closedAfterSave, dropPhase } from '../src/lib/utils/drop.ts';
import { ORDER_HOLD_MS } from '../src/lib/utils/holds.ts';

const drop = { enabled: true, startsAt: 1000, endsAt: 2000, closedEndsAt: null };
assert.deepEqual([999, 1000, 1999, 2000].map((t) => dropPhase(drop, t)), ['before', 'open', 'open', 'after']);
assert.equal(dropPhase({ ...drop, enabled: false }, 1500), 'off');
assert.equal(dropPhase({ ...drop, startsAt: null }, 500), 'open', 'drop antiguo sin fecha de apertura');

const phase = (created, d, now) => couponPhase(created, d, now).phase;
assert.deepEqual(couponPhase(500, drop, 900), { phase: 'waiting', changesAt: 1000 });
assert.deepEqual(couponPhase(500, drop, 1000), { phase: 'active', changesAt: 2000 });
assert.deepEqual(couponPhase(1500, drop, 1600), { phase: 'active', changesAt: 2000 }, 'creado durante el drop: sirve en ese mismo');
assert.equal(phase(1500, drop, 2000), 'expired', 'vence al cerrar su drop');
assert.deepEqual(couponPhase(2500, drop, 2600), { phase: 'waiting', changesAt: null }, 'creado entre drops: espera al próximo');
assert.equal(phase(500, { ...drop, enabled: false }, 1500), 'waiting', 'drop apagado no activa ni vence');

// Se guarda el siguiente drop después de cerrar el primero.
const closedEndsAt = closedAfterSave(drop, { enabled: true, startsAt: 5000 }, 3000);
const second = { enabled: true, startsAt: 5000, endsAt: 6000, closedEndsAt };
assert.equal(closedEndsAt, 2000);
assert.equal(phase(1500, second, 5500), 'expired', 'no revive en el siguiente drop');
assert.equal(phase(2500, second, 5500), 'active');
assert.equal(closedAfterSave(drop, { enabled: true, startsAt: 1000 }, 3000), null, 'alargar el mismo drop no lo cierra');
assert.equal(closedAfterSave(drop, { enabled: false, startsAt: 1000 }, 3000), 2000, 'apagarlo ya terminado sí');
assert.equal(closedAfterSave(drop, { enabled: true, startsAt: 1200 }, 900), null, 'mover la fecha antes de abrir no vence nada');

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
assert.equal(couponStatus(used, drop, 5000), 'used');
assert.equal(couponStatus(c, drop, 2000), 'expired');

assert.equal(discountOf(999.99, 15), 150);
assert.equal(discountOf(350, 10), 35);
const code = makeCode(() => 3);
assert.equal(normalizeCode(code), code);
assert.equal(normalizeCode(' yuli 555555 '), 'YULI-555555');
assert.equal(normalizeCode('555555'), 'YULI-555555');
for (const bad of ['', 'YULI-12', 'YULI-00OOII', '../holds', null, 5]) assert.equal(normalizeCode(bad), null);
console.log('✓ Reglas del drop y de cupones correctas');
