import test from 'node:test';
import assert from 'node:assert/strict';
import { DROP_DETECT_MS, DROP_HOLD_MS, botId, dropState, isBotId } from '../../src/net/drop.js';
import { rejectSpeed } from '../../src/combat/validate.js';

test('a live disconnect is held, then replaced', () => {
    assert.equal(dropState(0, DROP_DETECT_MS, true), 'here');
    assert.equal(dropState(0, DROP_DETECT_MS + 1, true), 'hold');
    assert.equal(dropState(0, DROP_HOLD_MS + 1, true), 'replace');
    assert.equal(dropState(0, 4000, false), 'gone');
    assert.equal(isBotId(botId(2)), true);
    assert.equal(isBotId('cvaabc'), false);
});

test('a jump faster than a dodge with margin is refused', () => {
    assert.equal(rejectSpeed({ dist: 0.2, dt: 0.05 }), null);
    assert.equal(rejectSpeed({ dist: 8, dt: 0.05 }), 'speed');
});
