import { clamp } from '../core/math.js';
import { $, store } from '../core/storage.js';
import { dc } from './rtc.js';

export let ST, AT, KINDS, PHASES, num, cleanName, net, netPeers, otherPeers, allOpen, peerById, peerName, send, netMsg, NET_ERR, netFail;

export function setup1() {
    // ============================================================
    // 12. اللعب أونلاين (غرف claude.ai المباشرة)
    // كل جهاز يحاكي فرسانه هو ويحسم الضربات الواقعة عليهم، فيبقى توقيت الصد عادلاً رغم التأخير.
    // المضيف يدير الجولات والفرسان الآليين. الخانات: 0 و2 الفريق الأول، 1 و3 الفريق الثاني.
    // ============================================================
    ST = ['idle', 'windup', 'active', 'recover', 'parry', 'parryEnd', 'dash', 'hit', 'stun', 'dead', 'heal', 'crouch'];
    AT = [null, 'overhead', 'left', 'right', 'thrust'];
    KINDS = ['hit', 'guard', 'perfect', 'counter', 'armor', 'clash', 'dodge', 'crush'];
    PHASES = ['intro', 'fight', 'end', 'over'];
    num = (v, a, b, d = 0) => (Number.isFinite(v) ? clamp(v, a, b) : d);
    cleanName = s =>
        String(s == null ? '' : s)
            .replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
            .trim()
            .slice(0, 14);
    net = {
        api: null,
        room: null,
        code: '',
        me: '',
        name: cleanName(store.get('name', '')),
        roster: null,
        live: false,
        side: 0,
        slot: -1,
        joinedAt: 0,
        seen: {},
        evOut: [],
        evId: 0,
        evIn: {},
        haOut: [],
        haId: 0,
        haIn: {},
        haOff: {},
        dcEv: 0,
        dcHa: 0,
        kSig: '',
        tick: 0,
        sendT: 0,
        rs: 0,
        match: 0,
        unsub: [],
        want: null,
        win: null,
        tie: 0,
        forfeit: false,
        random: false,
        server: false,
        homeMode: 1,
        preOrder: [],
        ffaCd: 0,
        ffaCdT: 0,
        ffaN: 0,
        creating: false,
        lost: {},
        hold: null,
        holdUsed: {},
        get host() {
            return !!this.roster && this.roster.h === this.me;
        }
    };
    netPeers = () => (net.room ? net.room.peers().filter(p => p.kind === 'viewer') : []);
    otherPeers = () => netPeers().filter(p => p.peer !== net.me);
    // بدون اللاعب نفسه: لا قناة له
    allOpen = () => otherPeers().every(p => dc.open(p.peer));
    peerById = id => netPeers().find(p => p.peer === id);
    peerName = id => {
        const p = peerById(id);
        return (p && cleanName(p.presence.name)) || 'فارس';
    };
    send = o => {
        if (net.room) net.room.presence(o).catch(() => {});
    };
    netMsg = t => {
        $('net-msg').textContent = t || '';
    };
    NET_ERR = {
        not_granted: 'تعذر الاتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى.',
        not_permitted: 'لا يمكن الاتصال حالياً.',
        limit_reached: 'الخدمة مزدحمة الآن. حاول بعد قليل.',
        revoked: 'أُلغي الاتصال.'
    };
    netFail = e => netMsg(NET_ERR[e && e.code] || 'تعذر الاتصال. تحقق من الإنترنت وحاول مرة أخرى.');
}
