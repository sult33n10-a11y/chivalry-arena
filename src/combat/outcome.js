import { countOutcome } from '../match/record.js';
import { registerHit, strikeReact } from './rules.js';
import { G } from '../core/shared.js';
import { PARRY, family } from '../data/combat.js';
import { WEAPONS, blockCost } from '../data/weapons.js';
import { trainingEvent } from '../match/training.js';
import { shake } from '../match/state.js';
import { emit } from './hooks.js';
import { Quaternion, Vector3 } from '../core/vec.js';

export let tmpQ, tmpV, tmpV2, ikHand, ikHip, ikTmp2, KNEE;

// تطبيق نتيجة ضربة: حالة كل فارس يغيّرها جهاز صاحبه، والمؤثرات تظهر عند الجميع
export function outcome(v, from, kind, dmg, heavy, type) {
    const V = v.local && v.alive,
        A = from.local && from.alive;
    const nx = v.pos.x - from.pos.x,
        nz = v.pos.z - from.pos.z,
        nl = Math.hypot(nx, nz) || 1;
    const point = v.pos.clone();
    point.y += 1.25;
    point.x -= nx * 0.35;
    point.z -= nz * 0.35;
    const mine = v === G.player && !G.demo,
        byMe = from === G.player && !G.demo,
        us = mine || byMe;
    const shove = (k, f) => {
        if (k.local) k.push.set(nx / nl, 0, nz / nl).multiplyScalar(f);
    };
    const stagger = t => {
        if (A) {
            from.attack = null;
            from.set('stun', t);
            shove(from, -4);
        } else if (!from.local && from.alive) {
            from.attack = null;
            from.set('stun', t);
            from.predict = 0.45;
        }
    };
    const stop = (t, s) => {
        if (!us) return;
        // Online the clock does not slow: step.js only freezes the picture, so the two devices stay in step.
        G.hitStop = Math.max(G.hitStop, t);
        G.hitVis = Math.max(G.hitVis || 0, t);
        shake(s);
    };
    const react = strikeReact(type);
    const HIT_POSE = { side: 'hitSide', overhead: 'hitOver', thrust: 'hitThrust' };
    if (G.training && kind !== 'clash') {
        if (mine) trainingEvent(kind === 'crush' ? 'guard' : kind);
        if (byMe && kind === 'hit') {
            trainingEvent(family(type));
            if (from.charged) trainingEvent('heavy');
            if (from.fromRiposte) trainingEvent('riposte');
        }
    }
    countOutcome(v, from, kind, dmg);
    if (kind === 'dodge') {
        if (us) emit('popup', { raw: ['تفادي!', '#a7f3d0', v] });
        return;
    }
    if (kind === 'clash') {
        const recoil = k => {
            if (k && k.local && k.alive) {
                k.attack = null;
                k.queued = null;
                k.charged = false;
                k.set('recover', 0.28);
            }
        };
        recoil(v);
        recoil(from);
        if (V) {
            const mid = v.pos.clone().add(from.pos).multiplyScalar(0.5);
            mid.y += 1.2;
            emit('sfx', { name: 'playSwordClash', args: [mid] });
            emit('sparks', { pos: mid, color: 0xd8c090, count: 18 * G.fxScale, speed: 8 });
        }
        stop(0.06, 0.14);
        if (us) emit('popup', { raw: ['تصادم سيوف!', '#fde68a', v] });
        return;
    }
    if (kind === 'counter') {
        if (V) {
            v.counter = 0;
            v.power *= 1.3;
            v.t = Math.max(v.t, v.dur * 0.7);
        }
        emit('sfx', { name: 'playParryClang', args: [true, point] });
        emit('sparks', { pos: point, color: 0xd4bc78, count: 22 * G.fxScale, speed: 9 });
        emit('ring', { pos: point, color: 0xc4a45a, scale: 3.2 });
        stagger(0.8);
        stop(0.1, 0.18);
        if (us) {
            emit('sfx', { name: 'cheer', args: [] });
            emit('popup', { raw: ['هجوم مضاد!', '#fcd34d', v, true] });
        }
        emit('crowd', { kind: 'counter' });
        return;
    }
    if (kind === 'armor') {
        if (V) v.armor = false;
        emit('sfx', { name: 'playParryClang', args: [false, point] });
        emit('sparks', { pos: point, color: 0xc8a060, count: 10 * G.fxScale, speed: 6 });
        stop(0.08, 0.16);
        return;
    }
    if (kind === 'perfect') {
        emit('sfx', { name: 'playParryClang', args: [true, point] });
        emit('sparks', { pos: point, color: 0xe8dcc0, count: 22 * G.fxScale, speed: 9 });
        emit('ring', { pos: point, color: 0x8aa0b8, scale: 3 });
        if (V) {
            v.riposte = PARRY.riposte;
            v.stam = Math.min(100, v.stam + 12);
            v.set('parryEnd', 0.06);
            v.parryCd = 0;
        }
        stagger(0.95);
        stop(0.1, 0.18);
        if (mine) {
            emit('flash', { color: 'rgba(96,165,250,0.35)' });
            emit('popup', { raw: ['صد مثالي!', '#93c5fd', v, true] });
        }
        emit('crowd', { kind: 'perfect' });
        return;
    }
    if (kind === 'guard' || kind === 'crush') {
        if (!v.shield) emit('sfx', { name: 'playParryClang', args: [false, point] });
        emit('sparks', { pos: point, color: 0xffe1a8, count: 26 * G.fxScale, speed: 9 });
        if (V) {
            v.spend(blockCost(from.loadout, v.loadout, type, from.charged));
            v.hp = Math.max(1, v.hp - dmg);
        }
        v.blockDir = react;
        v.shieldShake = 0.32;
        stop(kind === 'crush' ? 0.08 : 0.05, mine ? 0.14 : 0.07);
        if (v.shield) emit('sfx', { name: 'playShieldBlock', args: [v.loadout.shield, point] });
        if (dmg > 0 && us) emit('popup', { raw: ['-' + dmg, mine ? '#f87171' : '#fde68a', v] });
        shove(v, 2.6);
        shove(from, -1.8);
        if (kind === 'crush') {
            if (V) v.set('stun', 1.1);
            emit('sfx', { name: 'playGuardBreak', args: [point] });
            emit('popup', { raw: ['انهار الدفاع!', '#fca5a5', v] });
        } else if (mine) emit('popup', { raw: ['صد', '#cbd5e1', v] });
        else if (byMe) emit('popup', { raw: ['صُدّت', '#cbd5e1', v] });
        return;
    }
    const spearPush = from.loadout.weapon === 'spear' && type === 'thrust' ? WEAPONS.spear.thrustPush || 0 : 0;
    shove(v, (heavy ? 4.6 : 3) * (WEAPONS[from.loadout.weapon].knockback ?? 1) + spearPush);
    if (A) from.landed = true;
    if (V) v.hp = Math.max(G.training ? 1 : 0, v.hp - dmg);
    emit('sparks', { pos: point, team: v.team, count: (heavy ? 16 : 10) * G.fxScale, speed: 6 });
    emit('blood', { pos: point, heavy });
    emit('sfx', { name: 'playArmorHit', args: [heavy, point] });
    if (v.hp > 0 && dmg > 5) emit('sfx', { name: 'playPain', args: [v] });
    stop(heavy ? 0.15 : 0.09, mine ? (heavy ? 0.34 : 0.2) : heavy ? 0.16 : 0.1);
    if (mine) {
        emit('flash', { color: 'rgba(200,20,20,0.42)' });
        emit('hitArc', { from });
    }
    if (us) emit('popup', { raw: ['-' + dmg, mine ? '#f87171' : '#fde68a', v, heavy] });
    if (!V) return;
    if (v.hp <= 0) return v.die(from);
    const stagger_ = heavy ? 0.42 : 0.32;
    if (v.st !== 'stun') {
        if (registerHit(v, stagger_)) {
            v.attack = null;
            v.hitPose = HIT_POSE[react] || 'hit';
            v.set('hit', stagger_);
        }
    } else v.dur = Math.min(v.dur, v.t + 0.3);
}

export function setup1() {
    tmpQ = new Quaternion();
    tmpV = new Vector3();
    tmpV2 = new Vector3();
    ikHand = new Vector3();
    ikHip = new Vector3();
    ikTmp2 = new Vector3();
    KNEE = new Vector3(0, 0, 1);
}
