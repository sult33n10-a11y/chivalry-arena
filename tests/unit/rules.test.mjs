import test from 'node:test';
import assert from 'node:assert/strict';
import { setup1 } from '../../src/data/combat.js';
import { canMorph, morphTiming, registerHit, MORPH } from '../../src/combat/rules.js';

setup1();
const knight = o => ({ st: 'windup', morphed: false, armor: false, counter: 0, t: 0.1, dur: 0.46, attack: 'right', stam: 50, ...o });

test('all six switches are allowed early in the windup', () => {
    for (const [from, to] of [
        ['right', 'overhead'],
        ['right', 'thrust'],
        ['overhead', 'left'],
        ['overhead', 'thrust'],
        ['thrust', 'right'],
        ['thrust', 'overhead']
    ])
        assert.ok(canMorph(knight({ attack: from }), to), `${from} to ${to}`);
});

test('limits of switching', () => {
    assert.ok(!canMorph(knight(), 'left'), 'right and left are the same family');
    assert.ok(canMorph(knight({ t: MORPH.window * 0.46 }), 'thrust'));
    assert.ok(!canMorph(knight({ t: 0.29 }), 'thrust'), 'after 60%');
    for (const o of [{ morphed: true }, { armor: true }, { counter: 0.2 }, { stam: 7 }, { st: 'active' }])
        assert.ok(!canMorph(knight(o), 'thrust'), JSON.stringify(o));
});

test('at least 0.30 s is left after a switch and the new windup is never shorter', () => {
    for (const wind of [0.38, 0.46, 0.54])
        for (const t of [0, 0.1, 0.2, 0.3]) {
            const n = morphTiming(t, 0.54, wind, 1);
            assert.ok(n.dur - n.t >= MORPH.minLeft - 1e-9 && n.t >= 0, JSON.stringify({ wind, t, n }));
        }
    assert.equal(morphTiming(0.1, 0.46, 0.38, 0.6).dur, MORPH.minLeft);
});

test('the second hit within 1.5 s protects from the next interruption', () => {
    const v = { poise: 0, sinceHit: 99 };
    assert.ok(registerHit(v, 0.32));
    assert.equal(v.poise, 0);
    v.sinceHit = 1.2;
    assert.ok(registerHit(v, 0.32));
    assert.ok(Math.abs(v.poise - 0.82) < 1e-9);
    assert.ok(!registerHit(v, 0.32), 'not interrupted while protected');
});
