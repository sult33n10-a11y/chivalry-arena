import { countOutcome } from '../match/record.js';
import { registerHit } from './rules.js';
import { sfx } from '../audio/sfx.js';
import { G } from '../core/shared.js';
import { PARRY, family } from '../data/combat.js';
import { WEAPONS, blockCost } from '../data/weapons.js';
import { trainingEvent } from '../match/training.js';
import { shake } from '../match/state.js';
import { TEAM } from '../scene/knight-assets.js';
import { spawnEffekseerRing, spawnSparks } from '../scene/particles.js';
import { flash, hitArc, popup } from '../ui/hud.js';
import { crowdReact } from '../match/crowd.js';
import { LOW_HP, lowHp } from '../data/low-hp.js';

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
        if (us) {
            G.hitStop = t;
            shake(s);
        }
    };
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
        if (us) popup('تفادي!', '#a7f3d0', v);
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
            sfx.playSwordClash(mid);
            spawnSparks(mid, 0xffe08a, 18 * G.fxScale, 8);
        }
        stop(0.05, 0.12);
        if (us) popup('تصادم سيوف!', '#fde68a', v);
        return;
    }
    if (kind === 'counter') {
        if (V) {
            v.counter = 0;
            v.power *= 1.3;
            v.t = Math.max(v.t, v.dur * 0.7);
        }
        sfx.playParryClang(true, point);
        spawnSparks(point, 0xffd76a, 22 * G.fxScale, 9);
        spawnEffekseerRing(point, 0xffc94a, 3.2);
        stagger(0.8);
        stop(0.08, 0.2);
        if (us) {
            sfx.cheer();
            popup('هجوم مضاد!', '#fcd34d', v, true);
        }
        crowdReact('counter');
        return;
    }
    if (kind === 'armor') {
        if (V) v.armor = false;
        sfx.playParryClang(false, point);
        spawnSparks(point, 0xffb84d, 10 * G.fxScale, 6);
        stop(0.08, 0.2);
        return;
    }
    if (kind === 'perfect') {
        sfx.playParryClang(true, point);
        spawnSparks(point, 0xfff0b0, 22 * G.fxScale, 9);
        spawnEffekseerRing(point, 0x7cc4ff, 3);
        if (V) {
            v.riposte = PARRY.riposte;
            v.stam = Math.min(100, v.stam + 12);
            v.set('parryEnd', 0.06);
            v.parryCd = 0;
        }
        stagger(0.95);
        stop(0.09, 0.2);
        if (mine) {
            flash('rgba(96,165,250,0.35)');
            popup('صد مثالي!', '#93c5fd', v, true);
        }
        crowdReact('perfect');
        return;
    }
    if (kind === 'guard' || kind === 'crush') {
        if (!v.shield) sfx.playParryClang(false, point);
        spawnSparks(point, 0xffb84d, 10 * G.fxScale, 6);
        if (V) {
            v.spend(blockCost(from.loadout, v.loadout, type, from.charged));
            v.hp = Math.max(1, v.hp - dmg);
        }
        v.shieldShake = 0.25;
        if (v.shield) sfx.playShieldBlock(v.loadout.shield, point);
        if (dmg > 0 && us) popup('-' + dmg, mine ? '#f87171' : '#fde68a', v);
        shove(v, 2.6);
        shove(from, -1.8);
        if (kind === 'crush') {
            if (V) v.set('stun', 1.1);
            sfx.playGuardBreak(point);
            popup('انهار الدفاع!', '#fca5a5', v);
        } else if (mine) popup('صد', '#cbd5e1', v);
        else if (byMe) popup('صُدّت', '#cbd5e1', v);
        return;
    }
    const spearPush = from.loadout.weapon === 'spear' && type === 'thrust' ? WEAPONS.spear.thrustPush || 0 : 0;
    shove(v, (heavy ? 4.6 : 3) * (WEAPONS[from.loadout.weapon].knockback || 1) + spearPush);
    if (A) from.landed = true;
    if (V) v.hp = Math.max(G.training ? 1 : 0, v.hp - dmg);
    spawnSparks(point, TEAM[v.team].spark, (heavy ? 16 : 10) * G.fxScale, 6);
    if (dmg > 9) sfx.playHitThud(heavy, point);
    else sfx.playKick(point);
    if (v.hp > 0 && dmg > 5) sfx.playPain(v);
    stop(heavy ? 0.1 : 0.06, mine ? 0.42 : 0.22);
    if (mine) {
        flash('rgba(200,20,20,0.42)');
        hitArc(from);
    }
    if (us) popup('-' + dmg, mine ? '#f87171' : '#fde68a', v, heavy);
    if (!V) return;
    if (v.hp <= 0) return v.die(from);
    const stagger_ = heavy ? 0.42 : 0.32;
    if (v.st !== 'stun') {
        if (registerHit(v, stagger_)) {
            v.attack = null;
            v.set('hit', stagger_);
        }
    } else v.dur = Math.min(v.dur, v.t + 0.3);
}

export function setup1() {
    tmpQ = new THREE.Quaternion();
    tmpV = new THREE.Vector3();
    tmpV2 = new THREE.Vector3();
    ikHand = new THREE.Vector3();
    ikHip = new THREE.Vector3();
    ikTmp2 = new THREE.Vector3();
    KNEE = new THREE.Vector3(0, 0, 1);
}
