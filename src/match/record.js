// Strike statistics of the local player during one match (specification 6.8).
import { G } from '../core/shared.js';
import { STAT_KEYS } from '../data/progression.js';
import { family } from '../data/weapons.js';

export function resetStats() {
    G.stats = Object.fromEntries(STAT_KEYS.map(k => [k, 0]));
    G.matchStart = G.clock;
}
const add = (key, n = 1) => {
    if (G.stats && !G.demo && !G.training) G.stats[key] += n;
};
export const countStrike = type => {
    add('active');
    add(family(type) === 'side' ? 'slash' : type);
};
export const count = add;
// Called from the one place where strikes are decided (`outcome`), on every device.
export function countOutcome(v, from, kind, dmg) {
    if (from === G.player) {
        if (['hit', 'guard', 'crush', 'perfect', 'counter', 'armor', 'clash'].includes(kind)) add('reached');
        if (kind === 'hit') {
            add('hits');
            add('dealt', dmg);
            if (from.morphed) add('morphHits');
            if (from.fromRiposte) add('riposteHits');
            if (v.hp <= dmg) add('takedowns');
        }
    }
    if (v === G.player) {
        if (kind === 'hit') add('taken', dmg);
        if (kind === 'guard' || kind === 'crush') {
            add('blocks');
            add('blocked', dmg);
        }
        if (kind === 'perfect') {
            add('perfect');
            if (v.loadout?.shield === 'large') add('largePerfect');
        }
        if (kind === 'counter') add('counters');
        if (kind === 'dodge') add('dodges');
    }
}
