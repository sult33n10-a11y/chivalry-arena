// HTTP routes, origin checks, rate limits and TURN credentials.
import { Fail, ERRORS, VERSION, cleanName, isId, newId, newKey, newRecovery, sha256 } from './protocol.js';

const STATUS = { unauthorized: 401, not_found: 404, rate_limited: 429, version_mismatch: 409 };

function originAllowed(env, origin) {
    return (
        !!origin &&
        String(env.ALLOWED_ORIGINS || '')
            .split(',')
            .map(s => s.trim())
            .includes(origin)
    );
}
const json = (body, status, origin) =>
    new Response(status === 204 ? null : JSON.stringify(body), {
        status,
        headers: {
            'content-type': 'application/json; charset=utf-8',
            'access-control-allow-origin': origin,
            'access-control-allow-headers': 'authorization, content-type',
            'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
            vary: 'origin'
        }
    });

async function auth(request, env) {
    const [id, key] = (request.headers.get('authorization') || '').replace(/^Bearer /, '').split('.');
    if (!isId(id) || !key) throw new Fail('unauthorized');
    const player = env.PLAYERS.getByName(id);
    if (!(await player.check(key))) throw new Fail('unauthorized');
    return player;
}
// the address is only used, hashed, as a rate-limit bucket
async function limit(env, request, name, max, windowMs) {
    const source = await sha256(name + ':' + (request.headers.get('cf-connecting-ip') || 'local'));
    if (!(await env.LIMITS.getByName(source.slice(0, 32)).hit(max, windowMs))) throw new Fail('rate_limited');
}
async function body(request) {
    const text = await request.text();
    if (text.length > 4096) throw new Fail('limit_reached');
    try {
        const o = JSON.parse(text || '{}');
        return o && typeof o === 'object' ? o : {};
    } catch {
        return {};
    }
}

export async function turnServers(env, fetcher = fetch) {
    const fallback = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
    if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return { iceServers: fallback, turn: false };
    const res = await fetcher(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
        method: 'POST',
        headers: { authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'content-type': 'application/json' },
        body: JSON.stringify({ ttl: 7200 })
    });
    if (!res.ok) return { iceServers: fallback, turn: false };
    const data = await res.json();
    const list = [].concat(data.iceServers || []);
    return list.length ? { iceServers: list, turn: true, ttl: 7200 } : { iceServers: fallback, turn: false };
}

export async function handle(request, env) {
    const url = new URL(request.url),
        origin = request.headers.get('origin') || '';
    if (!originAllowed(env, origin)) return new Response('forbidden', { status: 403 });
    const route = `${request.method} ${url.pathname}`;
    try {
        if (request.method === 'OPTIONS') return json(null, 204, origin);
        if (route === 'GET /v1/socket') {
            const id = url.searchParams.get('id'); // the public ID only; the key travels in the first message
            if (!isId(id)) throw new Fail('not_found');
            if (request.headers.get('upgrade') !== 'websocket') return json({ error: 'upgrade required' }, 426, origin);
            await limit(env, request, 'socket', 60, 60000);
            return env.PLAYERS.getByName(id).fetch(request);
        }
        if (route === 'POST /v1/account') {
            await limit(env, request, 'account', 5, 3600000);
            const data = await body(request);
            const name = cleanName(data.name);
            const key = newKey(),
                recovery = newRecovery();
            for (let i = 0; i < 8; i++) {
                const id = newId();
                if (
                    await env.PLAYERS.getByName(id).create({
                        id,
                        name: name.length >= 2 ? name : 'فارس',
                        keyHash: await sha256(key),
                        recoveryHash: await sha256(recovery)
                    })
                )
                    return json({ id, key, recovery, v: VERSION }, 201, origin);
            }
            throw new Fail('limit_reached');
        }
        if (route === 'POST /v1/account/recover') {
            await limit(env, request, 'recover', 10, 3600000);
            const data = await body(request);
            const id = String(data.id || '')
                    .toUpperCase()
                    .trim(),
                code = String(data.recovery || '')
                    .toUpperCase()
                    .trim();
            const key = newKey(),
                recovery = newRecovery();
            if (
                !isId(id) ||
                !(await env.PLAYERS.getByName(id).recover({
                    recoveryHash: await sha256(code),
                    keyHash: await sha256(key),
                    nextRecoveryHash: await sha256(recovery)
                }))
            )
                throw new Fail('unauthorized');
            return json({ id, key, recovery }, 200, origin);
        }
        const player = await auth(request, env);
        if (route === 'GET /v1/me') return json(await player.me(), 200, origin);
        if (route === 'PATCH /v1/me') return json(await player.patch(await body(request)), 200, origin);
        if (route === 'DELETE /v1/me') {
            if ((await body(request)).confirm !== 'delete') throw new Fail('not_found');
            await player.remove();
            return json({ ok: true }, 200, origin);
        }
        if (route === 'POST /v1/me/recovery') {
            const recovery = newRecovery();
            await player.reissue(await sha256(recovery));
            return json({ recovery }, 200, origin);
        }
        if (route === 'GET /v1/matches') return json(await player.history(Math.max(0, +url.searchParams.get('cursor') || 0)), 200, origin);
        if (route === 'POST /v1/solo-result') {
            await limit(env, request, 'solo', 30, 3600000);
            const data = await body(request);
            const gain = await player.record({ ...data, online: false, players: [], opponents: [] });
            return json({ counted: !!gain, ...gain }, 200, origin);
        }
        if (route === 'POST /v1/ice') {
            if (!(await player.roomCode())) throw new Fail('not_found');
            return json(await turnServers(env), 200, origin);
        }
        throw new Fail('not_found');
    } catch (e) {
        if (e instanceof Fail) return json({ error: e.code, text: ERRORS[e.code] }, STATUS[e.code] || 400, origin);
        console.error(e);
        return json({ error: 'server', text: 'الأونلاين غير متاح الآن' }, 500, origin);
    }
}
