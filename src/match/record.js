// Strike statistics of the local player during one match (specification 6.8).
import { G } from '../core/shared.js';
import { STAT_KEYS } from '../data/progression.js';
import { family } from '../data/weapons.js';

const blank = () => Object.fromEntries(STAT_KEYS.map(k => [k, 0]));
export function resetStats() {
    G.stats = blank();
    G.fighterStats = {};
    G.matchStart = G.clock;
}
const bag = f => {
    if (!f || G.demo || G.training) return null;
    return (G.fighterStats[f.id] ||= blank());
};
const add = (key, n = 1) => {
    if (G.stats && !G.demo && !G.training) G.stats[key] += n;
};
const addTo = (f, key, n = 1) => {
    const s = bag(f);
    if (s) s[key] += n;
};
export const countStrike = type => {
    add('active');
    add(family(type) === 'side' ? 'slash' : type);
};
export const count = add;
// Called from the one place where strikes are decided (`outcome`), on every device.
export function countOutcome(v, from, kind, dmg) {
    if (['hit', 'guard', 'crush', 'perfect', 'counter', 'armor', 'clash'].includes(kind)) addTo(from, 'reached');
    if (kind === 'hit') {
        addTo(from, 'hits');
        addTo(from, 'dealt', dmg);
        if (from.morphed) addTo(from, 'morphHits');
        if (from.fromRiposte) addTo(from, 'riposteHits');
        if (v.hp <= dmg) addTo(from, 'takedowns');
        addTo(v, 'taken', dmg);
    }
    if (kind === 'guard' || kind === 'crush') {
        addTo(v, 'blocks');
        addTo(v, 'blocked', dmg);
    }
    if (kind === 'perfect') {
        addTo(v, 'perfect');
        if (v.loadout?.shield === 'large') addTo(v, 'largePerfect');
    }
    if (kind === 'counter') addTo(v, 'counters');
    if (kind === 'dodge') addTo(v, 'dodges');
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
