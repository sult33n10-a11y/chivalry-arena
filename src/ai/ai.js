import { BOT_OPENING } from '../combat/rules.js';
import { family } from '../data/combat.js';
import { WEAPONS } from '../data/weapons.js';
import { fighters } from '../combat/knight.js';
import { angDiff, clamp, rand } from '../core/math.js';
import { G } from '../core/shared.js';
import { net } from '../net/common.js';
import { current, obstaclePillars, voxelBlocks } from '../scene/arena.js';
import { MAPS } from '../data/maps.js';

export let DIFF;

export function pickTarget(k) {
    let best = null,
        bs = 1e9;
    for (const e of fighters) {
        if (e.team === k.team || !e.alive) continue;
        const shared = fighters.some(m => m !== k && m.team === k.team && m.alive && m.target === e);
        const s = k.pos.distanceTo(e.pos) + (shared ? 2.5 : 0) - (k.target === e ? 1.5 : 0);
        if (s < bs) {
            bs = s;
            best = e;
        }
    }
    return best;
}
export function think(k, dt) {
    const ai = k.ai,
        D = k.team !== 'blue' || G.demo || net.live ? DIFF[G.difficulty] : DIFF.normal;
    if (!k.target || !k.target.alive || Math.random() < dt * 0.6) k.target = pickTarget(k);
    const T = k.target;
    k.moveX = k.moveZ = 0;
    const reach = k.stats('right').range / 2.5; // a bot keeps the distance its weapon needs
    if (!T) return;
    const dx = T.pos.x - k.pos.x,
        dz = T.pos.z - k.pos.z,
        dist = Math.hypot(dx, dz) || 1;
    ai.next -= dt;
    ai.sideT -= dt;

    // قراءة ضربة الخصم وجدولة الصد
    for (const e of fighters) {
        const key = e.swing * 2 + (e.morphed ? 1 : 0); // الضربة المبدّلة تُقرأ من جديد
        if (e.team === k.team || e.st !== 'windup' || ai.seen === key) continue;
        const ex = k.pos.x - e.pos.x,
            ez = k.pos.z - e.pos.z;
        if (Math.hypot(ex, ez) > 3.5 || Math.abs(angDiff(Math.atan2(ex, ez), e.yaw)) > 0.7) continue;
        const switched = ai.seen === e.swing * 2 && e.morphed;
        ai.seen = key;
        if (switched) {
            if (Math.random() >= D.reread) continue; // لم ينتبه للتبديل: يبقى توقيته القديم
            ai.parryAt = ai.dashAt = ai.crouchAt = -1;
        }
        const eta = e.dur - e.t + 0.08,
            roll = Math.random(),
            // A short windup is harder to read, so a fast light weapon lands more of its weaker hits.
            read = clamp(0.62 + 0.38 * WEAPONS[e.loadout.weapon].windup, 0.72, 1.12),
            parry = D.parry * read,
            share = D.crouchShare ?? 0.35;
        if (roll < parry) ai.parryAt = Math.max(0.12, eta - (Math.random() < D.perfect ? rand(0.05, 0.14) : rand(0.28, 0.42)));
        else if (roll < parry + D.dodge * (1 - share)) ai.dashAt = Math.max(0.12, eta - 0.1);
        else if (roll < parry + D.dodge) ai.crouchAt = Math.max(0.08, eta - 0.12);
    }
    if (ai.parryAt >= 0 && (ai.parryAt -= dt) < 0) {
        ai.parryAt = -1;
        if (k.st === 'idle' || k.st === 'recover') {
            k.parry();
            ai.release = rand(0.45, 0.75);
        }
    }
    if (ai.dashAt >= 0 && (ai.dashAt -= dt) < 0) {
        ai.dashAt = -1;
        k.dash(-dx / dist + (dz / dist) * ai.side, -dz / dist - (dx / dist) * ai.side);
    }
    if (ai.crouchAt >= 0 && (ai.crouchAt -= dt) < 0) {
        ai.crouchAt = -1;
        k.crouch();
    }
    // One roll per crouch. Rolling again every step made a side cut almost sure to become an overhead.
    if (T.st !== 'crouch') ai.crouchPunish = -1;
    else if (ai.crouchPunish < 0) ai.crouchPunish = Math.random() < (D.punish ?? 0.8) ? 1 : 0;
    if (ai.crouchPunish === 1 && k.st === 'windup' && (k.attack === 'left' || k.attack === 'right')) k.strike('overhead');
    if (k.st === 'parry' && (ai.release -= dt) < 0) k.endParry();
    if (k.st === 'windup' && ai.morphAt > 0 && k.t > ai.morphAt) {
        ai.morphAt = -1;
        const others = ['overhead', 'right', 'thrust'].filter(t => family(t) !== family(k.attack));
        k.strike(others[Math.random() < 0.5 ? 0 : 1]);
    }
    if (k.st === 'windup' && ai.feintAt > 0 && k.t > ai.feintAt) {
        ai.feintAt = -1;
        k.parry();
        ai.next = 0.12;
    }

    if (k.riposte > 0 && dist < 2.7 && ai.next > 0.05) ai.next = 0.05;
    const crowd = D.solo && !T.bot && fighters.some(m => m !== k && m.team === k.team && m.target === T && (m.st === 'windup' || m.st === 'active'));
    const opening = !G.demo && G.timer > 120 - BOT_OPENING;
    const wants = ai.next <= 0.35 && k.stam > 26 && !crowd;
    if (k.st === 'idle' && ai.next <= 0 && !crowd && !opening && ai.parryAt < 0) {
        if (dist < 2.45 * reach && k.stam > 26) {
            const punish = ai.crouchPunish === 1;
            const r = Math.random();
            k.strike(T.st === 'stun' || punish ? 'overhead' : r < 0.27 ? 'right' : r < 0.54 ? 'left' : r < 0.77 ? 'overhead' : 'thrust');
            k.holding = Math.random() < D.heavy ? k.attack : null;
            ai.feintAt = Math.random() < D.feint ? k.dur * 0.55 : -1;
            ai.morphAt = Math.random() < D.morph ? k.dur * rand(0.2, 0.55) : -1;
            // Faster weapons swing again sooner, so a light blade can trade hit count for lower damage.
            ai.next = D.gap * rand(0.55, 1.5) * WEAPONS[k.loadout.weapon].windup;
            if (Math.random() < 0.28 && k.stam > 45) ai.next = 0;
        }
    }
    if (k.st === 'idle') {
        const near = fighters.some(f => f.team !== k.team && f.alive && f.pos.distanceTo(k.pos) < 3);
        if (k.hp < 38 && !near && G.difficulty !== 'easy' && Math.random() < dt * 1.5) k.bandage();
    }
    // التحرك: اقتراب عند نية الهجوم ودوران حول الخصم فيما عداه
    const want = wants ? 1.75 * reach : crowd ? 3.6 : 2.55 * reach;
    const radial = clamp((dist - want) * 1.4, crowd ? -0.8 : -0.4, 1);
    if (ai.sideT < 0) {
        ai.sideT = rand(1, 2.6);
        ai.side = Math.random() < 0.5 ? -1 : 1;
    }
    const strafe = dist < 5 ? ai.side * (wants ? 0.2 : 0.62) : 0;
    let mx = (dx / dist) * radial + (dz / dist) * strafe,
        mz = (dz / dist) * radial - (dx / dist) * strafe;
    // 23. الالتفاف حول الأعمدة والمتاريس
    const avoid = (x, z, r) => {
        const ox = x - k.pos.x,
            oz = z - k.pos.z,
            od = Math.hypot(ox, oz) || 1;
        if (od < r && (ox * mx + oz * mz) / od > 0.1) {
            const s = ox * mz - oz * mx > 0 ? 1 : -1;
            const q = (1 - od / r) * 2.2;
            mx += (-oz / od) * s * q;
            mz += (ox / od) * s * q;
        }
    };
    obstaclePillars.forEach(p => avoid(p.x, p.z, 2.4));
    voxelBlocks.forEach(b => avoid(b.position.x, b.position.z, 1.5));
    // stay off the lava
    const out = Math.hypot(k.pos.x, k.pos.z);
    if (G.effects !== false && MAPS[current].special?.type === 'lava' && out > MAPS[current].special.inner - 1) {
        mx -= (k.pos.x / out) * 1.5;
        mz -= (k.pos.z / out) * 1.5;
    }
    const l = Math.hypot(mx, mz);
    if (l > 1) {
        mx /= l;
        mz /= l;
    }
    k.moveX = mx;
    k.moveZ = mz;
    // عالق خلف حاجز؟ حطّمه
    ai.stuck = dist > 3 && k.st === 'idle' && Math.hypot(k.pos.x - ai.lastX, k.pos.z - ai.lastZ) < dt * 0.8 ? ai.stuck + dt : 0;
    ai.lastX = k.pos.x;
    ai.lastZ = k.pos.z;
    if (ai.stuck > 0.5) {
        ai.stuck = 0;
        k.strike('overhead');
    }
}

export function setup1() {
    // ============================================================
    // 6. الذكاء الاصطناعي
    // ============================================================
    DIFF = {
        // tuned with tests/balance (docs/BALANCE.md)
        easy: {
            parry: 0.66,
            perfect: 0.27,
            dodge: 0.11,
            gap: 3.15,
            dmg: 0.43,
            feint: 0,
            morph: 0,
            reread: 0,
            heavy: 0.08,
            solo: true,
            crouchShare: 0.28,
            punish: 0.5
        },
        normal: {
            parry: 0.57,
            perfect: 0.3,
            dodge: 0.12,
            gap: 2.5,
            dmg: 0.72,
            feint: 0.06,
            morph: 0.08,
            reread: 0.5,
            heavy: 0.18,
            solo: true,
            crouchShare: 0.35,
            punish: 0.8
        },
        hard: {
            parry: 0.55,
            perfect: 0.34,
            dodge: 0.16,
            gap: 1.18,
            dmg: 0.99,
            feint: 0.17,
            morph: 0.2,
            reread: 0.8,
            heavy: 0.28,
            solo: false,
            crouchShare: 0.42,
            punish: 0.95
        }
    };
}
