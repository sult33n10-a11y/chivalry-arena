import { DIFF } from '../ai/ai.js';
import { voice } from '../audio/voice.js';
import { fighters } from '../combat/knight.js';
import { G } from '../core/shared.js';
import { $ } from '../core/storage.js';
import { endForfeit, hideResult, startDemo } from '../match/match.js';
import { capOf } from '../match/state.js';
import { net, netMsg, netPeers, num, send } from './common.js';
import { leaveRoom, mmAnnounceRoom, mmStart, retryCode } from './lobby.js';
import { dc } from './rtc.js';
import { hostStart, nameFighter, readAttempts, readEvents, readKnights, readRound, sendRound, startOnline } from './sync.js';
import { FFA_N } from '../scene/knight-assets.js';
import { showNet } from '../ui/online.js';

export let ownerOf;

export function onRoomPeers(ch) {
    const mine = ch.peers.find(p => p.sameTab);
    if (mine) net.me = mine.peer;
    const now = performance.now();
    for (const p of [...ch.joined, ...ch.updated])
        if (p.kind === 'viewer') {
            net.seen[p.peer] = now;
            if (p.presence && p.presence.bye) net.seen[p.peer] = -1e12;
            if (p.sameTab) continue;
            readRoster(p);
            if (net.live) {
                if (!dc.open(p.peer)) readRound(p);
                readKnights(p);
                readEvents(p);
                readAttempts(p);
            }
        }
    showNet();
}
// ---------- قائمة اللاعبين والمضيف ----------
export function readRoster(p) {
    const r = p.presence.roster;
    if (!r || r.h !== p.peer || !Array.isArray(r.slots) || !Array.isArray(r.order)) return;
    const cur = net.roster;
    if (!cur) netMsg('');
    if (cur && cur.h !== r.h && (r.t < cur.t || (r.t === cur.t && r.h > cur.h))) return;
    if (net.creating && r.h !== net.me) return retryCode(); // الرمز مستخدم
    net.creating = false;
    net.roster = {
        t: num(r.t, 0, 1e6),
        h: r.h,
        order: r.order.slice(0, 6).map(String),
        mode: r.mode === 1 ? 1 : r.mode === 3 ? 3 : 2,
        diff: DIFF[r.diff] ? r.diff : 'normal',
        slots: [0, 1, 2, 3, 4, 5].map(i => (typeof r.slots[i] === 'string' ? r.slots[i] : null)),
        m: num(r.m, 0, 1e15),
        live: !!r.live
    };
    syncMatch();
}
export function pushRoster() {
    const r = net.roster;
    send({ roster: r });
    if (!net.random)
        net.api.presence({ open: { code: net.code, name: net.name, n: r.order.length, live: r.live, mode: r.mode, t: Date.now() } }).catch(() => {});
    syncMatch();
    showNet();
}
export function syncMatch() {
    const r = net.roster,
        i = r.slots.indexOf(net.me);
    if (r.live && r.m !== net.match && i >= 0 && !net.live) return startOnline();
    if (net.live && ((!r.live && G.phase !== 'over') || (i < 0 && r.live))) {
        voice.stop();
        net.live = false;
        hideResult();
        startDemo();
        $('start-overlay').classList.add('hidden');
        $('online').classList.remove('hidden');
        netMsg(i < 0 ? 'خرجت من المباراة بسبب انقطاع. ستدخل المباراة القادمة.' : '');
    } else if (net.live) {
        fighters.forEach(f => {
            f.local = r.slots[f.id] === net.me;
            f.bot = false;
            if (!r.slots[f.id] && f.alive) {
                f.alive = false;
                f.hp = 0;
                f.attack = null;
                f.set('dead', 1);
            }
            nameFighter(f);
        });
        for (const id of [...voice.pcs.keys()]) if (!r.slots.includes(id)) voice.drop(id);
    }
}
export function claimHost(gone) {
    const r = net.roster || { t: 0, order: [net.me], mode: net.homeMode, diff: G.difficulty, slots: [net.me, null, null, null, null, null], m: 0, live: false };
    net.roster = {
        ...r,
        t: r.t + 1,
        h: net.me,
        live: !!(net.live && G.phase !== 'over'),
        order: r.order.filter(p => p !== gone).slice(0, capOf(r.mode)),
        slots: r.slots.map(p => (p === gone ? null : p))
    };
    if (net.live) sendRound();
    pushRoster();
}
export function claimHostRandom(mode, order) {
    const cap = capOf(mode),
        slots = Array(6).fill(null);
    order.slice(0, cap).forEach((id, i) => (slots[i] = id));
    net.roster = { t: 1, h: net.me, order: order.slice(0, cap), mode, diff: G.difficulty, slots, m: 0, live: false };
    pushRoster();
    mmAnnounceRoom();
}

export function setup1() {
    ownerOf = i => net.roster.slots[i] || net.roster.h;
    // نبضة الغرفة: قبول الداخلين، وإخراج المنقطعين، ونقل الاستضافة
    setInterval(() => {
        if (!net.room || !net.me) return;
        const now = performance.now(),
            peers = netPeers(),
            here = new Set(peers.map(p => p.peer));
        const gone = id => id !== net.me && now - (net.seen[id] || now) > (net.live ? 6000 : here.has(id) ? 1e12 : 3000);
        peers.forEach(p => {
            if (!net.seen[p.peer]) net.seen[p.peer] = now;
        });
        if (document.hidden) return;
        const r = net.roster;
        if (!r) {
            if (net.creating) {
                if (now - net.joinedAt > 1800) {
                    if (!net.server && peers.some(p => p.peer !== net.me)) return retryCode();
                    net.creating = false;
                    if (net.random && net.preOrder.length) claimHostRandom(net.homeMode, net.preOrder);
                    else claimHost();
                    netMsg('');
                }
            } else if (now - net.joinedAt > 6000) {
                leaveRoom(true);
                netMsg('لم أجد غرفة بهذا الرمز.');
            }
            return;
        }
        if (!net.host) {
            if (!(r.h in net.seen)) net.seen[r.h] = now;
            if (gone(r.h) && r.order.filter(p => p !== r.h && !gone(p))[0] === net.me) claimHost(r.h);
            else if (!r.order.includes(net.me) && r.order.length >= capOf(r.mode)) {
                const m = r.mode,
                    wasRandom = net.random;
                leaveRoom(true);
                if (wasRandom) {
                    mmStart(m);
                    netMsg('الغرفة ممتلئة. جارٍ البحث من جديد...');
                } else netMsg('الغرفة ممتلئة.');
            }
            return;
        }
        let changed = false;
        for (const id of r.order.slice())
            if (gone(id)) {
                r.order = r.order.filter(p => p !== id);
                r.slots = r.slots.map(s => (s === id ? null : s));
                changed = true;
            }
        for (const p of peers)
            if (!r.order.includes(p.peer) && !gone(p.peer) && r.order.length < capOf(r.mode)) {
                r.order = [...r.order, p.peer];
                changed = true;
            }
        if (!r.live) {
            const n = capOf(r.mode);
            for (let i = n; i < FFA_N; i++)
                if (r.slots[i]) {
                    r.slots[i] = null;
                    changed = true;
                }
            for (const id of r.order) {
                const at = r.slots.indexOf(id);
                if (at < 0) {
                    const f = [0, 1, 2, 3, 4, 5].find(i => i < n && !r.slots[i]);
                    if (f != null) {
                        r.slots[f] = id;
                        changed = true;
                    }
                }
            }
            if (net.random) {
                const present = r.order.filter(id => id === net.me || (net.seen[id] && now - net.seen[id] < 2500));
                if (r.mode === 3) {
                    if (present.length >= 6) hostStart();
                    else if (present.length >= 2) {
                        if (present.length !== net.ffaN) {
                            net.ffaN = present.length;
                            net.ffaCd = 5000;
                            net.ffaCdT = now;
                        } else if (!net.ffaCd) {
                            net.ffaCd = 5000;
                            net.ffaCdT = now;
                        }
                        if (now - net.ffaCdT >= 5000) hostStart();
                    } else {
                        net.ffaCd = 0;
                        net.ffaN = 0;
                    }
                } else if (present.length >= n) hostStart();
                mmAnnounceRoom();
            }
        }
        if (r.live) {
            const present = r.order.filter(id => id === net.me || (net.seen[id] && now - net.seen[id] < 6000));
            let fo = null;
            if (r.mode === 3) {
                const rem = r.order.filter(id => present.includes(id));
                if (rem.length <= 1) fo = rem.length === 1 ? r.slots.indexOf(rem[0]) : -1;
            } else {
                const sideA = r.slots.filter((s2, i) => [0, 2].includes(i) && s2 && present.includes(s2)).length > 0;
                const sideB = r.slots.filter((s2, i) => [1, 3].includes(i) && s2 && present.includes(s2)).length > 0;
                if (!sideA && !sideB) fo = 'draw';
                else if (!sideA || !sideB) fo = (sideB ? 1 : 0) === net.side ? 'blue' : 'red';
            }
            if (fo !== null) endForfeit(fo);
        }
        if (changed) pushRoster();
    }, 400);
}
