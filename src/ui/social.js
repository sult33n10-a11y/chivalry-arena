// Account, friends, party and invitations. Shown only when a server is configured.
import { $ } from '../core/storage.js';
import { leaveRoom, connectServer, mmStart } from '../net/lobby.js';
import { net } from '../net/common.js';
import { account, api, connect, enabled, on, recover, reissue, remove, sendServer } from '../net/server/client.js';
import { copyText, showRecovery } from './account.js';

const STATE = { online: 'متصل', room: 'في غرفة', match: 'في مباراة', offline: 'غير متصل' };
let party = { leader: null, members: [] },
    invite = null,
    inviteTimer = 0;

const say = text => ($('social-msg').textContent = text || '');
const typedId = id => $(id).value.toUpperCase().replace(/\s/g, '');

function button(text, run) {
    const b = document.createElement('button');
    b.textContent = text;
    b.addEventListener('click', run);
    return b;
}
// names come from other players: only ever written as text
function line(text, ...buttons) {
    const d = document.createElement('div'),
        s = document.createElement('span');
    d.className = 'row';
    s.textContent = text;
    d.append(s, ...buttons);
    return d;
}
function ask(text, run) {
    if (window.confirm(text)) run();
}
function report(id) {
    const reasons = { cheat: 'غش', abuse: 'إساءة', name: 'اسم مسيء' };
    const row = line('سبب الإبلاغ:', ...Object.entries(reasons).map(([reason, text]) => button(text, () => sendServer('report', { id, reason }))));
    $('friend-list').prepend(row);
}
function showFriends({ friends = [], incoming = [], sent = [], blocked = [] }) {
    const rows = [
        ...incoming.map(f =>
            line(
                `${f.name || f.id} يريد إضافتك`,
                button('قبول', () => sendServer('friend.accept', { id: f.id })),
                button('رفض', () => sendServer('friend.reject', { id: f.id })),
                button('حظر', () => sendServer('block', { id: f.id }))
            )
        ),
        ...friends.map(f =>
            line(
                `${f.name || f.id} — ${STATE[f.state] || STATE.offline}`,
                ...(f.state === 'offline'
                    ? []
                    : [button('تحدَّه', () => challenge(f.id)), button('ادعُه لفريقك', () => sendServer('party.invite', { id: f.id }))]),
                button('إزالة', () => ask('إزالة الصديق؟', () => sendServer('friend.remove', { id: f.id }))),
                button('حظر', () => ask('حظر اللاعب؟', () => sendServer('block', { id: f.id }))),
                button('إبلاغ', () => report(f.id))
            )
        ),
        ...sent.map(f =>
            line(
                `${f.id} — بانتظار القبول`,
                button('إلغاء', () => sendServer('friend.remove', { id: f.id }))
            )
        ),
        ...blocked.map(f =>
            line(
                `${f.id} — محظور`,
                button('رفع الحظر', () => sendServer('unblock', { id: f.id }))
            )
        )
    ];
    $('friend-list').replaceChildren(...(rows.length ? rows : [line('لا يوجد أصدقاء بعد.')]));
}
function showParty() {
    const mine = party.members.find(m => m.id === account?.id),
        inParty = party.members.length > 1;
    $('party-list').replaceChildren(
        ...(inParty
            ? party.members.map(m => line(`${m.name} · رتبة ${m.rank}${m.id === party.leader ? ' · القائد' : ''} · ${m.ready ? 'جاهز' : 'غير جاهز'}`))
            : [line('ادعُ صديقاً من القائمة.')])
    );
    $('party-ready').classList.toggle('hidden', !inParty);
    $('party-leave').classList.toggle('hidden', !inParty);
    $('party-ready').textContent = mine?.ready ? 'لست جاهزاً' : 'جاهز';
    $('party-search').classList.toggle('hidden', !inParty || party.leader !== account?.id || !party.members.every(m => m.ready));
}
function challenge(id) {
    sendServer('challenge.send', { id });
    say('أُرسل التحدي، ينتهي بعد دقيقة.');
}
function hideInvite() {
    clearInterval(inviteTimer);
    invite = null;
    $('invite').classList.add('hidden');
}
function showInvite(text, expires, yes, no) {
    hideInvite();
    invite = { yes, no };
    const tick = () => {
        const left = Math.ceil((expires - Date.now()) / 1000);
        if (left <= 0) return hideInvite();
        $('invite-text').textContent = `${text} (${left})`;
    };
    tick();
    inviteTimer = setInterval(tick, 500);
    $('invite').classList.remove('hidden');
}
async function refresh() {
    const me = await api('GET', '/v1/me');
    $('acc-id').textContent = me.id;
    $('acc-name').value = me.name;
    $('acc-strangers').checked = me.acceptStrangers;
    sendServer('friend.list');
    showParty();
}
const guard = run => async e => {
    say('');
    try {
        await run(e);
    } catch (err) {
        say(err.message);
    }
};
async function open() {
    $('social').classList.remove('hidden');
    say('جارٍ الاتصال...');
    if (!net.server) await connectServer();
    if (!net.server) return say('الأونلاين غير متاح الآن');
    await connect();
    say('');
    await refresh();
}

export function setup1() {
    if (!enabled()) return;
    $('btn-social').classList.remove('hidden');
    $('btn-social').addEventListener('click', guard(open));
    $('social-close').addEventListener('click', () => $('social').classList.add('hidden'));
    $('acc-copy').addEventListener('click', e => copyText(account.id, e.target));
    $('acc-save').addEventListener(
        'click',
        guard(async () => {
            const me = await api('PATCH', '/v1/me', { name: $('acc-name').value });
            $('acc-name').value = me.name;
            say('حُفظ');
        })
    );
    $('acc-strangers').addEventListener(
        'change',
        guard(() => api('PATCH', '/v1/me', { acceptStrangers: $('acc-strangers').checked }))
    );
    $('acc-reissue').addEventListener(
        'click',
        guard(async () => {
            if (window.confirm('رمزك القديم لن يعمل بعدها. متابعة؟')) showRecovery(await reissue());
        })
    );
    $('rec-go').addEventListener(
        'click',
        guard(async () => {
            const code = await recover(typedId('rec-id'), typedId('rec-code'));
            $('rec-code').value = '';
            net.server = false;
            net.api = null;
            await open();
            showRecovery(code);
        })
    );
    $('acc-delete').addEventListener(
        'click',
        guard(async () => {
            if (!window.confirm('حذف الحساب نهائي ولا يمكن استرجاعه. متابعة؟')) return;
            await remove();
            net.server = false;
            net.api = null;
            $('social').classList.add('hidden');
        })
    );
    $('friend-add').addEventListener('click', () => sendServer('friend.add', { id: typedId('friend-id') }));
    $('friend-challenge').addEventListener('click', () => challenge(typedId('friend-id')));
    $('party-ready').addEventListener('click', () => sendServer('party.ready', { ready: !party.members.find(m => m.id === account.id)?.ready }));
    $('party-leave').addEventListener('click', () => sendServer('party.leave'));
    $('party-search').addEventListener('click', () => {
        $('social').classList.add('hidden');
        $('start-overlay').classList.add('hidden');
        $('online').classList.remove('hidden');
        mmStart(2);
    });
    $('invite-yes').addEventListener('click', () => {
        const i = invite;
        // accepting during a match means leaving it
        if (net.live && !window.confirm('تغادر المباراة الحالية؟')) return;
        hideInvite();
        if (net.room) leaveRoom(true);
        $('social').classList.add('hidden');
        i?.yes();
    });
    $('invite-no').addEventListener('click', () => {
        const i = invite;
        hideInvite();
        i?.no();
    });
    on('friends', showFriends);
    on('presence', () => sendServer('friend.list'));
    on('friend.request', f => {
        say(`طلب صداقة من ${f.name || f.id}`);
        sendServer('friend.list');
    });
    on('report', () => say('وصل البلاغ'));
    on('error', d => say(d.text));
    on('party', d => {
        if (d.invite)
            return showInvite(
                `${d.invite.name} يدعوك إلى فريقه`,
                Date.now() + 60000,
                () => sendServer('party.join', { leader: d.invite.from }),
                () => {}
            );
        party = d;
        showParty();
    });
    on('challenge', d =>
        showInvite(
            `تحدٍّ من ${d.name}`,
            d.expires,
            () => sendServer('challenge.accept', { from: d.from }),
            () => sendServer('challenge.decline', { from: d.from })
        )
    );
    on('challenge.closed', d => {
        const why = { declined: 'رُفض التحدي', expired: 'انتهى وقت التحدي', unavailable: 'اللاعب غير متاح' };
        say(why[d.reason]);
        if (d.from) hideInvite();
    });
}
