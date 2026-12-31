import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openPlayer } from './harness.mjs';

for (const [w, h] of [[800, 360], [740, 360]]) {
    test(`settings and profile stay reachable at ${w}x${h}`, { timeout: 60000 }, async () => {
        const srv = await startServer();
        const p = await openPlayer(srv, { width: w, height: h });
        try {
            await p.click('#btn-menu-settings');
            const settings = await p.page.evaluate(() => {
                const close = document.getElementById('settings-close').getBoundingClientRect();
                const panel = document.querySelector('#settings > div');
                panel.scrollTop = panel.scrollHeight;
                const last = document.getElementById('pad-section').getBoundingClientRect();
                return { close: close.top >= 0 && close.bottom <= innerHeight, last: last.bottom <= innerHeight + 1, touch: getComputedStyle(panel).touchAction };
            });
            assert.equal(settings.close, true);
            assert.equal(settings.touch, 'pan-y');
            assert.equal(settings.last, true);
            await p.page.keyboard.press('Escape');
            assert.equal(await p.page.evaluate(() => document.getElementById('settings').classList.contains('hidden')), true);
            await p.click('#btn-profile');
            const profile = await p.page.evaluate(() => {
                const close = document.getElementById('profile-close').getBoundingClientRect();
                return close.top >= 0 && close.bottom <= innerHeight;
            });
            assert.equal(profile, true);
            assert.deepEqual(p.errors, []);
        } finally {
            await p.close();
            srv.close();
        }
    });
}
