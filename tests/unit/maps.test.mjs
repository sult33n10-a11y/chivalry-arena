import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS, MAP_IDS, ffaSpawns, gustAt } from '../../src/data/maps.js';

test('obstacles are symmetric under a half turn and inside the ring', () => {
    for (const id of MAP_IDS)
        for (const o of MAPS[id].obstacles) {
            assert.ok(
                MAPS[id].obstacles.some(p => Math.abs(p.x + o.x) < 1e-9 && Math.abs(p.z + o.z) < 1e-9 && p.r === o.r),
                id
            );
            assert.ok(Math.hypot(o.x, o.z) + o.r < 12.1, id);
        }
});
test('every spawn point is clear for every mode on every map', () => {
    for (const id of MAP_IDS) {
        const team = [
            [0, 4.6],
            [0, -4.6],
            [1.6, 4.6],
            [-1.6, 4.6],
            [1.6, -4.6],
            [-1.6, -4.6]
        ].map(([x, z]) => ({ x, z }));
        for (const points of [team, ...[2, 3, 4, 5, 6].map(n => ffaSpawns(id, n))])
            for (const p of points) for (const o of MAPS[id].obstacles) assert.ok(Math.hypot(p.x - o.x, p.z - o.z) - o.r >= 1.3, `${id} ${p.x},${p.z}`);
    }
});
test('the gust warns before it blows', () => {
    const s = MAPS.desert.special;
    assert.equal(gustAt(s, 5), 'calm');
    assert.equal(gustAt(s, 30), 'warn');
    assert.equal(gustAt(s, 32), 'blow');
    assert.equal(gustAt(s, 35.5), 'calm');
});
