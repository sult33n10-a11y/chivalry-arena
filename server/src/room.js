// One object per room code: members, slots, signaling, seat reservation and result matching.
import { Fail, capOf, isMode, randomText } from './protocol.js';

export const HOLD_MS = 20000;
export const IDLE_MS = 15 * 60000;

export async function newCodeRoom(env, options) {
    for (let i = 0; i < 40; i++) {
        const code = String(1000 + (parseInt(randomText(6, '0123456789'), 10) % 9000));
        if (await env.ROOMS.getByName(code).create(code, options)) return code;
    }
    throw new Fail('limit_reached');
}

export class Room {
    constructor(ctx, env) {
        this.ctx = ctx;
        this.env = env;
    }
    async load() {
        this.data ??= (await this.ctx.storage.get('r')) || null;
        if (this.data && this.data.touched + IDLE_MS < Date.now()) await this.close();
        return this.data;
    }
    async save() {
        this.data.touched = Date.now();
        await this.ctx.storage.put('r', this.data);
        const holds = this.data.members.filter(m => m.lost).map(m => m.lost + HOLD_MS);
        await this.ctx.storage.setAlarm(Math.min(this.data.touched + IDLE_MS, ...holds));
    }
    async close() {
        this.data = null;
        await this.ctx.storage.deleteAll();
    }
    player(id) {
        return this.env.PLAYERS.getByName(id);
    }
    async create(code, { mode, members, host, auto = false, slots }) {
        if (await this.load()) return false;
        this.data = {
            code,
            mode,
            host,
            members: members.map(m => ({ id: m.id, name: m.name })),
            slots: Array(6).fill(null),
            live: false,
            auto,
            match: null,
            results: {},
            settings: {},
            touched: 0
        };
        if (slots) this.data.slots = slots;
        else members.forEach((m, i) => (this.data.slots[i] = m.id));
        await this.save();
        return true;
    }
    async view() {
        const r = await this.load();
        if (!r) return null;
        return {
            code: r.code,
            mode: r.mode,
            host: r.host,
            members: r.members.map(m => ({ id: m.id, name: m.name, lost: !!m.lost })),
            slots: r.slots,
            live: r.live,
            match: r.match,
            settings: r.settings,
            auto: r.auto
        };
    }
    async broadcast(type = 'room', body) {
        const view = body || (await this.view());
        await Promise.all(this.data.members.filter(m => !m.lost).map(m => this.player(m.id).deliver(type, view)));
    }
    seat(id) {
        const free = this.data.slots.findIndex((s, i) => !s && i < capOf(this.data.mode));
        if (!this.data.slots.includes(id) && free >= 0) this.data.slots[free] = id;
    }
    async join(id, name) {
        const r = await this.load();
        if (!r) return { error: 'not_found' };
        const me = r.members.find(m => m.id === id);
        if (me) {
            delete me.lost;
            me.name = name;
            this.seat(id);
        } else {
            for (const m of r.members) {
                const blocked = await this.player(m.id).blockedList();
                if (blocked.includes(id) || (await this.player(id).blockedList()).includes(m.id)) return { error: 'blocked' };
            }
            if (r.live) return { error: 'room_live' };
            if (r.members.length >= capOf(r.mode)) return { error: 'room_full' };
            r.members.push({ id, name });
            this.seat(id);
        }
        await this.save();
        await this.broadcast();
        if (r.auto && !r.live && r.members.length >= capOf(r.mode)) await this.start(r.host);
        return this.view();
    }
    async reconnect(id) {
        const r = await this.load();
        const me = r?.members.find(m => m.id === id);
        if (!me) return null;
        delete me.lost;
        await this.save();
        await this.broadcast();
        return this.view();
    }
    // the seat is held for 20 seconds during a match; in the lobby the player just leaves
    async disconnected(id) {
        const r = await this.load();
        const me = r?.members.find(m => m.id === id);
        if (!me) return;
        if (!r.live) return this.leave(id);
        me.lost = Date.now();
        await this.save();
        await this.broadcast();
    }
    async leave(id) {
        const r = await this.load();
        if (!r || !r.members.some(m => m.id === id)) return;
        r.members = r.members.filter(m => m.id !== id);
        r.slots = r.slots.map(s => (s === id ? null : s));
        await this.player(id).setRoom(null);
        if (!r.members.length) return this.close();
        if (r.host === id) r.host = (r.members.find(m => !m.lost) || r.members[0]).id;
        await this.save();
        await this.broadcast();
        await this.settle();
    }
    async slot(id, index) {
        const r = await this.load();
        if (!r || r.live || !Number.isInteger(index) || index < 0 || index >= capOf(r.mode) || r.slots[index]) return;
        r.slots = r.slots.map(s => (s === id ? null : s));
        r.slots[index] = id;
        await this.save();
        await this.broadcast();
    }
    async config(id, cfg) {
        const r = await this.load();
        if (!r || r.host !== id || r.live) return;
        if (isMode(cfg.mode) && r.members.length <= capOf(cfg.mode)) {
            r.mode = cfg.mode;
            r.slots = r.slots.map((s, i) => (i < capOf(r.mode) ? s : null));
            r.members.forEach(m => this.seat(m.id));
        }
        for (const [key, ok] of Object.entries({
            map: v => /^[a-z]{1,12}$/.test(v),
            diff: v => ['easy', 'normal', 'hard'].includes(v),
            effects: v => typeof v === 'boolean',
            equal: v => typeof v === 'boolean'
        }))
            if (ok(cfg[key])) r.settings[key] = cfg[key];
        await this.save();
        await this.broadcast();
    }
    async start(id) {
        const r = await this.load();
        if (!r || r.host !== id || r.live) return;
        const teams = r.mode === 3 ? r.members.length >= 2 : [0, 1].every(t => r.slots.some((s, i) => s && i % 2 === t));
        if (!teams) throw new Fail('not_found');
        r.live = true;
        r.match = `${r.code}-${Date.now().toString(36)}-${randomText(6)}`;
        r.started = Date.now();
        r.playing = r.slots.slice();
        r.results = {};
        await this.save();
        await Promise.all(r.members.map(m => this.player(m.id).setLive(true)));
        await this.broadcast();
    }
    async end(id) {
        const r = await this.load();
        if (!r || r.host !== id || !r.live) return;
        r.live = false;
        await this.save();
        await Promise.all(r.members.map(m => this.player(m.id).setLive(false)));
        await this.broadcast();
    }
    async signal(from, to, body) {
        const r = await this.load();
        if (!r || !r.members.some(m => m.id === from)) return;
        const targets = r.members.filter(m => !m.lost && m.id !== from && (!to || m.id === to));
        await Promise.all(targets.map(m => this.player(m.id).deliver('signal', { from, body })));
    }

    // ---------- results (specification 6.9) ----------
    async result(id, data) {
        const r = await this.load();
        if (!r || !r.match || data.match !== r.match || r.counted === r.match || !r.playing.includes(id)) return;
        const winners = Array.isArray(data.winners) ? data.winners.filter(w => r.playing.includes(w)).sort() : null;
        if (!winners) return;
        r.results[id] = {
            winners,
            stats: data.stats && typeof data.stats === 'object' ? data.stats : {},
            forfeit: !!data.forfeit,
            seconds: +data.seconds || 0
        };
        await this.save();
        await this.settle();
    }
    async settle() {
        const r = this.data;
        if (!r?.match || r.counted === r.match) return;
        const playing = r.playing.filter(Boolean),
            present = playing.filter(p => r.members.some(m => m.id === p)),
            answers = Object.entries(r.results);
        if (!answers.length || answers.length < present.length) return;
        const groups = new Map();
        for (const [, v] of answers) groups.set(v.winners.join(), (groups.get(v.winners.join()) || 0) + 1);
        const [best, votes] = [...groups].sort((a, b) => b[1] - a[1])[0];
        // 1v1: everyone present must agree; otherwise a majority
        const needed = r.mode === 1 ? answers.length : Math.floor(answers.length / 2) + 1;
        r.counted = r.match;
        r.live = false;
        const winners = best ? best.split(',') : [];
        const accepted = votes >= needed;
        const seconds = Math.min((Date.now() - r.started) / 1000, ...answers.map(([, v]) => v.seconds || Infinity));
        const forfeit = present.length < playing.length || answers.some(([, v]) => v.forfeit);
        await this.save();
        const ranks = {};
        for (const p of playing) ranks[p] = (await this.player(p).me())?.rank || 1;
        for (const p of playing) {
            const stats = r.results[p]?.stats || {};
            const match = {
                id: r.match,
                date: Date.now(),
                mode: r.mode,
                map: r.settings.map || 'arena',
                online: true,
                players: playing.map(q => ({ id: q, rank: ranks[q], team: r.mode === 3 ? r.playing.indexOf(q) : r.playing.indexOf(q) % 2 })),
                result: !accepted ? 'uncounted' : !winners.length ? 'draw' : winners.includes(p) ? 'win' : 'loss',
                duration: seconds,
                forfeit,
                opponents: playing.filter(q => q !== p),
                stats
            };
            await this.player(p).record(match);
        }
        await Promise.all(r.members.map(m => this.player(m.id).setLive(false)));
        await this.broadcast();
    }
    async alarm() {
        const r = await this.load();
        if (!r) return;
        for (const m of [...r.members]) if (m.lost && m.lost + HOLD_MS <= Date.now()) await this.leave(m.id);
        if (this.data) {
            const holds = this.data.members.filter(m => m.lost).map(m => m.lost + HOLD_MS);
            await this.ctx.storage.setAlarm(Math.min(this.data.touched + IDLE_MS, ...holds));
        }
    }
}
