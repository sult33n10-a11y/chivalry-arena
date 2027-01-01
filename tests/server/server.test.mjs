import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, turnServers } from '../../server/src/worker.js';
import { findMatch, assignSlots } from '../../server/src/queue.js';
import { HOLD_MS } from '../../server/src/room.js';
import { cleanName, newId } from '../../server/src/protocol.js';
import { makeEnv, connect } from './fake.mjs';

const ORIGIN = 'https://game.example';
const env0 = () => makeEnv({ ALLOWED_ORIGINS: ORIGIN });
async function call(env, method, path, { body, account, origin = ORIGIN, ip } = {}) {
    const headers = { origin, ...(ip && { 'cf-connecting-ip': ip }), ...(account && { authorization: `Bearer ${account.id}.${account.key}` }) };
    const res = await handle(new Request('https://api.example' + path, { method, headers, body: body && JSON.stringify(body) }), env);
    return { status: res.status, body: res.status === 204 || res.status === 403 ? null : await res.json() };
}
let ips = 0;
const signup = async (env, name) => (await call(env, 'POST', '/v1/account', { body: { name }, ip: '10.0.0.' + ++ips })).body;
const friends = async (a, b) => {
    await a.ws.say('friend.add', { id: b.id });
    await b.ws.say('friend.accept', { id: a.id });
};
async function users(env, ...names) {
    const out = [];
    for (const n of names) {
        const a = await signup(env, n);
        a.ws = await connect(env, a);
        out.push(a);
    }
    return out;
}

test('accounts: id shape, hashed key only, origin, rate limit and recovery', async () => {
    const env = env0();
    const a = await signup(env, 'سالم');
    assert.match(a.id, /^FRS-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
    assert.equal((await call(env, 'GET', '/v1/me', { account: a })).body.name, 'سالم');
    const stored = JSON.stringify(await env.PLAYERS.getByName(a.id).testCtx.storage.get('p'));
    assert.ok(!stored.includes(a.key) && !stored.includes(a.recovery) && !stored.includes('10.0.0'));
    assert.equal((await call(env, 'GET', '/v1/me', { account: { id: a.id, key: 'wrong' } })).status, 401);
    assert.equal((await call(env, 'GET', '/v1/me', { account: a, origin: 'https://evil.example' })).status, 403);
    for (let i = 0; i < 5; i++) assert.equal((await call(env, 'POST', '/v1/account', { body: {}, ip: '9.9.9.9' })).status, 201);
    assert.equal((await call(env, 'POST', '/v1/account', { body: {}, ip: '9.9.9.9' })).status, 429);
    const moved = await call(env, 'POST', '/v1/account/recover', { body: { id: a.id, recovery: a.recovery } });
    assert.equal(moved.status, 200);
    assert.equal((await call(env, 'GET', '/v1/me', { account: a })).status, 401, 'old key revoked');
    assert.equal((await call(env, 'GET', '/v1/me', { account: moved.body })).status, 200);
    assert.equal((await call(env, 'POST', '/v1/account/recover', { body: { id: a.id, recovery: a.recovery } })).status, 401, 'old code cancelled');
    assert.equal((await call(env, 'DELETE', '/v1/me', { account: moved.body, body: { confirm: 'delete' } })).status, 200);
    assert.equal((await call(env, 'GET', '/v1/me', { account: moved.body })).status, 401);
});
test('names lose control characters and direction marks', () => {
    assert.equal(cleanName('  سا\u202Eلم\u0007  '), 'سالم');
    assert.equal(cleanName('a'.repeat(30)).length, 14);
    assert.notEqual(newId(), newId());
});
test('the channel needs the key first and the right version', async () => {
    const env = env0(),
        a = await signup(env, 'اختبار');
    const bad = await connect(env, { id: a.id, key: 'no' });
    assert.equal(bad.last('error').code, 'unauthorized');
    assert.equal(bad.closed, 4001);
    const ws = await connect(env, a);
    await ws.say('friend.list', {}, 99);
    assert.equal(ws.last('error').code, 'version_mismatch');
});
test('friends: request, accept, presence, both-ways, block', async () => {
    const env = env0(),
        [a, b, c] = await users(env, 'ألف', 'باء', 'جيم');
    await a.ws.say('friend.add', { id: b.id });
    assert.equal(b.ws.last('friend.request').id, a.id);
    await b.ws.say('friend.accept', { id: a.id });
    assert.equal(a.ws.last('friends').friends[0].state, 'online');
    await b.ws.drop();
    assert.equal(a.ws.last('presence').state, 'offline');
    await a.ws.say('friend.add', { id: c.id });
    await c.ws.say('friend.add', { id: a.id });
    assert.equal(c.ws.last('friends').friends.length, 1, 'both asked: friends at once');
    await c.ws.say('block', { id: a.id });
    await a.ws.say('friend.add', { id: c.id });
    assert.equal(
        a.ws.last('friends').friends.some(f => f.id === c.id),
        false
    );
    await a.ws.say('challenge.send', { id: c.id });
    assert.equal(a.ws.last('challenge.closed').reason, 'unavailable');
    assert.equal(c.ws.last('challenge'), undefined);
});
test('challenge: accept starts a match by itself; decline and expiry are reported', async () => {
    const env = env0(),
        [a, b] = await users(env, 'ألف', 'باء');
    await a.ws.say('challenge.send', { id: b.id });
    await a.ws.say('challenge.send', { id: b.id });
    assert.equal(a.ws.last('error').code, 'limit_reached', 'one active invitation');
    await b.ws.say('challenge.decline', { from: a.id });
    assert.equal(a.ws.last('challenge.closed').reason, 'declined');
    await a.ws.say('challenge.send', { id: b.id });
    await b.ws.say('challenge.accept', { from: a.id });
    const code = a.ws.last('match.found').code;
    await a.ws.say('room.join', { code });
    await b.ws.say('room.join', { code });
    assert.equal(b.ws.last('room').live, true);
    await a.ws.say('room.leave', {});
    await b.ws.say('room.leave', {});
    await a.ws.say('challenge.send', { id: b.id });
    const data = await a.ws.player.load();
    data.challenge.expires = Date.now() - 1;
    await a.ws.player.alarm();
    assert.equal(a.ws.last('challenge.closed').reason, 'expired');
});
test('rooms: unique codes, join limits, signaling and host migration', async () => {
    const env = env0(),
        [a, b, c] = await users(env, 'ألف', 'باء', 'جيم');
    await a.ws.say('room.create', { mode: 1 });
    const code = a.ws.last('room').code;
    await b.ws.say('room.join', { code });
    await c.ws.say('room.join', { code });
    assert.equal(c.ws.last('error').code, 'room_full');
    await b.ws.say('signal', { to: a.id, body: { hi: 1 } });
    assert.deepEqual(a.ws.last('signal'), { from: b.id, body: { hi: 1 } });
    assert.equal((await call(env, 'POST', '/v1/ice', { account: b })).body.turn, false);
    await a.ws.say('room.leave', {});
    assert.equal(b.ws.last('room').host, b.id);
    for (let i = 0; i < 12; i++) await c.ws.say('room.join', { code: '0000' });
    assert.equal(c.ws.last('error').code, 'rate_limited');
});
test('a dropped seat is held 20 seconds during a match, then forfeited', async () => {
    const env = env0(),
        [a, b] = await users(env, 'ألف', 'باء');
    await a.ws.say('room.create', { mode: 1 });
    const code = a.ws.last('room').code;
    await b.ws.say('room.join', { code });
    await a.ws.say('room.start', {});
    await b.ws.drop();
    assert.equal(a.ws.last('room').members.find(m => m.id === b.id).lost, true);
    const back = await connect(env, b);
    assert.equal(back.last('room').code, code, 'returns to the same match');
    await back.drop();
    const room = env.ROOMS.getByName(code);
    (await room.load()).members.find(m => m.id === b.id).lost -= HOLD_MS;
    await room.alarm();
    assert.equal(a.ws.last('room').members.length, 1);
});
async function played(env, a, b) {
    await a.ws.say('room.create', { mode: 1 });
    const code = a.ws.last('room').code;
    await b.ws.say('room.join', { code });
    await a.ws.say('room.start', {});
    (await env.ROOMS.getByName(code).load()).started -= 60000;
    return a.ws.last('room').match;
}
test('results: agreement counts once, one-sided claims do not', async () => {
    const env = env0(),
        [a, b] = await users(env, 'ألف', 'باء');
    let match = await played(env, a, b);
    const stats = { active: 10, reached: 6, perfect: 2 };
    await a.ws.say('result', { match, winners: [a.id], stats, seconds: 60 });
    assert.equal(a.ws.last('result.final'), undefined, 'waits for the other side');
    await b.ws.say('result', { match, winners: [a.id], stats, seconds: 60 });
    assert.equal(a.ws.last('result.final').counted, true);
    await a.ws.say('result', { match, winners: [a.id], stats, seconds: 60 });
    assert.equal((await a.ws.player.load()).profile.wins, 1);
    assert.equal((await b.ws.player.load()).profile.losses, 1);
    await a.ws.say('room.leave', {});
    await b.ws.say('room.leave', {});
    match = await played(env, a, b);
    await a.ws.say('result', { match, winners: [a.id], seconds: 60 });
    await b.ws.say('result', { match, winners: [b.id], seconds: 60 });
    const p = (await a.ws.player.load()).profile;
    assert.equal(p.wins, 1);
    assert.equal(p.history[0].result, 'uncounted');
    assert.equal((await call(env, 'GET', '/v1/matches', { account: a })).body.list.length, 2);
});
test('matchmaking: rank window widens, parties stay together, blocks, free-for-all', async () => {
    const t = (id, rank, since = 0, blocked = []) => ({ leader: id, members: [{ id, rank }], since, blocked });
    assert.equal(findMatch(1, [t('a', 1), t('b', 9)], 1000), null);
    assert.equal(findMatch(1, [t('a', 1), t('b', 6)], 16000).length, 2);
    assert.equal(findMatch(1, [t('a', 1), t('b', 15)], 31000).length, 2);
    assert.equal(findMatch(1, [t('a', 1, 0, ['b']), t('b', 1)], 40000), null);
    const party = { leader: 'p', members: [{ id: 'p' }, { id: 'q' }], since: 0, blocked: [] };
    const group = findMatch(2, [t('x', 1), party, t('y', 1)], 0);
    const slots = assignSlots(2, group);
    assert.equal(slots.indexOf('p') % 2, slots.indexOf('q') % 2);
    const three = [t('a', 1), t('b', 1), t('c', 1)];
    assert.equal(findMatch(3, three, 10000), null);
    assert.equal(findMatch(3, three, 30000).length, 3);
    assert.equal(findMatch(3, [...three, t('d', 1), t('e', 1), t('f', 1)], 0).length, 6);
    const env = env0(),
        [a, b] = await users(env, 'ألف', 'باء');
    await a.ws.say('queue.join', { mode: 1 });
    assert.deepEqual([a.ws.last('queue').have, a.ws.last('queue').cap], [1, 2]);
    await b.ws.say('queue.join', { mode: 1 });
    assert.equal(a.ws.last('match.found').code, b.ws.last('match.found').code);
});
test('party of two: invite, ready, search, leader transfer', async () => {
    const env = env0(),
        [a, b] = await users(env, 'ألف', 'باء');
    await friends(a, b);
    await a.ws.say('party.invite', { id: b.id });
    await b.ws.say('party.join', { leader: a.id });
    await b.ws.say('party.ready', { ready: true });
    assert.equal(a.ws.last('party').members.find(m => m.id === b.id).ready, true);
    await b.ws.say('queue.join', { mode: 2 });
    assert.equal(b.ws.last('error').code, 'blocked', 'only the leader searches');
    await a.ws.say('queue.join', { mode: 2 });
    assert.equal(b.ws.last('queue').have, 2);
    await a.ws.say('party.leave', {});
    assert.equal(b.ws.last('party').leader, null);
});
test('TURN credentials come from the official API, with a STUN fallback', async () => {
    let asked;
    const fetcher = async (url, o) => {
        asked = [url, o];
        return { ok: true, json: async () => ({ iceServers: [{ urls: ['turn:turn.cloudflare.com:3478'], username: 'u', credential: 'c' }] }) };
    };
    const out = await turnServers({ TURN_KEY_ID: 'kid', TURN_KEY_API_TOKEN: 'tok' }, fetcher);
    assert.equal(out.turn, true);
    assert.match(asked[0], /turn\/keys\/kid\/credentials\/generate-ice-servers$/);
    assert.deepEqual(JSON.parse(asked[1].body), { ttl: 7200 });
    assert.equal((await turnServers({}, fetcher)).turn, false);
});
