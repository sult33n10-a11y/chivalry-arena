import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openPlayer } from './harness.mjs';

test('tournament bracket lists eight knights and starts a bout', { timeout: 90000 }, async () => {
    const srv = await startServer();
    const p = await openPlayer(srv, { width: 800, height: 360 });
    try {
        await p.click('#btn-tourney');
        await p.page.waitForSelector('#tourney:not(.hidden)');
        const text = await p.page.textContent('#tourney-list');
        assert.match(text, /×/);
        assert.equal((text.match(/×/g) || []).length, 4);
        await p.click('#tourney-go');
        await p.until('phase === "fight" || phase === "intro"', 60000);
        assert.equal(await p.t('fighters.length'), 2);
        assert.equal(await p.t('fighters.every(f => f.hp === 100)'), true);
        assert.deepEqual(p.errors, []);
    } finally {
        await p.close();
        srv.close();
    }
});
