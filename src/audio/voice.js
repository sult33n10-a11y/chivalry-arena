import { iceServers } from '../net/server/room.js';
import { $ } from '../core/storage.js';
import { net } from '../net/common.js';
import { dec8, utf8 } from '../net/mqtt.js';
import { dc } from '../net/rtc.js';
import { SELF_ID } from '../net/transport.js';
import { popup } from '../ui/hud.js';

export let STUN, voice, voiceRoute;

export function updateVoiceUI() {
    const bar = $('voice-bar');
    if (!bar) return;
    bar.classList.toggle('hidden', !(net.live && voice.up));
    $('voice-toggle').textContent = voice.on ? '🎤 ميكروفون: مفتوح' : '🎤 ميكروفون: مغلق';
    $('voice-toggle').classList.toggle('voice-on', voice.on);
}

export function setup1() {
    // ---------- صوت مباشر عبر WebRTC (mesh فوق إشارات MQTT) ----------
    STUN = ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'];
    voice = {
        pcs: new Map(),
        els: new Map(),
        chain: new Map(),
        mic: null,
        on: false,
        up: false,
        vol: 1,
        setVol(v) {
            this.vol = v;
            for (const el of this.els.values()) el.volume = v;
        },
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
            if (tr) tr.sender.replaceTrack(this.on && this.mic ? this.mic.getAudioTracks()[0] : null).catch(() => {});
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
            return pc;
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
            el.volume = this.vol;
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
            dc.drop(id);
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
        async toggleMic() {
            if (!this.up) return;
            if (this.on) {
                this.on = false;
                for (const pc of this.pcs.values()) this.sendMic(pc);
                if (this.mic) {
                    this.mic.getTracks().forEach(t => t.stop());
                    this.mic = null;
                }
            } else {
                const ok = await this.micUp();
                if (!ok) {
                    popup('تعذر فتح الميكروفون', '#fca5a5');
                    return;
                }
                if (!this.up) {
                    this.mic.getTracks().forEach(t => t.stop());
                    this.mic = null;
                    return;
                }
                this.on = true;
                for (const pc of this.pcs.values()) this.sendMic(pc);
            }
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
            this.stop();
            this.up = true;
            const others = () => ((net.roster && net.roster.slots) || []).filter(id => id && id !== net.me);
            others().forEach(id => this.ensure(id));
            // إعادة إنشاء قنوات البيانات/الصوت لأي طرف انقطع اتصاله
            this.meshTimer = setInterval(() => {
                if (this.up && net.live)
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
            for (const id of [...this.pcs.keys()]) this.drop(id);
            this.chain.clear();
            if (this.mic) {
                this.mic.getTracks().forEach(t => t.stop());
                this.mic = null;
            }
            this.on = false;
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
    $('voice-toggle').addEventListener('click', () => voice.toggleMic());
    $('voice-volume').addEventListener('input', e => voice.setVol(e.target.value / 100));
}
