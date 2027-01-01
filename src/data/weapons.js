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
// Per-hit damage follows weight: dagger lowest, one-handers low-mid, longsword mid, heavy two-handers highest.
// Factors keep strike flavour (spear thrust, maul weak thrust). Fairness is tuned with speed, stamina and recovery (docs/BALANCE.md).
export const WEAPONS = {
    longsword: {
        ...W('السيف الطويل', 2, 'cut', 1, 1, 1, 1, 1, 1),
        speed: 1.035,
        turn: 1.01,
        dodge: 22,
        dash: 0.3,
        regen: 15,
        knockback: 1,
        desert: 0.97,
        trait: 'صده أقوى من صد الأسلحة الأخرى.',
        parryBonus: 0.08
    },
    sword: {
        ...W('السيف القصير', 1, 'cut', 0.92, 0.97, 0.87, 1.02, 1.011, 0.931),
        stamMul: 0.96,
        speed: 1.043,
        turn: 1.03,
        dodge: 21,
        dash: 0.31,
        regen: 16,
        knockback: 0.86,
        desert: 0.99
    },
    falchion: {
        ...W('السيف العربي', 1, 'cut', 0.96, 0.94, 0.9, 0.998, 0.938, 0.944),
        stamMul: 0.88,
        recMul: 0.94,
        speed: 1.042,
        turn: 1.025,
        dodge: 21,
        dash: 0.3,
        regen: 16,
        knockback: 0.94,
        desert: 0.99
    },
    axe: {
        ...W('الفأس', 2, 'chop', 1.08, 0.99, 1.36, 1.051, 0.709, 0.985),
        stamMul: 1.12,
        recMul: 1.06,
        speed: 1.02,
        turn: 0.99,
        dodge: 24,
        dash: 0.29,
        regen: 14,
        knockback: 1.22,
        desert: 0.95
    },
    spear: {
        ...W('الرمح', 2, 'cut', 0.88, 1.39, 1.25, 1.042, 1.307, 0.781),
        closePenalty: true,
        speed: 1.03,
        turn: 1,
        dodge: 23,
        dash: 0.29,
        regen: 15,
        knockback: 0.95,
        desert: 0.97,
        trait: 'الطعنة الناجحة تدفع الخصم للخلف.',
        thrustPush: 2.2
    },
    mace: {
        ...W('الصولجان', 1, 'blunt', 0.74, 0.89, 0.8, 0.959, 0.901, 0.876),
        stamMul: 0.9,
        speed: 1.04,
        turn: 1.02,
        dodge: 22,
        dash: 0.3,
        regen: 16,
        knockback: 1.1,
        desert: 0.98
    },
    dagger: {
        ...W('الخنجر', 1, 'cut', 0.82, 0.84, 0.6, 1.067, 1.037, 0.801),
        noCleave: true,
        recMul: 0.74,
        stamMul: 0.64,
        dodge: 18,
        dash: 0.32,
        regen: 18,
        speed: 1.07,
        turn: 1.06,
        knockback: 0.7,
        desert: 1,
        perfectBonus: 0.03,
        trait: 'أسرع سلاح وأقصر مدى. ضربته أخف، ويعوّض بسرعة الاسترجاع وطاقة أقل.'
    },
    maul: {
        ...W('مطرقة الحرب', 2, 'blunt', 1.15, 0.92, 1.56, 0.966, 0.58, 0.966),
        knockback: 1.45,
        stamMul: 1.18,
        recMul: 1.1,
        speed: 1,
        turn: 0.97,
        dodge: 26,
        dash: 0.27,
        regen: 13,
        desert: 0.93,
        trait: 'الضربة الثقيلة تمرّر 20% من الضرر عبر الصد العادي.',
        heavyThrough: true
    },
    greatsword: {
        ...W('السيف العظيم', 2, 'cut', 1.12, 1.11, 1.4, 1.042, 0.804, 1.088),
        sideArc: 1.45,
        stamMul: 1.22,
        recMul: 1.14,
        speed: 1.01,
        turn: 0.98,
        dodge: 25,
        dash: 0.28,
        regen: 13,
        knockback: 1.28,
        desert: 0.94
    },
    halberd: {
        ...W('المطرد', 2, 'chop', 0.96, 1.27, 1.54, 0.997, 1.064, 0.942),
        closePenalty: true,
        stamMul: 1.16,
        recMul: 1.1,
        speed: 1.015,
        turn: 0.985,
        dodge: 25,
        dash: 0.28,
        regen: 14,
        knockback: 1.18,
        desert: 0.95
    }
};
export const TYPES = {
    cut: { bonus: 0, drain: 0 },
    chop: { bonus: 0.175, drain: 0.1 },
    blunt: { bonus: 0.35, drain: 0.25 }
};
export const CLOSE = { distance: 1.2, factor: 0.7 };

export const SHIELDS = {
    small: {
        name: 'درع صغير',
        block: 0.9,
        heavy: 0.76,
        cost: 0.88,
        hold: 1.15,
        perfect: 0.16,
        speed: 1,
        turn: 0.98,
        dodge: 1.12,
        dash: 0.97,
        regen: 0.94,
        windup: 1
    },
    medium: {
        name: 'درع متوسط',
        block: 0.95,
        heavy: 0.86,
        cost: 0.72,
        hold: 1.55,
        perfect: 0.14,
        speed: 0.95,
        turn: 0.95,
        dodge: 1.28,
        dash: 0.93,
        regen: 0.88,
        windup: 1.04
    },
    large: {
        name: 'درع كبير',
        block: 1,
        heavy: 0.95,
        cost: 0.58,
        hold: 2.2,
        perfect: 0.12,
        speed: 0.87,
        turn: 0.9,
        dodge: 1.55,
        dash: 0.88,
        regen: 0.78,
        windup: 1.08
    }
};
const BARE = { name: 'بلا درع', hold: 0.95, perfect: 0.18 };
function bare(id) {
    const w = WEAPONS[id];
    const [block, heavy, cost] = ['greatsword', 'halberd', 'axe', 'maul'].includes(id)
        ? [0.88, 0.78, 0.95]
        : id === 'longsword' || id === 'spear'
          ? [0.84, 0.72, 1]
          : id === 'dagger'
            ? [0.7, 0.48, 1.18]
            : [0.76, 0.58, 1.1];
    return { ...BARE, block, heavy, cost, speed: w.speed, turn: w.turn, dodge: w.dodge, dash: w.dash, regen: w.regen, windup: w.hands === 1 ? 0.96 : 1 };
}
function shielded(id, shield) {
    const w = WEAPONS[id],
        s = SHIELDS[shield];
    return {
        ...s,
        speed: (w.speed * s.speed) / 1.04,
        turn: w.turn * s.turn,
        dodge: Math.round(w.dodge * s.dodge),
        dash: w.dash * s.dash,
        regen: w.regen * s.regen
    };
}
export const DEFAULT_LOADOUT = { weapon: 'longsword', shield: 'none' };
export function cleanLoadout(l) {
    const weapon = Object.hasOwn(WEAPONS, l?.weapon) ? l.weapon : 'longsword';
    const shield = WEAPONS[weapon].hands === 1 && Object.hasOwn(SHIELDS, l?.shield) ? l.shield : 'none';
    return { weapon, shield };
}
export function guardOf(loadout) {
    const { weapon, shield } = cleanLoadout(loadout);
    return shield === 'none' ? bare(weapon) : shielded(weapon, shield);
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
        rec: b.rec * slow * (w.recMul ?? 1),
        dmg: b.dmg * w.damage * w.factor[f],
        stam: Math.round((b.stam * (w.damage + w.windup) * (w.stamMul ?? 1)) / 2),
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
    const guard = guardOf(defender);
    // a normal parry lets about 10% through; weaker cover leaks more, and a heavy war hammer lets more
    const base = charged && atk?.heavyThrough ? TUNE.maulHeavyPass : TUNE.parryPass;
    const cover = charged ? guard.heavy : guard.block;
    return Math.max(0, Math.round(raw * (base + (1 - cover) * TUNE.guardLeak)));
}
export function blockCost(attacker, defender, strike, charged) {
    const w = WEAPONS[cleanLoadout(attacker).weapon],
        f = family(strike);
    return BASE[f].dmg * 0.75 * w.damage * w.factor[f] * (charged ? 1.9 : 1) * (1 + TYPES[w.type].drain) * guardOf(defender).cost;
}
