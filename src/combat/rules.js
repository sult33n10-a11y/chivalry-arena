// Pure combat rules: no Three.js and no UI, so they can be tested on their own.
import { family } from '../data/combat.js';

export const MORPH = { window: 0.6, minLeft: 0.3, cost: 8 };
export const POISE = { within: 1.5, time: 0.5 };
export const COUNTDOWN = 3;
export const BOT_OPENING = 1.5; // seconds of fighting before a bot may start a windup

// A windup can turn into a strike of another family, early enough and only once.
export function canMorph(k, type) {
    return (
        k.st === 'windup' &&
        !k.morphed &&
        !k.armor &&
        k.counter <= 0 &&
        k.t <= MORPH.window * k.dur &&
        family(type) !== family(k.attack) &&
        k.stam >= MORPH.cost
    );
}

// The new windup keeps the progress of the old one but always leaves a minimum to react to.
export function morphTiming(t, dur, wind, speed) {
    const next = Math.max(MORPH.minLeft, wind * speed);
    return { dur: next, t: Math.max(0, Math.min((t / dur) * next, next - MORPH.minLeft)) };
}

// Two hits close together give a short time in which the victim's action is not interrupted.
// The time starts when the stagger of the second hit ends. Returns whether this hit interrupts.
export function registerHit(v, stagger) {
    if (v.poise > 0) {
        v.sinceHit = 0;
        return false;
    }
    if (v.sinceHit <= POISE.within) v.poise = stagger + POISE.time;
    v.sinceHit = 0;
    return true;
}
