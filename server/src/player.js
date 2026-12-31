// One object per account: profile, key hash, friends, presence, socket and match history.
import { Fail, ERRORS, VERSION, MAX_MESSAGE, capOf, cleanName, isCode, isId, isMode, sha256 } from './protocol.js';
import { emptyProfile, applyMatch, migrateProfile, publicProfile, setLoadout } from '../../src/data/progression.js';
import { newCodeRoom } from './room.js';

const MAX_FRIENDS = 100,
    MAX_PENDING = 20,
    CHALLENGE_MS = 60000;

export class Player {
    constructor(ctx, env) {
        this.ctx = ctx;
        this.env = env;
    }
    async load() {
        this.data ??= (await this.ctx.storage.get('p')) || null;
        if (this.data?.profile) migrateProfile(this.data.profile);
        return this.data;
    }
    save() {
        return this.ctx.storage.put('p', this.data);
    }
    other(id) {
        return this.env.PLAYERS.getByName(id);
    }

    // ---------- account ----------
    async create({ id, name, keyHash, recoveryHash }) {
        if (await this.load()) return false;
        this.data = { id, name, keyHash, recoveryHash, links: {}, acceptStrangers: true, room: null, challenge: null, party: null, profile: emptyProfile() };
        await this.save();
        return true;
    }
    async check(key) {
        const d = await this.load();
        return !!d && d.keyHash === (await sha256(String(key)));
    }
    async recover({ recoveryHash, keyHash, nextRecoveryHash }) {
        const d = await this.load();
        if (!d || d.recoveryHash !== recoveryHash) return false;
        d.keyHash = keyHash;
        d.recoveryHash = nextRecoveryHash;
        await this.save();
        for (const ws of this.ctx.getWebSockets()) ws.close(4001, 'moved');
        return true;
    }
    async reissue(recoveryHash) {
        const d = await this.load();
        d.recoveryHash = recoveryHash;
        await this.save();
    }
    async me() {
        const d = await this.load();
        return { id: d.id, name: d.name, acceptStrangers: d.acceptStrangers, ...publicProfile(d.profile), loadout: d.profile.loadout };
    }
    async patch(body) {
        const d = await this.load();
        if (body.name !== undefined) {
            const name = cleanName(body.name);
            if (name.length >= 2) d.name = name;
        }
        if (typeof body.acceptStrangers === 'boolean') d.acceptStrangers = body.acceptStrangers;
        if (body.loadout) setLoadout(d.profile, body.loadout);
        await this.save();
        return this.me();
    }
    async remove() {
        const d = await this.load();
        if (!d) return;
        for (const id of Object.keys(d.links)) await this.other(id).unlinked(d.id);
        for (const ws of this.ctx.getWebSockets()) ws.close(4002, 'deleted');
        this.data = null;
        await this.ctx.storage.deleteAll();
    }
    async history(cursor = 0) {
        const d = await this.load();
        const list = d.profile.history.slice(cursor, cursor + 10);
        return { list, next: cursor + 10 < d.profile.history.length ? cursor + 10 : null };
    }
    async record(match) {
        const d = await this.load();
        if (!d) return null;
        const gain = applyMatch(d.profile, match);
        if (!gain) return null;
        await this.save();
        this.deliver('result.final', { id: match.id, ...gain });
        if (gain.rankUp) this.deliver('rank.up', { rank: gain.rank });
        return gain;
    }
    async roomCode() {
        return (await this.load())?.room || null;
    }
    async setRoom(code) {
        const d = await this.load();
        if (!d || d.room === code) return;
        d.room = code;
        await this.save();
        await this.announce();
    }

    // ---------- presence and delivery ----------
    online() {
        return this.ctx.getWebSockets().some(ws => ws.deserializeAttachment()?.authed);
    }
    async presence(viewer) {
        const d = await this.load();
        if (!d || (viewer && d.links[viewer] !== 'friend')) return null;
        return { id: d.id, name: d.name, rank: d.profile.rank, state: !this.online() ? 'offline' : d.live ? 'match' : d.room ? 'room' : 'online' };
    }
    deliver(t, data) {
        let sent = false;
        for (const ws of this.ctx.getWebSockets())
            if (ws.deserializeAttachment()?.authed) {
                ws.send(JSON.stringify({ v: VERSION, t, d: data }));
                sent = true;
            }
        return sent;
    }
    async setLive(live) {
        const d = await this.load();
        if (d && !!d.live !== live) {
            d.live = live;
            await this.save();
            await this.announce();
        }
    }
    // only to friends, and only on a change
    async announce() {
        const me = await this.presence();
        if (!me || me.state === this.last) return;
        this.last = me.state;
        const d = this.data;
        await Promise.all(
            Object.entries(d.links)
                .filter(([, s]) => s === 'friend')
                .map(([id]) => this.other(id).deliver('presence', me))
        );
    }
    async friendList() {
        const d = await this.load();
        const friends = [],
            incoming = [],
            sent = [],
            blocked = [];
        for (const [id, state] of Object.entries(d.links)) {
            if (state === 'friend') friends.push((await this.other(id).presence(d.id)) || { id, state: 'offline' });
            else if (state === 'incoming') incoming.push({ id, name: (await this.other(id).nameOf()) || '' });
            else if (state === 'sent') sent.push({ id });
            else blocked.push({ id });
        }
        return { friends, incoming, sent, blocked };
    }
    async nameOf() {
        return (await this.load())?.name || null;
    }
    async blockedList() {
        const d = await this.load();
        return Object.keys(d?.links || {}).filter(id => d.links[id] === 'blocked');
    }

    // ---------- friends ----------
    pending(state) {
        return Object.values(this.data.links).filter(s => s === state).length;
    }
    async requestFrom(from) {
        const d = await this.load();
        if (!d) throw new Fail('not_found');
        const state = d.links[from];
        if (state === 'blocked') return 'blocked';
        if (state === 'friend') return 'friend';
        if (state === 'sent') {
            d.links[from] = 'friend'; // both asked: friends at once
            await this.save();
            return 'friend';
        }
        if (this.pending('incoming') >= MAX_PENDING) return 'limit';
        d.links[from] = 'incoming';
        await this.save();
        this.deliver('friend.request', { id: from, name: await this.other(from).nameOf() });
        return 'incoming';
    }
    async accepted(from) {
        const d = await this.load();
        if (d?.links[from] !== 'sent') return false;
        d.links[from] = 'friend';
        await this.save();
        this.deliver('friends', await this.friendList());
        return true;
    }
    async unlinked(from) {
        const d = await this.load();
        if (!d || !d.links[from] || d.links[from] === 'blocked') return;
        delete d.links[from];
        await this.save();
        this.deliver('friends', await this.friendList());
    }
    async friendAdd(to) {
        const d = this.data;
        if (!isId(to) || to === d.id) throw new Fail('not_found');
        if (d.links[to] === 'blocked') throw new Fail('blocked');
        if (d.links[to] === 'friend') return;
        if (Object.values(d.links).filter(s => s === 'friend').length >= MAX_FRIENDS || this.pending('sent') >= MAX_PENDING) throw new Fail('limit_reached');
        const incoming = d.links[to] === 'incoming';
        if (incoming) return this.friendAccept(to);
        const answer = await this.other(to).requestFrom(d.id);
        if (answer === 'blocked') return; // the sender is not told about a block
        if (answer === 'limit') throw new Fail('limit_reached');
        d.links[to] = answer === 'friend' ? 'friend' : 'sent';
        await this.save();
    }
    async friendAccept(from) {
        const d = this.data;
        if (d.links[from] !== 'incoming') throw new Fail('not_found');
        d.links[from] = 'friend'; // set first: the other side asks for our presence while accepting
        if (!(await this.other(from).accepted(d.id))) delete d.links[from];
        await this.save();
    }
    async drop(id, block) {
        const d = this.data;
        if (!isId(id) || id === d.id) throw new Fail('not_found');
        if (d.links[id] !== 'blocked') await this.other(id).unlinked(d.id);
        if (block) d.links[id] = 'blocked';
        else delete d.links[id];
        await this.save();
    }

    // ---------- challenges ----------
    async challengedBy(from, name, expires) {
        const d = await this.load();
        if (!d) throw new Fail('not_found');
        const link = d.links[from];
        if (link === 'blocked' || (link !== 'friend' && !d.acceptStrangers)) return false;
        d.invite = { from, expires };
        await this.save();
        return this.deliver('challenge', { from, name, expires });
    }
    async challengeAnswer(by, accept) {
        const d = await this.load();
        const c = d?.challenge;
        if (!c || c.to !== by || c.expires < Date.now()) throw new Fail('expired');
        d.challenge = null;
        await this.save();
        if (!accept) {
            this.deliver('challenge.closed', { to: by, reason: 'declined' });
            return null;
        }
        const code = await newCodeRoom(this.env, { mode: 1, members: [{ id: d.id, name: d.name }], host: d.id, auto: true });
        this.deliver('match.found', { code, mode: 1, host: d.id, order: [d.id, by], auto: true });
        return code;
    }
    async challengeSend(to) {
        const d = this.data;
        if (!isId(to) || to === d.id) throw new Fail('not_found');
        if (d.links[to] === 'blocked') throw new Fail('blocked');
        if (d.challenge && d.challenge.expires > Date.now()) throw new Fail('limit_reached');
        const expires = Date.now() + CHALLENGE_MS;
        d.challenge = { to, expires };
        await this.save();
        if (!(await this.other(to).challengedBy(d.id, d.name, expires))) {
            d.challenge = null;
            await this.save();
            this.deliver('challenge.closed', { to, reason: 'unavailable' });
            return;
        }
        await this.ctx.storage.setAlarm(expires);
    }
    async alarm() {
        const d = await this.load();
        if (d?.challenge && d.challenge.expires <= Date.now()) {
            const { to } = d.challenge;
            d.challenge = null;
            await this.save();
            this.deliver('challenge.closed', { to, reason: 'expired' });
            await this.other(to).deliver('challenge.closed', { from: d.id, reason: 'expired' });
        }
    }

    // ---------- party of two ----------
    partyView() {
        const p = this.data.party;
        return p ? { leader: p.leader, members: p.members } : { leader: null, members: [] };
    }
    async partyInvitedBy(leader, name) {
        const d = await this.load();
        if (!d || d.links[leader] !== 'friend') return false;
        d.partyInvite = leader;
        await this.save();
        return this.deliver('party', { invite: { from: leader, name } });
    }
    async partySet(party) {
        const d = await this.load();
        if (!d) return;
        d.party = party;
        await this.save();
        this.deliver('party', this.partyView());
    }
    async partyShare(party) {
        this.data.party = party;
        await this.save();
        for (const m of party.members) if (m.id !== this.data.id) await this.other(m.id).partySet(party);
        this.deliver('party', this.partyView());
    }
    member() {
        const d = this.data;
        return { id: d.id, name: d.name, rank: d.profile.rank, loadout: d.profile.loadout, ready: false };
    }
    async partyAccept(member) {
        const d = await this.load();
        if (!d || (d.party && d.party.members.length >= 2)) throw new Fail('room_full');
        const party = { leader: d.id, members: [this.member(), member] };
        await this.partyShare(party);
        return party;
    }
    async partyLeft(id) {
        const d = await this.load();
        if (!d?.party) return;
        const rest = d.party.members.filter(m => m.id !== id);
        d.party = null;
        await this.save();
        this.deliver('party', this.partyView());
        if (rest.length > 1) await this.partyShare({ leader: rest[0].id, members: rest });
    }
    async partyLeave() {
        const d = this.data;
        const party = d.party;
        if (!party) return;
        d.party = null;
        await this.save();
        this.deliver('party', this.partyView());
        for (const m of party.members) if (m.id !== d.id) await this.other(m.id).partyLeft(d.id);
    }

    // ---------- rooms and queue ----------
    room() {
        if (!this.data.room) throw new Fail('not_found');
        return this.env.ROOMS.getByName(this.data.room);
    }
    async leaveRoomAndQueue() {
        const d = this.data;
        if (d.queue) {
            await this.env.QUEUES.getByName('mode' + d.queue).leave(d.id);
            d.queue = null;
        }
        if (d.room) {
            await this.env.ROOMS.getByName(d.room).leave(d.id);
            d.room = null;
        }
        d.live = false;
        await this.save();
    }

    // ---------- the single WebSocket channel ----------
    async handle(ws, t, data, id) {
        const d = this.data;
        const reply = (type, body) => ws.send(JSON.stringify({ v: VERSION, t: type, id, d: body }));
        const friends = async () => reply('friends', await this.friendList());
        switch (t) {
            case 'friend.list':
                return friends();
            case 'friend.add':
                await this.friendAdd(data.id);
                return friends();
            case 'friend.accept':
                await this.friendAccept(data.id);
                return friends();
            case 'friend.reject':
            case 'friend.remove':
                await this.drop(data.id, false);
                return friends();
            case 'block':
                await this.drop(data.id, true);
                return friends();
            case 'unblock':
                if (d.links[data.id] === 'blocked') delete d.links[data.id];
                await this.save();
                return friends();
            case 'report':
                if (!isId(data.id) || !['cheat', 'abuse', 'name'].includes(data.reason)) throw new Fail('not_found');
                await this.ctx.storage.put('report:' + Date.now(), { about: data.id, reason: data.reason, match: String(data.match || '').slice(0, 40) });
                return reply('report', { ok: true });
            case 'challenge.send':
                return this.challengeSend(data.id);
            case 'challenge.accept':
            case 'challenge.decline': {
                if (d.invite?.from !== data.from) throw new Fail('expired');
                d.invite = null;
                await this.save();
                const code = await this.other(data.from).challengeAnswer(d.id, t === 'challenge.accept');
                if (code) reply('match.found', { code, mode: 1, host: data.from, order: [data.from, d.id], auto: true });
                return;
            }
            case 'party.invite': {
                if (d.links[data.id] !== 'friend') throw new Fail('blocked');
                if (!(await this.other(data.id).partyInvitedBy(d.id, d.name))) throw new Fail('not_found');
                return;
            }
            case 'party.join': {
                if (d.partyInvite !== data.leader) throw new Fail('expired');
                d.partyInvite = null;
                await this.save();
                await this.other(data.leader).partyAccept(this.member());
                return;
            }
            case 'party.ready': {
                if (!d.party) throw new Fail('not_found');
                const members = d.party.members.map(m => (m.id === d.id ? { ...m, ready: !!data.ready } : m));
                return this.partyShare({ leader: d.party.leader, members });
            }
            case 'party.leave':
                return this.partyLeave();
            case 'queue.join': {
                if (!isMode(data.mode)) throw new Fail('not_found');
                const party = d.party;
                if (party && party.leader !== d.id) throw new Fail('blocked');
                if (party && (data.mode !== 2 || party.members.length > capOf(data.mode))) throw new Fail('room_full');
                const members = party ? party.members : [this.member()];
                const blocked = [];
                for (const m of members) blocked.push(...(m.id === d.id ? await this.blockedList() : await this.other(m.id).blockedList()));
                await this.leaveRoomAndQueue();
                d.queue = data.mode;
                await this.save();
                return this.env.QUEUES.getByName('mode' + data.mode).join({
                    mode: data.mode,
                    leader: d.id,
                    members: members.map(m => ({ id: m.id, name: m.name, rank: m.rank })),
                    blocked
                });
            }
            case 'queue.fillBots':
                if (!d.queue) throw new Fail('not_found');
                if (!(await this.env.QUEUES.getByName('mode' + d.queue).fillBots(d.id))) throw new Fail('not_found');
                d.queue = null;
                return this.save();
            case 'queue.leave':
                if (d.queue) await this.env.QUEUES.getByName('mode' + d.queue).leave(d.id);
                d.queue = null;
                return this.save();
            case 'room.create': {
                if (!isMode(data.mode)) throw new Fail('not_found');
                await this.leaveRoomAndQueue();
                const code = await newCodeRoom(this.env, { mode: data.mode, members: [{ id: d.id, name: d.name }], host: d.id });
                await this.setRoom(code);
                return reply('room', await this.env.ROOMS.getByName(code).view(d.id));
            }
            case 'room.join': {
                if (!isCode(data.code)) throw new Fail('not_found');
                if (!(await this.env.LIMITS.getByName('join:' + d.id).hit(10, 60000))) throw new Fail('rate_limited');
                if (d.room && d.room !== data.code) await this.leaveRoomAndQueue();
                const view = await this.env.ROOMS.getByName(data.code).join(d.id, d.name);
                if (view.error) throw new Fail(view.error);
                await this.setRoom(data.code);
                d.queue = null;
                return reply('room', view);
            }
            case 'room.leave':
                await this.leaveRoomAndQueue();
                return this.announce();
            case 'room.slot':
                return this.room().slot(d.id, data.slot);
            case 'room.config':
                return this.room().config(d.id, data);
            case 'room.start':
                return this.room().start(d.id);
            case 'room.end':
                return this.room().end(d.id);
            case 'signal':
                if (!d.room) return;
                return this.room().signal(d.id, data.to, data.body);
            case 'result':
                return this.room().result(d.id, data);
            default:
                throw new Fail('not_found');
        }
    }
    async webSocketMessage(ws, raw) {
        let m;
        try {
            if (typeof raw !== 'string' || raw.length > MAX_MESSAGE) return ws.close(4009, 'too big');
            m = JSON.parse(raw);
        } catch {
            return;
        }
        if (!m || typeof m.t !== 'string') return;
        const fail = code => ws.send(JSON.stringify({ v: VERSION, t: 'error', id: m.id, d: { code, text: ERRORS[code] || code } }));
        const att = ws.deserializeAttachment() || {};
        try {
            if (m.v !== VERSION) return fail('version_mismatch');
            const d = await this.load();
            if (!att.authed) {
                if (m.t !== 'auth' || !(await this.check(m.d?.key))) {
                    fail('unauthorized');
                    return ws.close(4001, 'unauthorized');
                }
                ws.serializeAttachment({ authed: true });
                ws.send(JSON.stringify({ v: VERSION, t: 'ready', id: m.id, d: await this.me() }));
                if (d.room) {
                    const view = await this.env.ROOMS.getByName(d.room).reconnect(d.id);
                    if (view) ws.send(JSON.stringify({ v: VERSION, t: 'room', d: view }));
                    else await this.setRoom(null);
                }
                return this.announce();
            }
            await this.handle(ws, m.t, m.d && typeof m.d === 'object' ? m.d : {}, m.id);
        } catch (e) {
            if (e instanceof Fail) return fail(e.code);
            throw e;
        }
    }
    async webSocketClose(ws) {
        ws.serializeAttachment({ authed: false });
        const d = await this.load();
        if (!d || this.online()) return;
        if (d.queue) {
            await this.env.QUEUES.getByName('mode' + d.queue).leave(d.id);
            d.queue = null;
        }
        if (d.party) await this.partyLeave();
        if (d.room) await this.env.ROOMS.getByName(d.room).disconnected(d.id);
        await this.save();
        await this.announce();
    }
}
