// Who carries what: the local choice, and what the others announced in the room.
import { fighters } from '../combat/knight.js';
import { G } from '../core/shared.js';
import { store } from '../core/storage.js';
import { DEFAULT_LOADOUT } from '../data/weapons.js';
import { net, peerById, send } from '../net/common.js';
import { localProfile } from '../net/profile.js';
import { applyLook } from '../scene/looks.js';

export function mine() {
    const p = localProfile();
    return { ...p.loadout, ...p.look };
}
const pack = l => [l.weapon, l.shield, l.skin, l.cloth, l.cloth2, l.metal];
const unpack = a => (Array.isArray(a) ? { weapon: a[0], shield: a[1], skin: a[2], cloth: a[3], cloth2: a[4], metal: a[5] } : null);

export function announce() {
    if (net.room) send({ lo: pack(mine()), eq: store.get('equal', '0') === '1' ? 1 : 0 });
}
// equal gear is chosen by the host of the room
export function equalGear() {
    if (!net.live || !net.roster) return false;
    return net.host ? store.get('equal', '0') === '1' : !!peerById(net.roster.h)?.presence.eq;
}
// Called when a match starts and before every round.
export function syncLoadouts() {
    if (G.demo) return;
    const equal = equalGear(),
        clearTeams = store.get('clear-teams', '0') === '1';
    announce();
    for (const f of fighters) {
        let chosen = null;
        if (f === G.player) chosen = mine();
        else if (net.live) chosen = unpack(peerById(net.roster?.slots[f.id])?.presence.lo);
        if (!G.training) f.setLoadout(equal ? DEFAULT_LOADOUT : chosen || DEFAULT_LOADOUT);
        applyLook(f, chosen, { ffa: G.mode === 3, clearTeams, opponent: f.team !== G.player.team });
    }
}
