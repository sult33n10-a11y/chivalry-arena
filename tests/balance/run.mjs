// Balance measurement (specification 4.2): node tests/balance/run.mjs [matches] [overrides.json]
import { startServer } from '../harness.mjs';
import { openSim } from '../sim.mjs';

const N = +process.argv[2] || 50;
const overrides = JSON.parse(process.argv[3] || '{}');

// mode 'idle': seconds until the player falls. mode 'bot': did the average bot player win the match.
const SCRIPT = `(mode, parry, seed) => {
    window.__seed(seed); clock = 0; swingCounter = 0; sfx.init = () => {}; launch(1);
    let seen = -1, release_ = 0, fightT = 0;
    for (let i = 0; i < 60 * 600; i++) {
        const me = player, e = fighters[1];
        if (phase === 'fight') fightT += 1 / 60;
        if (mode === 'idle') { if (!me.alive) return fightT; }
        else if (phase === 'fight' && me.alive) {
            const dist = me.pos.distanceTo(e.pos);
            input.jy = dist > 2.1 ? 1 : 0;
            if (release_ > 0 && (release_ -= 1 / 60) <= 0) release('parry');
            const key = e.swing * 2 + (e.morphed ? 1 : 0);
            if (e.st === 'windup' && key !== seen && e.dur - e.t + ATTACK_DATA[e.attack].act * 0.4 <= 0.12 && dist < 3.2) {
                seen = key;
                if (Math.random() < parry) { act('parry'); release_ = 0.35; }
            } else if (me.st === 'idle' && me.stam > 35 && dist <= 2.3 && release_ <= 0) {
                const a = ['overhead', 'side', 'thrust'][Math.floor(Math.random() * 3)];
                act(a); release(a);
            }
        } else input.jy = 0;
        step(1 / 60);
        if (phase === 'over') return mode === 'bot' ? (scoreBlue > scoreRed ? 1 : 0) : fightT;
    }
    return mode === 'bot' ? 0 : fightT;
}`;

const srv = await startServer();
async function level(name) {
    const p = await openSim(srv);
    try {
        const run = (mode, parry, from) =>
            p.page.evaluate(
                ([src, name, mode, parry, from, n, o]) =>
                    window.__t(
                        `(() => { difficulty = '${name}'; Object.assign(DIFF['${name}'], ${JSON.stringify(o)}); const f = ${src}; const out = []; for (let s = 0; s < ${n}; s++) out.push(f('${mode}', ${parry}, ${from} + s)); return out; })()`
                    ),
                [SCRIPT, name, mode, parry, from, N, overrides[name] || {}]
            );
        const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
        const idle = avg(await run('idle', 0, 1000)),
            low = avg(await run('bot', 0.3, 2000)),
            high = avg(await run('bot', 0.7, 3000));
        if (p.errors.length) throw new Error(p.errors[0]);
        return {
            level: name,
            idleSeconds: +idle.toFixed(1),
            winParry30: Math.round(low * 100),
            winParry70: Math.round(high * 100),
            winAverage: Math.round(((low + high) / 2) * 100)
        };
    } finally {
        await p.close();
    }
}
const names = process.env.LEVELS ? process.env.LEVELS.split(',') : ['easy', 'normal', 'hard'];
console.log(JSON.stringify(await Promise.all(names.map(level))));
srv.close();
