// Specification section 3.3: a full match in every mode with no console errors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openPlayer, room, startMatch, kill, closeAll, sleep } from './harness.mjs';

let srv;
test.before(async () => { srv = await startServer(); });
test.after(() => srv.close());
const clean = ps => assert.deepEqual(ps.flatMap(p => p.errors), []);

test('full single-player 1v1: two rounds to a result', { timeout: 200000 }, async () => {
    const p = await openPlayer(srv);
    try {
        await p.click('#select-1v1');
        for (let r = 0; r < 2; r++) { await p.until('phase === "fight"', 60000); await p.page.keyboard.press('KeyF'); await sleep(1500); await p.t('(() => { fighters[1].hp = 0; fighters[1].die(player); })()'); await p.until('phase !== "fight"'); }
        await p.until('phase === "over"', 40000);
        assert.equal(await p.page.textContent('#result-title'), 'انتصار!'); clean([p]);
    } finally { await p.close(); }
});

test('full online 1v1: two rounds, both sides agree', { timeout: 240000 }, async () => {
    const ps = await room(srv, 1, 2);
    try {
        await startMatch(ps);
        for (let r = 0; r < 2; r++) { for (const p of ps) await p.until('phase === "fight"', 60000); await kill(ps[1]); await ps[0].until('phase !== "fight"'); }
        for (const p of ps) await p.until('phase === "over"', 40000);
        assert.deepEqual(await Promise.all(ps.map(p => p.page.textContent('#result-title'))), ['انتصار!', 'هزيمة']); clean(ps);
    } finally { await closeAll(ps); }
});

for (const [name, mode, n, losers, titles] of [
    ['2v2 (four players)', 2, 4, [1, 3], ['انتصار!', 'هزيمة', 'انتصار!', 'هزيمة']],
    ['free-for-all (three players)', 3, 3, [0, 1], ['هزيمة', 'هزيمة', 'انتصار!']]
]) {
    test(`full online ${name}`, { timeout: 300000 }, async () => {
        const ps = await room(srv, mode, n);
        try {
            await startMatch(ps);
            await sleep(3000);
            for (const i of losers) { await kill(ps[i]); await sleep(1500); }
            for (const p of ps) await p.until('phase === "over"', 40000);
            assert.deepEqual(await Promise.all(ps.map(p => p.page.textContent('#result-title'))), titles); clean(ps);
        } finally { await closeAll(ps); }
    });
}
