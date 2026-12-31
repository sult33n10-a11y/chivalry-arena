import test from 'node:test';
import assert from 'node:assert/strict';
import { rejectAttempt } from '../../src/combat/validate.js';

test('a strike from too far or too soon is refused', () => {
    assert.equal(rejectAttempt({ distance: 3, range: 2.5, now: 1000 }), null);
    assert.equal(rejectAttempt({ distance: 3.2, range: 2.5, now: 1000 }), 'range');
    assert.equal(rejectAttempt({ distance: 2, range: 2.5, now: 1100, last: 1000 }), 'rate');
    assert.equal(rejectAttempt({ distance: 2, range: 2.5, now: 1400, last: 1000 }), null);
});
