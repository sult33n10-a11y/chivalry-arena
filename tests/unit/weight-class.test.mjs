import test from 'node:test';
import assert from 'node:assert/strict';
import { SHIELDS, WEAPONS, guardOf, strikeStats, throughBlock } from '../../src/data/weapons.js';
import { lightKnight } from '../../src/data/tune.js';

const bare = id => guardOf({ weapon: id, shield: 'none' });
const ORDER = ['dagger', 'sword', 'falchion', 'mace', 'longsword', 'spear', 'axe', 'halberd', 'greatsword', 'maul'];

test('bare walk, turn, dodge cost and recovery follow weapon weight', () => {
    assert.ok(WEAPONS.dagger.speed > WEAPONS.sword.speed);
    assert.ok(WEAPONS.sword.speed > WEAPONS.longsword.speed);
    assert.ok(WEAPONS.longsword.speed > WEAPONS.maul.speed);
    assert.ok(bare('dagger').speed > bare('longsword').speed && bare('longsword').speed > bare('maul').speed);
    assert.ok(WEAPONS.maul.speed >= 0.96, 'heavy walk stays close enough to fight');
    assert.ok(bare('dagger').turn > bare('maul').turn);
    assert.ok(bare('dagger').dodge < bare('sword').dodge && bare('sword').dodge < bare('maul').dodge);
    assert.ok(bare('dagger').dash > bare('maul').dash);
    assert.ok(bare('dagger').regen > bare('maul').regen);
    assert.ok(WEAPONS.dagger.desert > WEAPONS.maul.desert);
    for (let i = 1; i < ORDER.length; i++) assert.ok(WEAPONS[ORDER[i - 1]].speed >= WEAPONS[ORDER[i]].speed, ORDER[i]);
});

test('knockback follows weapon weight, and the spear thrust still pushes', () => {
    assert.ok(WEAPONS.dagger.knockback < WEAPONS.longsword.knockback);
    assert.ok(WEAPONS.longsword.knockback < WEAPONS.axe.knockback);
    assert.ok(WEAPONS.axe.knockback < WEAPONS.maul.knockback);
    assert.ok(WEAPONS.spear.thrustPush > 0);
});

test('attack stamina and recovery stay cheaper on the dagger than on the maul', () => {
    const dagger = strikeStats({ weapon: 'dagger' }, 'right');
    const maul = strikeStats({ weapon: 'maul' }, 'right');
    assert.ok(dagger.stam < maul.stam);
    assert.ok(dagger.rec < maul.rec);
    assert.ok(dagger.wind < maul.wind);
});

test('shields trade protection for speed, and no shield is not strictly better', () => {
    const none = guardOf({ weapon: 'sword', shield: 'none' });
    const small = guardOf({ weapon: 'sword', shield: 'small' });
    const medium = guardOf({ weapon: 'sword', shield: 'medium' });
    const large = guardOf({ weapon: 'sword', shield: 'large' });
    assert.ok(none.speed > small.speed && small.speed > medium.speed && medium.speed > large.speed);
    assert.ok(none.dodge < small.dodge && small.dodge < medium.dodge && medium.dodge < large.dodge);
    assert.ok(none.regen > small.regen && small.regen > medium.regen && medium.regen > large.regen);
    assert.ok(none.perfect > small.perfect && small.perfect > medium.perfect && medium.perfect > large.perfect);
    assert.ok(none.hold < small.hold && small.hold < medium.hold && medium.hold < large.hold);
    assert.ok(none.block < small.block && small.block < medium.block && medium.block < large.block);
    assert.ok(none.cost > small.cost && small.cost > medium.cost && medium.cost > large.cost);
    assert.ok(none.windup < small.windup && small.windup < medium.windup && medium.windup < large.windup);
    // each step wins on protection and loses on movement, so no guard dominates the next
    assert.ok(none.speed > large.speed && large.block > none.block);
});

test('a shield combines with the weapon: the same shield is slower on a heavier one-hander', () => {
    const dagger = guardOf({ weapon: 'dagger', shield: 'small' });
    const mace = guardOf({ weapon: 'mace', shield: 'small' });
    assert.ok(dagger.speed > mace.speed);
    assert.ok(dagger.dodge < mace.dodge);
    assert.equal(dagger.block, SHIELDS.small.block);
    assert.equal(mace.block, SHIELDS.small.block);
});

test('heavy weapons are not light knights, even with a small shield', () => {
    assert.equal(lightKnight({ weapon: 'dagger', shield: 'none' }), true);
    assert.equal(lightKnight({ weapon: 'axe', shield: 'small' }), false);
    assert.equal(lightKnight({ weapon: 'sword', shield: 'large' }), false);
});

test('a light hit leaks less through a large shield than through no shield', () => {
    const raw = 100;
    assert.ok(throughBlock(raw, { weapon: 'sword', shield: 'large' }, false) < throughBlock(raw, { weapon: 'sword', shield: 'none' }, false));
    assert.ok(throughBlock(raw, { weapon: 'sword', shield: 'large' }, true) < throughBlock(raw, { weapon: 'sword', shield: 'none' }, true));
});
