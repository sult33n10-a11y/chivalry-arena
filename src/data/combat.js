
export let ATTACK_DATA, HEAVY, BANDAGE, CHARGEABLE, family, sameKindStrike, CLASH_CHANCE, PARRY, WALK_SPEED, FIGHT_RADIUS;

export function setup1() {
        // ============================================================
        // 4. KNIGHT FACTORY & ARTICULATED ANIMATIONS
        // ============================================================
        ATTACK_DATA = {
            // أزمنة بالثواني: تجهيز / ضربة / استرجاع
            overhead: { wind: 0.54, act: 0.20, rec: 0.44, dmg: 32, stam: 18, range: 2.55, arc: 0.55, heavy: true },
            right:    { wind: 0.46, act: 0.24, rec: 0.38, dmg: 24, stam: 15, range: 2.50, arc: 1.25, side: 1 },
            left:     { wind: 0.46, act: 0.24, rec: 0.38, dmg: 24, stam: 15, range: 2.50, arc: 1.25, side: -1 },
            thrust:   { wind: 0.38, act: 0.18, rec: 0.44, dmg: 20, stam: 13, range: 2.95, arc: 0.38 }
        };
        HEAVY = { extra: 0.32, power: 1.45, drain: 1.9 };
        BANDAGE = { heal: 42, time: 1.8 };
        CHARGEABLE = ['overhead', 'left', 'right', 'thrust'];
        // عائلة الضربة: الضربتان الجانبيتان نوع واحد عند الهجوم المضاد
        family = t => t === 'left' || t === 'right' ? 'slash' : t;
        // تصادم السيوف: ضربة مقابل ضربة من نفس النوع تتقاطع فيها النصلان
        sameKindStrike = (ta, tb) => {
            if (!ta || !tb) return false;
            const sa = ATTACK_DATA[ta], sb = ATTACK_DATA[tb];
            if (sa && sb && sa.side && sb.side) return sa.side !== sb.side; // الجانبيتان تتقابلان فقط إذا كانتا متعاكستين
            return ta === tb; // فوق/فوق أو طعن/طعن
        };
        CLASH_CHANCE = 0.2;
        PARRY = { perfect: 0.28, hold: 0.95, recover: 0.2, riposte: 0.8 };
        WALK_SPEED = 3.7;
        FIGHT_RADIUS = 12.1;
}
