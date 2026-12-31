import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS, strikeStats, rawDamage, throughBlock, cleanLoadout } from '../../src/data/weapons.js';

// the table of specification 6.2: damage, range and windup for side / overhead / thrust
const TABLE = {
    longsword: [[24, 32, 20], [2.5, 2.55, 2.95], [0.46, 0.54, 0.38]],
    sword: [[25.7, 34.2, 17.6], [2.42, 2.47, 2.86], [0.39, 0.46, 0.32]],
    falchion: [[32.1, 37.7, 15.6], [2.25, 2.29, 2.66], [0.42, 0.5, 0.35]],
    axe: [[25.2, 32.3, 10.8], [2.48, 2.52, 2.92], [0.59, 0.7, 0.49]],
    spear: [[24.1, 19.4, 18.3], [3.47, 3.54, 4.1], [0.58, 0.68, 0.47]],
    mace: [[24.2, 25.9, 12.8], [2.23, 2.27, 2.63], [0.37, 0.43, 0.3]],
    dagger: [[32.1, 42.9, 31], [1.9, 1.94, 2.24], [0.32, 0.38, 0.27]],
    maul: [[26.9, 34.5, 9.7], [2.3, 2.35, 2.71], [0.69, 0.82, 0.57]],
    greatsword: [[24.9, 36.9, 15.1], [2.78, 2.83, 3.27], [0.59, 0.7, 0.49]],
    halberd: [[19.9, 26, 14.9], [3.17, 3.24, 3.75], [0.64, 0.75, 0.53]]
};
test('weapon numbers match the specification table', () => {
    for (const [id, [dmg, range, wind]] of Object.entries(TABLE))
        ['right', 'overhead', 'thrust'].forEach((strike, i) => {
            const s = strikeStats({ weapon: id }, strike);
            const bare = WEAPONS[id].hands === 1 ? 0.96 : 1; // the table is before the no-shield speed bonus
            assert.ok(Math.abs(s.dmg - dmg[i]) <= 0.11, `${id} ${strike} damage ${s.dmg}`);
            assert.ok(Math.abs(s.range - range[i]) <= 0.011, `${id} ${strike} range ${s.range}`);
            assert.ok(Math.abs(s.wind / bare - wind[i]) <= 0.011, `${id} ${strike} windup ${s.wind}`);
        });
});
test('the check example of 6.5: a charged longsword overhead through each guard', () => {
    const raw = rawDamage({ weapon: 'longsword' }, 'overhead', { power: 1.45 });
    assert.ok(Math.abs(raw - 46.4) < 1e-9);
    const through = (weapon, shield) => throughBlock(raw, { weapon, shield }, true);
    // a normal parry now lets exactly 10% through, on every guard
    assert.deepEqual([through('longsword'), through('sword', 'small'), through('sword', 'medium'), through('sword', 'large')], [5, 5, 5, 5]);
});
test('a two-handed weapon cannot carry a shield', () => {
    assert.deepEqual(cleanLoadout({ weapon: 'axe', shield: 'large' }), { weapon: 'axe', shield: 'none' });
    assert.deepEqual(cleanLoadout({ weapon: 'x', shield: 'y' }), { weapon: 'longsword', shield: 'none' });
});
