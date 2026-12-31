import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanLookPacket } from '../../src/data/cosmetics.js';

test('an online look keeps a known map skin and drops a forged one', () => {
    const ok = cleanLookPacket(['spear', 'none', 'desert', 'ivory', 'brown', 'bronze', 11]);
    assert.equal(ok.skin, 'desert');
    assert.equal(ok.rank, 11);
    const bad = cleanLookPacket(['spear', 'none', 'not-a-skin', 'nope', 'brown', 'goldm', 3]);
    assert.equal(bad.skin, 'guard');
    assert.equal(bad.cloth, null);
    assert.equal(bad.metal, null);
    assert.equal(cleanLookPacket(['longsword', 'small', 'general', null, null, 'steel', 4]).skin, 'guard');
    assert.equal(cleanLookPacket(['longsword', 'small', 'desert', null, null, 'steel']).rank, 1);
    assert.equal(cleanLookPacket('nope'), null);
});
