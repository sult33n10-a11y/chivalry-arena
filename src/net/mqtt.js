import { netTransport } from './transport.js';

export let MQTT_BROKERS, utf8, dec8, mqttLen, mqttStr, MiniMqtt;

export function mqttPacket(type, flags, parts) {
    let len = 0;
    for (const p of parts) len += p.length;
    const head = Uint8Array.from([(type << 4) | flags, ...mqttLen(len)]);
    const out = new Uint8Array(head.length + len);
    out.set(head);
    let o = head.length;
    for (const p of parts) {
        out.set(p, o);
        o += p.length;
    }
    return out;
}

export function setup1() {
    // ---------- عميل MQTT 3.1.1 خفيف فوق WebSocket (بدون تبعيات) ----------
    MQTT_BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
    utf8 = s => new TextEncoder().encode(s);
    dec8 = b => new TextDecoder().decode(b);
    mqttLen = n => {
        const o = [];
        do {
            let d = n % 128;
            n = Math.floor(n / 128);
            if (n) d |= 0x80;
            o.push(d);
        } while (n);
        return o;
    };
    mqttStr = s => {
        const b = utf8(s);
        return Uint8Array.from([b.length >> 8, b.length & 255, ...b]);
    };
    MiniMqtt = class MiniMqtt {
        constructor(urls) {
            this.urls = urls;
            this.ws = null;
            this.ok = false;
            this.attempt = 0;
            this.pend = [];
            this.subs = new Map();
            this.msgCb = null;
            this.connCb = null;
            this.idx = 0;
            this.pktId = 0;
            this.everOn = false;
            this.cxTimer = 0;
        }
        onMessage(cb) {
            this.msgCb = cb;
        }
        onStatus(cb) {
            this.connCb = cb;
        }
        connect() {
            return new Promise((res, rej) => {
                if (this.ok) return res();
                this.pend.push([res, rej]);
                if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
                this._open();
            });
        }
        _open() {
            const url = this.urls[this.idx % this.urls.length];
            let ws;
            try {
                ws = new WebSocket(url, 'mqtt');
            } catch (e) {
                this.idx++;
                return this._retry();
            }
            this.ws = ws;
            ws.binaryType = 'arraybuffer';
            clearTimeout(this.cxTimer);
            ws.onopen = () => {
                const id = 'cva' + Math.random().toString(16).slice(2, 14);
                ws.send(mqttPacket(1, 0, [mqttStr('MQTT'), Uint8Array.of(4, 2), Uint8Array.of(0, 60), mqttStr(id)]));
                this.cxTimer = setTimeout(() => {
                    if (!this.ok && this.ws === ws) {
                        try {
                            ws.close();
                        } catch (e) {}
                    }
                }, 12000);
            };
            ws.onmessage = ev => this._read(ev.data);
            ws.onclose = () => {
                clearTimeout(this.cxTimer);
                if (this.ok || this.everOn) {
                    this.ok = false;
                    this.everOn = false;
                    if (this.connCb) this.connCb('off');
                    this._retry();
                } else {
                    this.idx++;
                    this._retry();
                }
            };
            ws.onerror = () => {};
        }
        _read(data) {
            const b = new Uint8Array(data);
            let off = 0;
            while (off < b.length) {
                const type = b[off] >> 4;
                let i = off + 1,
                    rl = 0,
                    mult = 1;
                while (true) {
                    const d = b[i++];
                    rl += (d & 127) * mult;
                    if (!(d & 128)) break;
                    mult *= 128;
                }
                const end = i + rl;
                if (type === 2) {
                    // CONNACK
                    if (b[i + 1] === 0) {
                        clearTimeout(this.cxTimer);
                        this.ok = true;
                        this.everOn = true;
                        this.attempt = 0;
                        if (this.connCb) this.connCb('on');
                        for (const [f, r] of this.subs) {
                            this._sendSub(f);
                            r();
                        }
                        const q = this.pend;
                        this.pend = [];
                        q.forEach(([r]) => r());
                    } else {
                        this.idx++;
                        this._retry();
                    }
                } else if (type === 3) {
                    // PUBLISH
                    const tl = (b[i] << 8) | b[i + 1];
                    i += 2;
                    const topic = dec8(b.slice(i, i + tl));
                    i += tl;
                    const payload = b.slice(i, i + end - i);
                    if (this.msgCb) this.msgCb(topic, payload);
                }
                off = end;
            }
        }
        _pid() {
            this.pktId = (this.pktId % 65535) + 1;
            return Uint8Array.of(this.pktId >> 8, this.pktId & 255);
        }
        _sendSub(filter) {
            this.ws.send(mqttPacket(8, 2, [this._pid(), mqttStr(filter), Uint8Array.of(0)]));
        }
        subscribe(filter) {
            return new Promise(res => {
                this.subs.set(filter, res);
                if (this.ok) {
                    this._sendSub(filter);
                    res();
                }
            });
        }
        publish(topic, payload) {
            if (!this.ok) return;
            this.ws.send(mqttPacket(3, 0, [mqttStr(topic), payload]));
        }
        _retry() {
            const d = Math.min(15000, 800 * Math.pow(1.7, this.attempt++));
            setTimeout(() => {
                if (!this.ok && (!this.ws || this.ws.readyState === 3)) this._open();
            }, d);
        }
    };
    setInterval(() => {
        if (netTransport.client && netTransport.client.ok) netTransport.client.ws.send(mqttPacket(12, 0, []));
    }, 20000);
}
