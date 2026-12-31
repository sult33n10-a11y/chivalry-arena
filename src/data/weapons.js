// Specification 6.2-6.5. Pure data and formulas: no Three.js, no UI.
import { TUNE } from './tune.js';
export const BASE = {
    overhead: { wind: 0.54, act: 0.2, rec: 0.44, dmg: 32, stam: 18, range: 2.55, arc: 0.55, heavy: true },
    side: { wind: 0.46, act: 0.24, rec: 0.38, dmg: 24, stam: 15, range: 2.5, arc: 1.25 },
    thrust: { wind: 0.38, act: 0.18, rec: 0.44, dmg: 20, stam: 13, range: 2.95, arc: 0.38 }
};
// [hands, type, damage, range, windup, side, thrust, overhead, noShield class]
const W = (name, hands, type, damage, range, windup, side, thrust, overhead) => ({
    name,
    hands,
    type,
    damage,
    range,
    windup,
    factor: { side, thrust, overhead }
});
// damage was retuned from the specification's starting values by simulation (docs/BALANCE.md)
export const WEAPONS = {
    longsword: { ...W('السيف الطويل', 2, 'cut', 1, 1, 1, 1, 1, 1), trait: 'صده أقوى من صد الأسلحة الأخرى.', parryBonus: 0.08 },
    sword: W('السيف القصير', 1, 'cut', 1.0, 0.97, 0.85, 1.07, 0.88, 1.07),
    falchion: W('السيف العربي', 1, 'cut', 1.07, 0.9, 0.92, 1.25, 0.73, 1.1),
    axe: W('الفأس', 2, 'chop', 0.84, 0.99, 1.29, 1.25, 0.64, 1.2),
    spear: { ...W('الرمح', 2, 'cut', 0.83, 1.39, 1.25, 1.21, 1.1, 0.73), closePenalty: true, trait: 'الطعنة الناجحة تدفع الخصم للخلف.', thrustPush: 2.2 },
    mace: W('الصولجان', 1, 'blunt', 0.8, 0.89, 0.8, 1.26, 0.8, 1.01),
    dagger: { ...W('الخنجر', 1, 'cut', 1.41, 0.76, 0.7, 0.95, 1.1, 0.95), noCleave: true, trait: 'أسرع سلاح وأقصر مدى.' },
    maul: {
        ...W('مطرقة الحرب', 2, 'blunt', 0.87, 0.92, 1.51, 1.29, 0.56, 1.24),
        knockback: 1.4,
        trait: 'الضربة الثقيلة تمرّر 20% من الضرر عبر الصد العادي.',
        heavyThrough: true
    },
    greatsword: { ...W('السيف العظيم', 2, 'cut', 0.97, 1.11, 1.29, 1.07, 0.78, 1.19), sideArc: 1.45 },
    halberd: { ...W('المطرد', 2, 'chop', 0.79, 1.27, 1.39, 1.05, 0.94, 1.03), closePenalty: true }
};
export const TYPES = {
    cut: { bonus: 0, drain: 0 },
    chop: { bonus: 0.175, drain: 0.1 },
    blunt: { bonus: 0.35, drain: 0.25 }
};
export const CLOSE = { distance: 1.2, factor: 0.7 };

export const SHIELDS = {
    small: { name: 'درع صغير', block: 0.88, heavy: 0.72, cost: 0.85, hold: 1.1, perfect: 0.16, speed: 1, dodge: 24, regen: 14, windup: 1 },
    medium: { name: 'درع متوسط', block: 0.95, heavy: 0.84, cost: 0.7, hold: 1.5, perfect: 0.14, speed: 0.95, dodge: 28, regen: 13, windup: 1.03 },
    large: { name: 'درع كبير', block: 1, heavy: 0.95, cost: 0.55, hold: 2.2, perfect: 0.12, speed: 0.87, dodge: 36, regen: 11, windup: 1.08 }
};
const BARE = { name: 'بلا درع', hold: 0.95, perfect: 0.18, speed: 1.04, dodge: 22, regen: 15 };
function bare(id) {
    const [block, heavy, cost] = ['greatsword', 'halberd', 'axe', 'maul'].includes(id)
        ? [0.85, 0.68, 0.95]
        : id === 'longsword' || id === 'spear'
          ? [0.8, 0.6, 1]
          : id === 'dagger'
            ? [0.65, 0.4, 1.25]
            : [0.75, 0.52, 1.1];
    return { ...BARE, block, heavy, cost, windup: WEAPONS[id].hands === 1 ? 0.96 : 1 };
}
export const DEFAULT_LOADOUT = { weapon: 'longsword', shield: 'none' };
export function cleanLoadout(l) {
    const weapon = Object.hasOwn(WEAPONS, l?.weapon) ? l.weapon : 'longsword';
    const shield = WEAPONS[weapon].hands === 1 && Object.hasOwn(SHIELDS, l?.shield) ? l.shield : 'none';
    return { weapon, shield };
}
export function guardOf(loadout) {
    const { weapon, shield } = cleanLoadout(loadout);
    return shield === 'none' ? bare(weapon) : SHIELDS[shield];
}
export const family = strike => (strike === 'left' || strike === 'right' ? 'side' : strike);

// Cut and chop carry on to the next opponent; the dagger and a light blunt strike stop at the first.
export function stopsAtFirst(loadout, charged) {
    const w = WEAPONS[cleanLoadout(loadout).weapon];
    return !!w.noCleave || (w.type === 'blunt' && !charged);
}
// The numbers of one strike with a loadout.
export function strikeStats(loadout, strike) {
    const { weapon } = cleanLoadout(loadout),
        w = WEAPONS[weapon],
        f = family(strike),
        b = BASE[f],
        guard = guardOf(loadout),
        slow = Math.sqrt(w.windup);
    return {
        wind: b.wind * w.windup * guard.windup,
        act: b.act * slow,
        rec: b.rec * slow,
        dmg: b.dmg * w.damage * w.factor[f],
        stam: Math.round((b.stam * (w.damage + w.windup)) / 2),
        range: b.range * w.range,
        arc: f === 'side' && w.sideArc ? w.sideArc : b.arc,
        heavy: !!b.heavy,
        side: strike === 'right' ? 1 : strike === 'left' ? -1 : undefined
    };
}
// Damage before blocking (specification 6.5); `roll` is rand(0.93, 1.07).
export function rawDamage(loadout, strike, { power = 1, roll = 1, distance = Infinity } = {}) {
    const w = WEAPONS[cleanLoadout(loadout).weapon];
    const close = w.closePenalty && distance < CLOSE.distance ? CLOSE.factor : 1;
    return strikeStats(loadout, strike).dmg * power * (1 + TYPES[w.type].bonus) * roll * close;
}
export function throughBlock(raw, defender, charged, attacker) {
    const atk = attacker && WEAPONS[cleanLoadout(attacker).weapon];
    // a normal parry always lets the same share through; a heavy war hammer lets more
    const pass = charged && atk?.heavyThrough ? TUNE.maulHeavyPass : TUNE.parryPass;
    return Math.max(0, Math.round(raw * pass));
}
export function blockCost(attacker, defender, strike, charged) {
    const w = WEAPONS[cleanLoadout(attacker).weapon],
        f = family(strike);
    return BASE[f].dmg * 0.75 * w.damage * w.factor[f] * (charged ? 1.9 : 1) * (1 + TYPES[w.type].drain) * guardOf(defender).cost;
}
