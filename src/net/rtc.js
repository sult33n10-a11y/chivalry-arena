import { clamp } from '../core/math.js';
import { net } from './common.js';
import { breakVoxel } from '../combat/physics.js';
import { voxelBlocks } from '../scene/arena.js';
import { dec8, utf8 } from './mqtt.js';
import { applyKnight, dcApplyPos, readAttemptsList, readEventsList, readRound } from './sync.js';
import { NS, SELF_ID, netTransport } from './transport.js';

export let dc, ping, latency;

export function setup1() {
    // ---------- قنوات بيانات WebRTC (مواقع غير موثوقة، أحداث موثوقة) ----------
    dc = {
        chs: new Map(),
        get(id) {
            let c = this.chs.get(id);
            if (!c) {
                c = { posSend: null, evSend: null, posRecv: null, evRecv: null, posOpen: false, evOpen: false, lastSeq: 0 };
                this.chs.set(id, c);
            }
            return c;
        },
        open(id) {
            const c = this.chs.get(id);
            return !!(c && c.posOpen && c.evOpen);
        },
        attach(id, pc) {
            const c = this.get(id);
            try {
                c.posSend = pc.createDataChannel('pos', { ordered: false, maxRetransmits: 0 });
            } catch (e) {}
            try {
                c.evSend = pc.createDataChannel('ev', { ordered: true });
            } catch (e) {}
            if (c.posSend) {
                c.posSend.binaryType = 'arraybuffer';
                c.posSend.onopen = () => {
                    c.posOpen = true;
                };
                c.posSend.onclose = () => {
                    c.posOpen = false;
                };
            }
            if (c.evSend) {
                c.evSend.onopen = () => {
                    c.evOpen = true;
                };
                c.evSend.onclose = () => {
                    c.evOpen = false;
                };
            }
            pc.ondatachannel = e => {
                const ch = e.channel;
                if (ch.label === 'pos') {
                    ch.binaryType = 'arraybuffer';
                    c.posRecv = ch;
                    ch.onmessage = ev => dc.onPos(id, ev.data);
                } else if (ch.label === 'ev') {
                    c.evRecv = ch;
                    ch.onmessage = ev => dc.onEv(id, ev.data);
                }
            };
        },
        drop(id) {
            this.chs.delete(id);
        },
        sendPos(id, buf) {
            const c = this.chs.get(id);
            if (c && c.posSend && c.posOpen) {
                try {
                    c.posSend.send(buf);
                } catch (e) {}
            }
        },
        sendEv(id, obj) {
            const c = this.chs.get(id);
            if (c && c.evSend && c.evOpen) {
                try {
                    c.evSend.send(JSON.stringify(obj));
                } catch (e) {}
            }
        },
        onPos(id, data) {
            if (!net.live) return;
            let b;
            try {
                b = new Uint8Array(data);
            } catch (e) {
                return;
            }
            if (b.length < 14) return;
            const c = this.chs.get(id);
            const seq = (b[0] << 8) | b[1];
            if (!c) return;
            const d = (seq - c.lastSeq) & 0xffff;
            if (c.got && (d === 0 || d > 0x8000)) return;
            c.got = true;
            c.lastSeq = seq;
            const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
            latency.push(id, dcApplyPos, [
                id,
                {
                    fid: b[2],
                    x: clamp(v.getInt16(3) / 100, -14, 14),
                    z: clamp(v.getInt16(5) / 100, -14, 14),
                    yaw: v.getInt16(7) / 1000,
                    vx: ((b[9] << 24) >> 24) / 9,
                    vz: ((b[10] << 24) >> 24) / 9,
                    hp: clamp(b[11], 0, 100),
                    stam: clamp(b[12], 0, 100),
                    alive: b[13]
                }
            ]);
        },
        onEv(id, data) {
            if (!net.live) return;
            let m = null;
            try {
                m = typeof data === 'string' ? JSON.parse(data) : JSON.parse(dec8(data) || '');
            } catch (e) {
                return;
            }
            if (!m) return;
            if (m.p !== undefined) {
                dc.sendEv(id, { o: m.p });
                return;
            }
            if (m.o !== undefined) {
                ping.onPong(id, m.o);
                return;
            }
            if (m.b !== undefined) {
                const block = voxelBlocks.find(v => v.userData.id === m.b);
                if (block) breakVoxel(block);
                return;
            }
            if (Array.isArray(m.k)) for (const a of m.k.slice(0, 1)) latency.push(id, applyKnight, [id, a]);
            if (m.g && net.roster) readRound({ peer: id, presence: { g: m.g } });
            if (Array.isArray(m.e)) readEventsList(id, m.e, net.rs);
            if (Array.isArray(m.h)) readAttemptsList(id, m.h, net.rs);
        }
    };

    // ---------- قياس زمن الرحلة (Ping) وتوازن التأخير ----------
    ping = {
        rtt: new Map(),
        pend: new Map(),
        seen: new Map(),
        seq: 0,
        timer: 0,
        req(peer) {
            if (!net.room) return;
            const q = ++this.seq,
                t = performance.now();
            this.pend.set(q, { peer, t });
            // a probe with no answer in 3 s counts as lost
            for (const [k, p] of this.pend)
                if (t - p.t > 3000) {
                    this.pend.delete(k);
                    this.mark(p.peer, false);
                }
            if (dc.open(peer)) dc.sendEv(peer, { p: q });
            else if (netTransport.client && netTransport.client.ok)
                netTransport.client.publish(NS + '/' + net.code + '/s/' + SELF_ID, utf8(JSON.stringify({ q, to: peer, t })));
        },
        onMsg(from, payload) {
            let o = null;
            try {
                o = JSON.parse(dec8(payload) || '');
            } catch (e) {
                o = null;
            }
            if (!o) return;
            if (o.resp) this.onPong(from, o.q);
            else if (o.to === SELF_ID && netTransport.client && netTransport.client.ok)
                netTransport.client.publish(NS + '/' + net.code + '/s/' + SELF_ID, utf8(JSON.stringify({ q: o.q, from: SELF_ID, resp: 1 })));
        },
        onPong(from, q) {
            const p = this.pend.get(q);
            if (!p || p.peer !== from) return;
            this.rtt.set(from, Math.max(1, Math.round(performance.now() - p.t)));
            this.pend.delete(q);
            this.mark(from, true);
        },
        mark(peer, ok) {
            const list = [...(this.seen.get(peer) || []), ok].slice(-15);
            this.seen.set(peer, list);
        },
        loss(peer) {
            const list = this.seen.get(peer) || [];
            return list.length ? Math.round((list.filter(x => !x).length / list.length) * 100) : 0;
        },
        start() {
            this.stop();
            this.timer = setInterval(() => {
                const slots = (net.roster && net.roster.slots) || [];
                for (const id of slots) if (id && id !== net.me) this.req(id);
            }, 2000);
        },
        stop() {
            if (this.timer) clearInterval(this.timer);
            this.timer = 0;
            this.rtt.clear();
            this.pend.clear();
            this.seen.clear();
        },
        get(id) {
            return this.rtt.get(id) || 0;
        }
    };
    // توازن التأخير: تأخير اللاعب الأسرع ليقترب من الأبطأ (بسقف 100ms)
    latency = {
        queue: new Map(),
        delay(id) {
            const slots = (net.roster && net.roster.slots) || [];
            let mx = 0;
            for (const x of slots) if (x && x !== net.me) mx = Math.max(mx, ping.get(x));
            return clamp(mx - ping.get(id), 0, 100);
        },
        push(peer, fn, arg) {
            const d = this.delay(peer),
                q = this.queue.get(peer) || [];
            if (d <= 0 && !q.length) {
                fn(arg);
                return;
            }
            const last = q.length ? q[q.length - 1].t : 0;
            q.push({ t: Math.max(performance.now() + d, last), fn, arg });
            this.queue.set(peer, q);
        },
        flush() {
            const now = performance.now();
            for (const [peer, q] of [...this.queue]) {
                const keep = [];
                for (const it of q) {
                    if (it.t <= now) it.fn(it.arg);
                    else keep.push(it);
                }
                if (keep.length) this.queue.set(peer, keep);
                else this.queue.delete(peer);
            }
        }
    };
}
