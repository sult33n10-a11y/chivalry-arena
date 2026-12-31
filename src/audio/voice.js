import { iceServers } from '../net/server/room.js';
import { $, store } from '../core/storage.js';
import { sfx } from './sfx.js';
import { net, peerName } from '../net/common.js';
import { dec8, utf8 } from '../net/mqtt.js';
import { dc } from '../net/rtc.js';
import { SELF_ID } from '../net/transport.js';
import { isBotId } from '../net/drop.js';
import { popup } from '../ui/hud.js';

export let STUN, voice, voiceRoute;

const LABEL = {
    off: 'الميكروفون مغلق',
    asking: 'بانتظار إذن الميكروفون',
    on: 'الميكروفون يعمل',
    denied: 'الميكروفون مرفوض'
};
let prefs = { vol: {}, muted: [], all: false },
    listed = '';
const savePrefs = () => store.set('voice', JSON.stringify(prefs));
const levelOf = id => (prefs.all || prefs.muted.includes(id) ? 0 : (prefs.vol[id] ?? 1));

export function updateVoiceUI() {
    const mic = $('mic');
    if (!mic) return;
    mic.classList.toggle('hidden', !(net.live && voice.up));
    mic.dataset.state = voice.state;
    mic.setAttribute('aria-label', LABEL[voice.state]);
    mic.setAttribute('aria-pressed', voice.on);
    listVoices();
}
// mute and volume for each player, in the match menu
function listVoices() {
    const ids = voice.up ? [...voice.pcs.keys()] : [];
    const key = JSON.stringify([ids, prefs]);
    if (key === listed) return;
    listed = key;
    $('voice-people').classList.toggle('hidden', !ids.length);
    const row = (id, text) => {
        const d = document.createElement('div'),
            name = document.createElement('span'),
            mute = document.createElement('button'),
            vol = document.createElement('input');
        d.className = 'row';
        name.textContent = text;
        mute.textContent = prefs.muted.includes(id) ? 'مكتوم' : 'كتم';
        mute.addEventListener('click', () => {
            prefs.muted = prefs.muted.includes(id) ? prefs.muted.filter(x => x !== id) : [...prefs.muted, id].slice(-200);
            applyLevels();
        });
        vol.type = 'range';
        vol.max = 100;
        vol.value = Math.round((prefs.vol[id] ?? 1) * 100);
        vol.setAttribute('aria-label', 'مستوى صوت ' + text);
        vol.addEventListener('change', () => {
            prefs.vol[id] = vol.value / 100;
            applyLevels();
        });
        d.append(name, mute, vol);
        return d;
    };
    const all = document.createElement('button');
    all.textContent = prefs.all ? 'الجميع مكتوم' : 'كتم الجميع';
    all.addEventListener('click', () => {
        prefs.all = !prefs.all;
        applyLevels();
    });
    $('voice-people').replaceChildren(all, ...ids.map(id => row(id, peerName(id))));
}
function applyLevels() {
    savePrefs();
    for (const [id, el] of voice.els) el.volume = levelOf(id);
    listVoices();
}
// in 2v2 the voice never goes to the other team
function teammate(id) {
    const r = net.roster;
    if (!r || r.mode !== 2) return true;
    return r.slots.indexOf(id) % 2 === r.slots.indexOf(net.me) % 2;
}

export function setup1() {
    // ---------- صوت مباشر عبر WebRTC (mesh فوق إشارات MQTT) ----------
    STUN = ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'];
    voice = {
        pcs: new Map(),
        els: new Map(),
        chain: new Map(),
        mic: null,
        meters: new Map(),
        on: false,
        up: false,
        state: 'off',
        wanted: false, // the choice is kept between matches, never between visits
        ready: false,
        sig(id, msg) {
            if (net.room) {
                msg = Object.assign({ to: id }, msg);
                net.room.publishVoice(utf8(JSON.stringify(msg)));
            }
        },
        async micUp() {
            if (this.mic) return true;
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;
            try {
                this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
                return true;
            } catch (e) {
                return false;
            }
        },
        // صاحب المعرّف الأصغر وحده يرسل العروض، فلا يحدث تصادم بين عرضين
        offers(id) {
            return SELF_ID < id;
        },
        audioOf(pc) {
            return pc.getTransceivers().find(t => t.receiver.track.kind === 'audio');
        },
        sendMic(pc) {
            const tr = this.audioOf(pc);
            const id = [...this.pcs].find(([, p]) => p === pc)?.[0];
            const track = this.on && this.mic && teammate(id) ? this.mic.getAudioTracks()[0] : null;
            if (tr) tr.sender.replaceTrack(track).catch(() => {});
        },
        makePc(id, sid) {
            const pc = new RTCPeerConnection({ iceServers: iceServers || [{ urls: STUN }] });
            pc._sid = sid;
            pc._born = performance.now();
            pc._ice = [];
            this.pcs.set(id, pc);
            dc.attach(id, pc);
            pc.onicecandidate = e => {
                if (e.candidate) this.sig(id, { s: pc._sid, ice: e.candidate });
            };
            pc.ontrack = e => this.playRemote(id, (e.streams && e.streams[0]) || new MediaStream([e.track]));
            pc.onconnectionstatechange = () => {
                if (pc.connectionState === 'failed' && this.pcs.get(id) === pc) this.drop(id);
            };
            // a short drop: ask ICE to find a new path before giving up on the peer
            pc.oniceconnectionstatechange = () => {
                const state = pc.iceConnectionState;
                if ((state === 'disconnected' || state === 'failed') && this.pcs.get(id) === pc) this.restart(id, pc);
                if (state === 'connected' || state === 'completed') pc._restarting = false;
            };
            return pc;
        },
        restart(id, pc) {
            if (pc._restarting || !this.offers(id)) return;
            pc._restarting = true;
            pc.createOffer({ iceRestart: true })
                .then(o => pc.setLocalDescription(o))
                .then(() => this.sig(id, { s: pc._sid, sdp: pc.localDescription }))
                .catch(() => {
                    pc._restarting = false;
                });
        },
        // عنصر صوت عادي: يعمل معه إلغاء الصدى في كروم
        playRemote(id, st) {
            let el = this.els.get(id);
            if (!el) {
                el = new Audio();
                el.autoplay = true;
                this.els.set(id, el);
            }
            el.srcObject = st;
            el.volume = levelOf(id);
            this.meter(id, st);
            el.play().catch(() => addEventListener('pointerdown', () => el.play().catch(() => {}), { once: true }));
        },
        drop(id) {
            const pc = this.pcs.get(id);
            if (pc) {
                this.pcs.delete(id);
                try {
                    pc.close();
                } catch (e) {}
            }
            const el = this.els.get(id);
            if (el) {
                el.pause();
                el.srcObject = null;
                this.els.delete(id);
            }
            this.meters.delete(id);
            dc.drop(id);
        },
        // who is talking, from the sound that actually arrives
        meter(id, stream) {
            if (!sfx.ctx) return;
            try {
                const an = sfx.ctx.createAnalyser();
                an.fftSize = 256;
                sfx.ctx.createMediaStreamSource(stream).connect(an);
                this.meters.set(id, an);
            } catch {
                /* no meter for this stream */
            }
        },
        talking() {
            const buf = new Uint8Array(256);
            return [...this.meters]
                .filter(([, an]) => {
                    an.getByteTimeDomainData(buf);
                    return buf.some(v => Math.abs(v - 128) > 8);
                })
                .map(([id]) => id);
        },
        release() {
            this.on = false;
            this.meters.delete('me');
            if (this.mic) {
                this.mic.getTracks().forEach(t => t.stop());
                this.mic = null;
            }
            for (const pc of this.pcs.values()) this.sendMic(pc);
        },
        handle(id, msg) {
            const next = (this.chain.get(id) || Promise.resolve()).then(() => this.signal(id, msg)).catch(() => {});
            this.chain.set(id, next);
        },
        async signal(id, msg) {
            if (!this.up || !msg.s) return;
            let pc = this.pcs.get(id);
            if (!this.offers(id) && msg.sdp && msg.sdp.type === 'offer') {
                let early = [];
                if (pc && pc._sid !== msg.s) {
                    if (pc._sid && pc.remoteDescription) {
                        this.drop(id);
                        pc = null;
                    } else {
                        early = pc._ice;
                        pc._ice = [];
                    }
                }
                if (!pc) pc = this.makePc(id, msg.s);
                pc._sid = msg.s;
                await pc.setRemoteDescription(msg.sdp);
                const tr = this.audioOf(pc);
                if (tr) tr.direction = 'sendrecv';
                this.sendMic(pc);
                await pc.setLocalDescription(await pc.createAnswer());
                this.sig(id, { s: pc._sid, sdp: pc.localDescription });
                for (const c of early.concat(pc._ice)) if (c.s === msg.s) await pc.addIceCandidate(c.ice).catch(() => {});
                pc._ice = [];
                return;
            }
            if (pc && msg.sdp && msg.sdp.type === 'offer' && pc._sid === msg.s && pc.signalingState === 'stable') {
                await pc.setRemoteDescription(msg.sdp);
                await pc.setLocalDescription(await pc.createAnswer());
                this.sig(id, { s: pc._sid, sdp: pc.localDescription });
                return;
            }
            if (!pc) return;
            if (msg.ice) {
                if (pc.remoteDescription && pc._sid === msg.s) await pc.addIceCandidate(msg.ice);
                else pc._ice.push({ s: msg.s, ice: msg.ice });
            } else if (msg.sdp && msg.sdp.type === 'answer' && pc._sid === msg.s && pc.signalingState === 'have-local-offer') {
                await pc.setRemoteDescription(msg.sdp);
                for (const c of pc._ice) if (c.s === msg.s) await pc.addIceCandidate(c.ice).catch(() => {});
                pc._ice = [];
            }
        },
        async turnOn() {
            this.state = 'asking';
            updateVoiceUI();
            let before = 'prompt';
            try {
                before = (await navigator.permissions.query({ name: 'microphone' })).state;
            } catch {
                /* not supported: treated as asking for the first time */
            }
            if (!(await this.micUp())) {
                this.state = 'denied';
                popup('الميكروفون مرفوض: فعّله من إعدادات الموقع في المتصفح', '#fca5a5');
                return updateVoiceUI();
            }
            if (!this.up) {
                this.release();
                this.state = 'off';
                return updateVoiceUI();
            }
            // the first permission only prepares the mic: the next tap starts it
            if (before === 'prompt' && !this.ready) {
                this.ready = true;
                this.release();
                this.state = 'off';
                popup('المايك جاهز، اضغط للتشغيل', '#86efac');
                return updateVoiceUI();
            }
            this.ready = this.wanted = this.on = true;
            this.state = 'on';
            this.meter('me', this.mic);
            for (const pc of this.pcs.values()) this.sendMic(pc);
            updateVoiceUI();
        },
        toggleMic() {
            if (!this.up || this.state === 'asking') return;
            if (!this.on) return this.turnOn();
            this.wanted = false;
            this.release();
            this.state = 'off';
            updateVoiceUI();
        },
        ensure(id) {
            if (!this.up) return;
            const old = this.pcs.get(id);
            if (old) {
                // عرض ضاع أو اتصال لم يكتمل: أعد المحاولة
                if (!this.offers(id) || dc.open(id) || performance.now() - old._born < 6000) return;
                this.drop(id);
            }
            const offer = this.offers(id),
                pc = this.makePc(id, offer ? Math.random().toString(36).slice(2, 10) : '');
            if (!offer) return;
            pc.addTransceiver('audio', { direction: 'sendrecv' });
            this.sendMic(pc);
            pc.createOffer()
                .then(o => pc.setLocalDescription(o))
                .then(() => this.sig(id, { s: pc._sid, sdp: pc.localDescription }))
                .catch(() => {});
        },
        start() {
            // with a server the connections already exist from the room: keep them
            if (net.server && this.up) {
                if (net.live && this.wanted && !this.on) this.turnOn();
                return updateVoiceUI();
            }
            this.stop();
            this.up = true;
            const others = () => ((net.roster && net.roster.slots) || []).filter(id => id && id !== net.me && !isBotId(id));
            others().forEach(id => this.ensure(id));
            // إعادة إنشاء قنوات البيانات/الصوت لأي طرف انقطع اتصاله
            this.talkTimer = setInterval(() => {
                const who = this.talking();
                $('mic').classList.toggle('speaking', who.includes('me'));
                $('speakers').textContent = who
                    .filter(id => id !== 'me' && levelOf(id))
                    .map(id => '🔊 ' + peerName(id))
                    .join(' ');
                listVoices();
            }, 200);
            if (this.wanted && net.live) this.turnOn();
            this.meshTimer = setInterval(() => {
                if (this.up && (net.live || net.server))
                    others().forEach(id => {
                        if (!dc.open(id)) this.ensure(id);
                    });
            }, 1500);
            updateVoiceUI();
        },
        stop() {
            this.up = false;
            if (this.meshTimer) {
                clearInterval(this.meshTimer);
                this.meshTimer = 0;
            }
            clearInterval(this.talkTimer);
            $('speakers').textContent = '';
            for (const id of [...this.pcs.keys()]) this.drop(id);
            this.chain.clear();
            this.release();
            if (this.state !== 'denied') this.state = 'off';
            updateVoiceUI();
        }
    };
    voiceRoute = (id, payload) => {
        let m = {};
        try {
            const t = dec8(payload);
            if (t) m = JSON.parse(t);
        } catch (e) {
            m = {};
        }
        if (m && m.to === net.me) voice.handle(id, m);
    };
    try {
        prefs = { ...prefs, ...JSON.parse(store.get('voice', '{}')) };
    } catch {
        /* keep the defaults */
    }
    // with a server, the devices connect to each other in the room, before the match can start
    setInterval(() => {
        if (net.server && net.room && !voice.up) voice.start();
    }, 500);
    $('mic').addEventListener('click', () => voice.toggleMic());
}
