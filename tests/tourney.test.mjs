import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openPlayer } from './harness.mjs';

test('tournament bracket lists eight knights and starts a bout', { timeout: 90000 }, async () => {
    const srv = await startServer();
    const p = await openPlayer(srv, { width: 800, height: 360 });
    try {
        await p.click('#btn-tourney');
        await p.page.waitForSelector('#tourney:not(.hidden)');
        await p.t('tourneyOver(true)');
        const struck = await p.page.evaluate(() => {
            const root = document.querySelector('#tourney-list');
            const texts = [...root.querySelectorAll('text')];
            const lines = [...root.querySelectorAll('line')].filter(l => l.getAttribute('stroke') === '#e7c27a');
            const losers = texts.filter(n => n.getAttribute('opacity') === '0.28');
            const crossed = losers.filter(n => lines.some(l => l.getAttribute('y1') === n.getAttribute('y') && l.getAttribute('x1') === n.getAttribute('x')));
            return { names: losers.map(n => n.textContent), lines: lines.length, crossed: crossed.length };
        });
        assert.equal(struck.lines, 4);
        assert.equal(struck.crossed, 4);
        assert.equal(struck.names.length, 4);
        assert.equal(struck.names.includes('أنت'), false);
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
