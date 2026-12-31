// Balance numbers rely on this: the same seed gives the same fight.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './harness.mjs';
import { openSim, trace } from './sim.mjs';

let srv;
test.before(async () => { srv = await startServer(); });
test.after(() => srv.close());

for (const [mode, seed] of [[1, 11], [2, 13], [3, 14]]) {
    test(`mode ${mode}, seed ${seed}: two runs are identical`, { timeout: 200000 }, async () => {
        const runs = [];
        for (let i = 0; i < 2; i++) {
            const p = await openSim(srv);
            try {
                runs.push(await trace(p, mode, seed, 1800));
                assert.deepEqual(p.errors, []);
            } finally { await p.close(); }
        }
        assert.deepEqual(runs[0], runs[1]);
    });
}
