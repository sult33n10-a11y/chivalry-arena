import { fighters } from '../combat/knight.js';
import { tmpV, tmpV2 } from '../combat/outcome.js';
import { pillarBetween } from '../combat/physics.js';
import { angDiff } from '../core/math.js';
import { G } from '../core/shared.js';
import { $ } from '../core/storage.js';
import { ARENA_RADIUS } from './arena.js';
import { camera } from './renderer.js';
import { put } from '../ui/hud.js';

export let camPos, camLook;

        export function updateCamera(dt) {
            if (G.demo) {
                const a = G.clock * 0.13; camera.position.set(Math.sin(a) * 7.6, 2.9, Math.cos(a) * 7.6); camera.lookAt(0, 1.1, 0); return;
            }
            let who = G.player; if (!G.player.alive) { if (G.ally && G.ally.alive) who = G.ally; else { const live = fighters.find(f => f.alive); if (live) who = live; } } const T = who.target;
            if (T) G.camYaw += angDiff(Math.atan2(T.pos.x - who.pos.x, T.pos.z - who.pos.z), G.camYaw) * (1 - Math.exp(-5.5 * dt));
            const tall = innerWidth < innerHeight, s = Math.sin(G.camYaw), c = Math.cos(G.camYaw);
            let back = tall ? 5.0 : 4.3; const side = tall ? 2.0 : 2.3, up = tall ? 3.05 : 2.6;
            // لا تخترق الكاميرا السور أو الأعمدة
            for (let i = 0; i < 12; i++) {
                const x = who.pos.x - s * back - c * side, z = who.pos.z - c * back + s * side;
                if (Math.hypot(x, z) < ARENA_RADIUS - 0.5 && !pillarBetween(who.pos, { x, z })) break; back -= 0.25;
            }
            tmpV.set(who.pos.x - s * back - c * side, who.pos.y + up + (4.1 - Math.min(4.1, back)) * 0.45, who.pos.z - c * back + s * side);
            const d = T ? Math.min(6, who.pos.distanceTo(T.pos)) : 3;
            tmpV2.set(who.pos.x + s * d * 0.6, who.pos.y + (tall ? 0.75 : 1.05), who.pos.z + c * d * 0.6);
            const k = G.camReady ? 1 - Math.exp(-11 * dt) : 1; G.camReady = true;
            camPos.lerp(tmpV, k); camLook.lerp(tmpV2, k); camera.position.copy(camPos);
            if (G.shakeAmt > 0.002) { camera.position.x += (Math.random() - 0.5) * G.shakeAmt * 0.4; camera.position.y += (Math.random() - 0.5) * G.shakeAmt * 0.4; }
            camera.lookAt(camLook);
        }
        export function updateMarkers() {
            const ret = $('lock-reticle'), th = $('threat-indicator'), T = G.player.target, fight = G.phase === 'fight' && G.player.alive && !G.paused;
            const on = fight && T && T.alive; ret.classList.toggle('hidden', !on);
            if (on) {
                tmpV.copy(T.pos).setY(T.pos.y + 1.3).project(camera);
                ret.style.left = (tmpV.x * 0.5 + 0.5) * innerWidth + 'px'; ret.style.top = (-tmpV.y * 0.5 + 0.5) * innerHeight + 'px';
                put('lock-enemy-label', T.name); ret.classList.toggle('danger', T.st === 'windup');
            }
            const foe = fight && fighters.find(f => f.team !== G.player.team && f !== T && f.target === G.player && (f.st === 'windup' || f.st === 'active') && f.pos.distanceTo(G.player.pos) < 3.8);
            th.classList.toggle('hidden', !foe);
            if (foe) {
                const rel = angDiff(G.camYaw, Math.atan2(foe.pos.x - G.player.pos.x, foe.pos.z - G.player.pos.z));
                const a = $('threat-arrow'); a.style.left = 50 + Math.sin(rel) * 30 + '%'; a.style.top = 50 - Math.cos(rel) * 20 + '%';
                a.querySelector('svg').style.transform = `rotate(${rel}rad)`;
            }
        }

export function setup1() {
        // ============================================================
        // 10. الكاميرا والمؤشرات
        // ============================================================
        G.camYaw = 0;
        G.camReady = false;
        camPos = new THREE.Vector3();
        camLook = new THREE.Vector3();
}
