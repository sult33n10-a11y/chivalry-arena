// Fixed-seed, fixed-step simulation in the real game code. The same seed must give the same fight.
import { openPlayer } from './harness.mjs';

const seeded = () => {
    let s = 1;
    window.__seed = v => { s = v >>> 0; };
    Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    window.requestAnimationFrame = () => 0;   // الخطوات يقودها الاختبار فقط
};

export const openSim = (srv, opts = {}) => openPlayer(srv, { ...opts, init: seeded });

// One fight with a scripted player; returns a trace of every fighter every half second.
export const trace = (p, mode, seed, frames = 3600) => p.page.evaluate(([mode, seed, frames]) => window.__t(`(() => {
    window.__seed(${seed}); clock = 0; swingCounter = 0; difficulty = 'normal'; launch(${mode});
    const out = [], acts = ['overhead', 'side', 'thrust', 'parry', 'dash', 'bandage', 'side', 'thrust'];
    const keys = ['KeyW', 'KeyA', 'KeyD', 'KeyS', 'KeyW', 'KeyW'];
    let r = ${seed} * 7 + 3;
    const next = n => (r = (r * 48271) % 2147483647) % n;
    let held = null;
    for (let i = 0; i < ${frames}; i++) {
        if (i % 30 === 0) input.keys = { [keys[next(keys.length)]]: true };
        if (i % 23 === 0) { if (held) release(held); held = acts[next(acts.length)]; act(held); }
        if (held === 'parry' && i % 23 === 15) release('parry');
        step(1 / 60);
        if (i % 30 === 0) out.push([phase, round, ...fighters.map(f => [f.pos.x.toFixed(3), f.pos.z.toFixed(3), f.hp.toFixed(1), f.stam.toFixed(1), f.st].join())].join('|'));
    }
    return out;
})()`), [mode, seed, frames]);
