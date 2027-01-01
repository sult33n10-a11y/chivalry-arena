import { sfx } from '../audio/sfx.js';
import { tmpV } from '../combat/outcome.js';
import { clamp, easeOut } from '../core/math.js';
import { G } from '../core/shared.js';
import { $ } from '../core/storage.js';
import { rayTraceUniforms, sandRipples, torchFlames, torchLights } from './arena.js';
import { tickLife } from './life.js';
import { fighters } from '../combat/knight.js';
import { GEO, blobMat } from './knight-assets.js';
import { drawSparks, effekseerRings, particles, releaseSpark, updateBlood } from './particles.js';
import { camera, scene } from './renderer.js';

let blobs = null;
function drawBlobs() {
    if (!fighters.length) return;
    if (!blobs || blobs.count < fighters.length) {
        if (blobs) scene.remove(blobs);
        blobs = new THREE.InstancedMesh(GEO.blob, blobMat, Math.max(6, fighters.length));
        blobs.frustumCulled = false;
        scene.add(blobs);
    }
    const dummy = drawBlobs.dummy || (drawBlobs.dummy = new THREE.Object3D());
    fighters.forEach((f, i) => {
        dummy.position.set(f.pos.x, f.pos.y + 0.02, f.pos.z);
        dummy.scale.setScalar(f.alive ? 1 : 0.6);
        dummy.updateMatrix();
        blobs.setMatrixAt(i, dummy.matrix);
    });
    blobs.count = fighters.length;
    blobs.instanceMatrix.needsUpdate = true;
    blobs.visible = G.demo || (G.phase !== 'end' && G.phase !== 'over');
}
export function updateEffects(dt) {
    tickLife();
    drawBlobs();
    if (!G.demo && G.player.alive && G.phase === 'fight' && G.player.hp < 30 && (G.heartT -= dt) <= 0) {
        G.heartT = 0.6 + G.player.hp / 80;
        sfx.playHeart();
    }
    // احمرار تدريجي لأطراف الشاشة تحت 30 صحة
    const hurt = !G.demo && G.player.alive && G.player.hp < 30 ? 0.25 + ((30 - G.player.hp) / 30) * 0.65 : 0;
    $('low-hp').style.opacity = hurt.toFixed(2);
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
            releaseSpark(p);
            particles.splice(i, 1);
            continue;
        }
        p.vel.y -= 16 * dt;
        p.pos.addScaledVector(p.vel, dt);
    }
    drawSparks();
    updateBlood(dt);
    for (let i = effekseerRings.length - 1; i >= 0; i--) {
        const r = effekseerRings[i];
        r.life -= dt;
        if (r.life <= 0) {
            scene.remove(r.mesh);
            r.mesh.geometry.dispose();
            r.mesh.material.dispose();
            effekseerRings.splice(i, 1);
            continue;
        }
        const k = 1 - r.life / r.maxLife;
        r.mesh.scale.setScalar(0.4 + easeOut(k) * r.maxScale);
        r.mesh.material.opacity = 0.9 * (1 - k);
        r.mesh.lookAt(camera.position);
    }
    for (let i = sandRipples.length - 1; i >= 0; i--) {
        const r = sandRipples[i];
        r.life -= dt;
        if (r.life <= 0) {
            scene.remove(r.mesh);
            r.mesh.material.dispose();
            sandRipples.splice(i, 1);
            continue;
        }
        r.mesh.material.opacity = 0.2 * r.life;
        r.mesh.scale.setScalar(1.25 - r.life * 0.12);
    }
    if (torchFlames.mesh) {
        const dummy = torchFlames.dummy || (torchFlames.dummy = new THREE.Object3D());
        torchFlames.forEach(f => {
            const w = Math.sin(G.clock * 11 + f.phase) * 0.5 + Math.sin(G.clock * 17.3 + f.phase * 2) * 0.5;
            dummy.position.set(f.x, f.baseY + w * 0.04, f.z);
            dummy.scale.set(1 + w * 0.12, 1 + w * 0.22, 1 + w * 0.12);
            dummy.updateMatrix();
            torchFlames.mesh.setMatrixAt(f.index, dummy.matrix);
        });
        torchFlames.mesh.instanceMatrix.needsUpdate = true;
    }
    torchLights.forEach(t => {
        t.light.intensity = 2.15 + Math.sin(G.clock * 9 + t.phase) * 0.28 + Math.sin(G.clock * 21 + t.phase) * 0.14;
    });
    rayTraceUniforms.uTime.value = G.clock;
    G.shakeAmt *= Math.exp(-8 * dt);
    G.blurKick *= Math.exp(-7 * dt);
    $('motion-blur-overlay').style.opacity = G.blurKick > 0.03 ? G.blurKick.toFixed(2) : 0;
}

export function setup1() {
    // ============================================================
    // 11. المؤثرات وحلقة اللعب
    // ============================================================
    G.heartT = 0;
}
