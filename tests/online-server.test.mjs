// Two browsers against the real server code (run over the in-memory runtime): account, friends, challenge, queue.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openPlayer, closeAll } from './harness.mjs';
import { makeEnv, Socket } from './server/fake.mjs';
import { handle } from '../server/src/worker.js';

const env = makeEnv();
const api = {
    http(req, res) {
        const chunks = [];
        req.on('data', c => chunks.push(c));
        req.on('end', async () => {
            const origin = `http://${req.headers.host}`;
            env.ALLOWED_ORIGINS = origin;
            // browsers send no Origin on same-origin GETs; in production the server is another origin and they do
            const request = new Request(origin + req.url, {
                method: req.method,
                headers: { ...req.headers, origin },
                body: chunks.length ? Buffer.concat(chunks) : undefined
            });
            const out = await handle(request, env);
            res.writeHead(out.status, Object.fromEntries(out.headers));
            res.end(await out.text());
        });
    },
    socket(url, send, end) {
        const player = env.PLAYERS.getByName(new URL(url, 'http://x').searchParams.get('id'));
        const ws = new Socket();
        ws.send = send;
        ws.close = code => ((ws.closed = code), end());
        player.testCtx.sockets.push(ws);
        let chain = Promise.resolve();
        return text => {
            if (text === 'ping') return send('pong');
            chain = chain.then(() => player.webSocketMessage(ws, text)).catch(e => console.error(e));
        };
    }
};

let srv;
test.before(async () => (srv = await startServer({ api })));
test.after(() => srv.close());

const account = async p => {
    await p.click('#btn-social');
    await p.until('document.getElementById("acc-id").textContent.startsWith("FRS-")', 60000);
    await p.click('#recovery-ok');
    return p.page.textContent('#acc-id');
};
const press = (p, list, text) => p.page.locator(`${list} button`, { hasText: text }).first().click({ timeout: 30000 });
const fighting = async ps => {
    try {
        await Promise.all(ps.map(p => p.until('net.live && phase === "fight"', 45000)));
    } catch (e) {
        for (const p of ps) console.log(await p.t('({ server: net.server, room: net.room?.code, view: net.room?.view, host: net.host, me: net.me, roster: net.roster, peers: netPeers().length, pcs: [...voice.pcs].map(([i, pc]) => [i, pc.connectionState, dc.open(i)]), msg: document.getElementById("net-msg").textContent, live: net.live, phase })').then(JSON.stringify).catch(x => x.message), p.errors);
        throw e;
    }
};

test('friends, then a challenge that ends in a match', { timeout: 300000 }, async () => {
    const ps = [await openPlayer(srv), await openPlayer(srv)];
    try {
        const [a, b] = ps;
        const [idA, idB] = [await account(a), await account(b)];
        assert.notEqual(idA, idB);
        await a.page.fill('#friend-id', idB);
        await a.click('#friend-add');
        await press(b, '#friend-list', 'قبول');
        await press(a, '#friend-list', 'تحدَّه');
        await b.until('!document.getElementById("invite").classList.contains("hidden")', 30000);
        await b.click('#invite-yes');
        await fighting(ps);
        assert.deepEqual([...a.errors, ...b.errors], []);
    } finally {
        await closeAll(ps);
    }
});

test('random 1v1 through the queue', { timeout: 300000 }, async () => {
    const ps = [await openPlayer(srv), await openPlayer(srv)];
    try {
        for (const p of ps) {
            await p.click('#btn-online');
            await p.until('!!net.api', 60000);
            await p.click('#recovery-ok');
            await p.click('[data-homemode="1"]');
            await p.click('#net-random-btn');
        }
        await fighting(ps);
        assert.deepEqual(ps.flatMap(p => p.errors), []);
    } finally {
        await closeAll(ps);
    }
});
