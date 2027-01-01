import test from 'node:test';
import assert from 'node:assert/strict';
import { buttonHalf, crouchSpot } from '../../src/ui/layout-spot.js';

// Baseline layout, before crouch existed (6d41e16).
const OLD = {
    'joystick-zone': { x: 0.127, y: 0.7473, s: 1 },
    'btn-swap-lock': { x: 0.2646, y: 0.8172, s: 1 },
    'btn-bandage': { x: 0.945, y: 0.1806, s: 1 },
    'btn-overhead': { x: 0.845, y: 0.3979, s: 1 },
    'btn-side-slash': { x: 0.7705, y: 0.6151, s: 1 },
    'btn-thrust': { x: 0.9326, y: 0.6258, s: 1 },
    'btn-parry': { x: 0.7764, y: 0.8548, s: 1 },
    'btn-dash': { x: 0.8853, y: 0.8602, s: 1 }
};

function halves(screenW) {
    const half = { 'btn-crouch': buttonHalf('btn-crouch', screenW) };
    for (const id of Object.keys(OLD)) half[id] = buttonHalf(id, screenW);
    return half;
}

function clearOf(spot, screen, half) {
    for (const [id, q] of Object.entries(OLD)) {
        const dist = Math.hypot((spot.x - q.x) * screen.w, (spot.y - q.y) * screen.h);
        const need = half['btn-crouch'] * spot.s + half[id] * q.s - 1;
        assert.ok(dist >= need - 1e-6, `${id} ${dist} < ${need}`);
    }
}

test('an old landscape layout puts crouch beside dodge, not on parry', () => {
    for (const screen of [
        { w: 844, h: 390 },
        { w: 2048, h: 930 }
    ]) {
        const half = halves(screen.w);
        const spot = crouchSpot(OLD, half, screen);
        clearOf(spot, screen, half);
        const dist = q => Math.hypot((spot.x - q.x) * screen.w, (spot.y - q.y) * screen.h);
        assert.ok(dist(OLD['btn-dash']) < dist(OLD['btn-parry']));
        assert.ok(Math.abs(spot.x - 0.7753) > 0.04);
        assert.equal(OLD['btn-parry'].x, 0.7764);
        assert.equal(spot.s, 1);
    }
});
