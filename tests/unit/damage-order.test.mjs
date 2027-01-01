import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS, rawDamage, strikeStats } from '../../src/data/weapons.js';

const hit = (weapon, strike) => rawDamage({ weapon, shield: 'none' }, strike);
const FAMILIES = ['right', 'thrust', 'overhead'];
const LIGHT = ['sword', 'falchion', 'mace'];
const HEAVY = ['axe', 'greatsword', 'halberd', 'maul'];
const ALL = Object.keys(WEAPONS);

test('the dagger is the lowest per hit in every strike family', () => {
    for (const strike of FAMILIES) {
        const dagger = hit('dagger', strike);
        for (const weapon of ALL.filter(id => id !== 'dagger'))
            assert.ok(hit(weapon, strike) - dagger >= 0.9, `${strike}: dagger ${dagger} vs ${weapon} ${hit(weapon, strike)}`);
    }
});

test('dagger best strike stays below the longsword equivalent, and longsword sits below the maul on side and overhead', () => {
    for (const strike of FAMILIES) {
        assert.ok(hit('dagger', strike) < hit('longsword', strike), strike);
        if (strike !== 'thrust') assert.ok(hit('longsword', strike) < hit('maul', strike), strike);
    }
    assert.ok(Math.max(...FAMILIES.map(s => hit('dagger', s))) < hit('longsword', 'overhead'));
    assert.ok(hit('maul', 'thrust') < hit('maul', 'right'), 'the maul thrust stays weak');
    assert.ok(hit('spear', 'thrust') > hit('spear', 'right'), 'the spear thrust stays strong');
});

test('average per-hit damage follows weight class', () => {
    const avg = id => FAMILIES.reduce((n, s) => n + hit(id, s), 0) / 3;
    const dagger = avg('dagger');
    for (const id of LIGHT) assert.ok(dagger < avg(id) && avg(id) < avg('longsword'), id);
    assert.ok(avg('spear') > dagger && avg('spear') < avg('longsword'));
    for (const id of HEAVY) assert.ok(avg(id) > avg('longsword'), id);
    assert.ok(avg('maul') > avg('greatsword') && avg('greatsword') > avg('halberd'));
});

test('the dagger stays the fastest weapon and pays less stamina', () => {
    const dagger = strikeStats({ weapon: 'dagger' }, 'right');
    for (const id of ALL.filter(w => w !== 'dagger')) {
        assert.ok(WEAPONS.dagger.windup < WEAPONS[id].windup, id);
        assert.ok(dagger.rec < strikeStats({ weapon: id }, 'right').rec, id);
    }
    assert.ok(dagger.stam < strikeStats({ weapon: 'longsword' }, 'right').stam);
    assert.ok(WEAPONS.dagger.range < WEAPONS.sword.range);
});
