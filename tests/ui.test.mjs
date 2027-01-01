// Interface requirements of specification section 3.2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openPlayer, goOnline, room, startMatch, closeAll, sleep } from './harness.mjs';

let srv;
test.before(async () => {
    srv = await startServer();
});
test.after(() => srv.close());
async function solo(fn, opts) {
    const p = await openPlayer(srv, opts);
    try {
        await fn(p);
        assert.deepEqual(
            p.errors.filter(e => !opts?.allowErrors),
            []
        );
    } finally {
        await p.close();
    }
}
const play = async p => {
    await p.click('#select-1v1');
    await p.until('phase === "fight"', 60000);
    await p.t('fighters[1].set("stun", 600)');
};
const SIZES = [
    [360, 640],
    [390, 844],
    [667, 375],
    [844, 390],
    [1180, 820]
];

test('default button opacity is 70% and a saved value is kept', { timeout: 90000 }, async () => {
    await solo(async p => assert.equal(await p.page.inputValue('#opacity'), '70'));
    await solo(async p => assert.equal(await p.page.inputValue('#opacity'), '55'), { storage: { 'arena-opacity2': '55', 'arena-quality': '0' } });
});

for (const [w, h] of [
    [667, 375],
    [844, 390]
]) {
    test(`menu order, and the play button is visible without scrolling at ${w}x${h}`, { timeout: 60000 }, () =>
        solo(
            async p => {
                const order = await p.page.evaluate(() =>
                    [...document.querySelectorAll('#select-1v1, #btn-online, .diff-row [data-diff="easy"], #btn-menu-settings, #btn-fullscreen')].map(
                        e => e.id || e.dataset.diff
                    )
                );
                assert.deepEqual(order, ['select-1v1', 'btn-online', 'easy', 'btn-menu-settings', 'btn-fullscreen']);
                const box = await p.page.locator('#select-1v1').boundingBox();
                assert.ok(box.y >= 0 && box.y + box.height <= h, JSON.stringify(box));
            },
            { width: w, height: h }
        )
    );
}

test('a clear message when WebGL cannot start', { timeout: 60000 }, async () => {
    const init = () => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (t, ...a) {
            return /webgl/.test(t) ? null : get.call(this, t, ...a);
        };
    };
    const p = await openPlayer(srv, { init });
    try {
        await p.page.waitForSelector('#gl-error:not(.hidden)', { timeout: 15000 });
        assert.match(await p.page.textContent('#gl-error'), /WebGL/);
        assert.ok(await p.page.locator('#gl-reload').isVisible());
        assert.equal(await p.page.evaluate(() => 1 + 1), 2);
    } finally {
        await p.close();
    }
});

test('a lost WebGL context shows a message and hides it when restored', { timeout: 90000 }, () =>
    solo(
        async p => {
            await play(p);
            await p.t('window.__ext = renderer.getContext().getExtension("WEBGL_lose_context"); __ext.loseContext()');
            await p.page.waitForSelector('#gl-error:not(.hidden)', { timeout: 10000 });
            await p.t('__ext.restoreContext()');
            await p.page.waitForSelector('#gl-error.hidden', { state: 'attached', timeout: 10000 });
        },
        { allowErrors: true }
    )
);

for (const [w, h] of SIZES) {
    test(`default layout has no overlaps or forbidden areas at ${w}x${h}`, { timeout: 90000 }, () =>
        solo(
            async p => {
                await play(p);
                await p.t('startEdit()');
                assert.deepEqual(await p.t('layoutProblems().map(x => x.join("+"))'), []);
                assert.equal(await p.page.isDisabled('#edit-save'), false);
            },
            { width: w, height: h }
        )
    );
}

test('the editor refuses to save overlapping buttons or buttons over the health bars', { timeout: 90000 }, () =>
    solo(
        async p => {
            await play(p);
            await p.t('startEdit()');
            for (const bad of ['({ ...currentSpot($("btn-parry")) })', '({ x: 0.08, y: 0.07, s: 1 })']) {
                await p.t(`(() => { layout['btn-dash'] = ${bad}; applyLayout(); })()`);
                assert.equal(await p.page.isDisabled('#edit-save'), true, bad);
                assert.ok(await p.page.locator('#edit-warn').isVisible());
                assert.ok(await p.page.locator('#btn-dash.clash').count());
            }
        },
        { width: 844, height: 390 }
    )
);

test('one key hint per action, all sliders right to left, secrets text', { timeout: 60000 }, () =>
    solo(async p => {
        const hints = await p.page.evaluate(() =>
            Object.fromEntries([...document.querySelectorAll('#hud .combat-btn')].map(b => [b.id, b.querySelector('.key-hint').textContent.trim()]))
        );
        assert.deepEqual(hints, {
            'btn-swap-lock': 'Tab',
            'btn-overhead': 'Q',
            'btn-bandage': 'H',
            'btn-side-slash': 'E',
            'btn-thrust': 'F',
            'btn-parry': 'C',
            'btn-dash': 'Shift',
            'btn-crouch': 'X'
        });
        assert.deepEqual(
            await p.page.evaluate(() => [...new Set([...document.querySelectorAll('#settings input[type=range]')].map(e => getComputedStyle(e).direction))]),
            ['rtl']
        );
        assert.doesNotMatch(await p.page.textContent('#start-overlay'), /Q\/E\/R\/F|متراس/);
    })
);

test('empty room list has a create button; searching shows 1/2 with cancel', { timeout: 90000 }, () =>
    solo(async p => {
        await goOnline(p);
        await p.click('#net-code-btn');
        assert.ok(await p.page.locator('#net-none button', { hasText: 'أنشئ غرفة' }).isVisible());
        await p.click('#net-random-btn');
        assert.equal((await p.page.textContent('#net-mm-count')).trim(), '1/2');
        assert.ok(parseFloat(await p.page.evaluate(() => getComputedStyle(document.getElementById('net-mm-count')).fontSize)) >= 32);
        assert.ok(await p.page.locator('#net-mm-cancel').isVisible());
    })
);

test('the bot is «فارس آلي»; real players keep their names; online menu note', { timeout: 150000 }, async () => {
    await solo(async p => {
        await play(p);
        assert.equal(await p.page.textContent('#n-e1'), 'فارس آلي');
        await p.click('#menu-btn');
        assert.equal(await p.page.locator('#menu-live-note').isVisible(), false);
    });
    const ps = await room(srv, 1, 2);
    try {
        await ps[0].t('send({ name: "سالم" })');
        await ps[1].t('send({ name: "نورة" })');
        await sleep(1500);
        await startMatch(ps);
        assert.match(await ps[0].page.textContent('#n-e1'), /^نورة/);
        assert.match(await ps[1].page.textContent('#n-e1'), /^سالم/);
        await ps[0].click('#menu-btn');
        assert.ok(await ps[0].page.locator('#menu-live-note', { hasText: 'المباراة مستمرة أثناء فتح القائمة' }).isVisible());
    } finally {
        await closeAll(ps);
    }
});
