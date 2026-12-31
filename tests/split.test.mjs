// The same seed must give the same fight as recorded in sim-baseline.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { startServer } from './harness.mjs';
import { openSim, trace } from './sim.mjs';

const baseline = JSON.parse(readFileSync(new URL('./sim-baseline.json', import.meta.url)));
let srv;
test.before(async () => { srv = await startServer(); });
test.after(() => srv.close());

for (const [key, hash] of Object.entries(baseline)) {
    test(`fight ${key} matches the recorded trace`, { timeout: 200000 }, async () => {
        const p = await openSim(srv), [mode, seed] = key.split(':').map(Number);
        try {
            const out = await trace(p, mode, seed);
            assert.deepEqual(p.errors, []);
            assert.equal(createHash('sha256').update(out.join('\n')).digest('hex').slice(0, 16), hash);
        } finally { await p.close(); }
    });
}
