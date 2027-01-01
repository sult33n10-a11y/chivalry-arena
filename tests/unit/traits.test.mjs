import test from 'node:test';
import assert from 'node:assert/strict';
import { SHIELDS, WEAPONS, throughBlock, rawDamage } from '../../src/data/weapons.js';
import { LOW_HP, lowHp } from '../../src/data/low-hp.js';
import { emptyProfile, migrateProfile } from '../../src/data/progression.js';
import { owns } from '../../src/data/cosmetics.js';
import { unlockedShields, unlockedWeapons } from '../../src/data/ranks.js';

test('weapon traits that were missing are now on the weapon data', () => {
    assert.match(WEAPONS.spear.trait, /تدفع/);
    assert.match(WEAPONS.maul.trait, /الثقيلة/);
    assert.match(WEAPONS.dagger.trait, /أسرع/);
    assert.match(WEAPONS.dagger.trait, /أخف/);
    assert.match(WEAPONS.longsword.trait, /صده/);
    assert.ok(WEAPONS.dagger.range < WEAPONS.mace.range);
    assert.ok(WEAPONS.dagger.range < WEAPONS.longsword.range);
    assert.ok(WEAPONS.dagger.windup < WEAPONS.spear.windup);
});

test('a normal parry passes about 10% and a heavy war hammer passes more', () => {
    const raw = 40;
    const small = throughBlock(raw, { weapon: 'sword', shield: 'small' }, false);
    const maul = throughBlock(raw, { weapon: 'sword', shield: 'small' }, true, { weapon: 'maul' });
    const large = throughBlock(raw, { weapon: 'sword', shield: 'large' }, false);
    const bare = throughBlock(raw, { weapon: 'sword', shield: 'none' }, false);
    assert.ok(small >= 4 && small <= 5, `small ${small}`);
    assert.ok(maul > small, `maul ${maul} vs small ${small}`);
    assert.ok(large <= small && small <= bare, `large ${large} small ${small} bare ${bare}`);
    assert.ok(throughBlock(100, { weapon: 'sword', shield: 'large' }, false) < throughBlock(100, { weapon: 'sword', shield: 'none' }, false));
});

test('perfect parry windows are narrower than the old values', () => {
    assert.deepEqual([0.18, SHIELDS.small.perfect, SHIELDS.medium.perfect, SHIELDS.large.perfect], [0.18, 0.16, 0.14, 0.12]);
});

test('the stronger strike is one hit under 10 health and only adds damage', () => {
    assert.equal(lowHp(9), true);
    assert.equal(lowHp(10), false);
    assert.equal(LOW_HP.damage, 1.2);
    assert.equal(LOW_HP.stagger, undefined);
});

test('every weapon and shield is open, and old map skins are kept', () => {
    assert.equal(unlockedWeapons().length, 10);
    assert.deepEqual(unlockedShields(), ['none', 'small', 'medium', 'large']);
    const p = emptyProfile();
    p.mapWins.desert = 10;
    migrateProfile(p);
    assert.equal(owns(p, 'skin', 'desert'), true);
    assert.equal(owns(emptyProfile(), 'skin', 'desert'), false);
});
