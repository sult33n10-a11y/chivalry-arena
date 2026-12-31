// The room interface the game already uses (the same shape as the broker room), over the server.
// Combat data is never sent through the server: it goes on the WebRTC channels.
import { api, on, request, sendServer } from './client.js';
import { dec8, utf8 } from '../mqtt.js';

const COMBAT = new Set(['k', 'ev', 'ha', 'g', 'rs', 'n']);
export let iceServers = null;

export class ServerRoom {
    constructor(selfId) {
        this.selfId = selfId;
        this.code = '';
        this.view = null;
        this.state = {};
        this.peerMap = new Map();
        this.cb = null;
        this.voiceCb = null;
        this.dirty = false;
        this.offs = [on('room', v => this.onView(v)), on('signal', d => this.onSignal(d)), on('closed', () => this.err?.({ code: 'offline' }))];
    }
    async enter(create, mode, code) {
        const view = await request('room', () => (create ? sendServer('room.create', { mode }) : sendServer('room.join', { code })));
        this.code = view.code;
        this.onView(view);
        api('POST', '/v1/ice')
            .then(d => (iceServers = d.iceServers))
            .catch(() => {});
        // the roster logic expects to keep hearing from present players
        this.timer = setInterval(() => {
            if (this.dirty) {
                this.dirty = false;
                sendServer('signal', { body: { p: this.state } });
            }
            this.emit([], [...this.peerMap.values()], []);
        }, 500);
        return this;
    }
    onView(view) {
        if (!view || (this.code && view.code !== this.code)) return;
        this.view = view;
        const present = new Set(view.members.filter(m => !m.lost && m.id !== this.selfId).map(m => m.id));
        const joined = [],
            left = [];
        for (const m of view.members)
            if (present.has(m.id) && !this.peerMap.has(m.id)) {
                const p = { peer: m.id, kind: 'viewer', sameTab: false, presence: { name: m.name } };
                this.peerMap.set(m.id, p);
                joined.push(p);
                this.dirty = true; // a newcomer needs our state
            }
        for (const id of [...this.peerMap.keys()])
            if (!present.has(id)) {
                this.peerMap.delete(id);
                left.push(id);
            }
        this.emit(joined, [], left);
    }
    onSignal({ from, body }) {
        if (body?.v !== undefined) return this.voiceCb?.(from, utf8(body.v));
        const p = this.peerMap.get(from);
        if (!p || !body?.p) return;
        p.presence = { ...p.presence, ...body.p };
        this.emit([], [p], []);
    }
    emit(joined, updated, left) {
        this.cb?.({ peers: this.peers(), joined, updated, left });
    }
    peers() {
        return [{ peer: this.selfId, kind: 'viewer', sameTab: true, presence: this.state }, ...this.peerMap.values()];
    }
    onPeers(cb, err) {
        this.cb = cb;
        this.err = err;
        queueMicrotask(() => this.emit([...this.peerMap.values()], [], []));
        return () => (this.cb = null);
    }
    onVoice(cb) {
        this.voiceCb = cb;
        return () => (this.voiceCb = null);
    }
    publishVoice(payload) {
        const v = dec8(payload);
        sendServer('signal', { to: JSON.parse(v).to, body: { v } });
    }
    presence(o) {
        let changed = false;
        for (const [k, v] of Object.entries(o || {}))
            if (!COMBAT.has(k)) {
                this.state[k] = v;
                changed = true;
            }
        if (changed) this.dirty = true;
        return Promise.resolve();
    }
    publish() {
        sendServer('signal', { body: { p: this.state } });
    }
    leave() {
        clearInterval(this.timer);
        this.offs.forEach(f => f());
        sendServer('room.leave');
        return Promise.resolve();
    }
}
