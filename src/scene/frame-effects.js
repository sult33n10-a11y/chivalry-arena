import { sfx } from '../audio/sfx.js';
import { tmpV } from '../combat/outcome.js';
import { clamp, easeOut } from '../core/math.js';
import { G } from '../core/shared.js';
import { $ } from '../core/storage.js';
import { rayTraceUniforms, sandRipples, torchFlames, torchLights } from './arena.js';
import { effekseerRings, particles } from './particles.js';
import { camera, scene } from './renderer.js';

export function updateEffects(dt) {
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
            scene.remove(p.mesh);
            particles.splice(i, 1);
            continue;
        }
        p.vel.y -= 16 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        tmpV.copy(p.mesh.position).add(p.vel);
        p.mesh.lookAt(tmpV);
        p.mesh.scale.setScalar(clamp(p.life / p.maxLife, 0.05, 1));
    }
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
    torchFlames.forEach(f => {
        const w = Math.sin(G.clock * 11 + f.phase) * 0.5 + Math.sin(G.clock * 17.3 + f.phase * 2) * 0.5;
        f.mesh.scale.set(1 + w * 0.12, 1 + w * 0.22, 1 + w * 0.12);
        f.mesh.position.y = f.baseY + w * 0.04;
    });
    torchLights.forEach(t => {
        t.light.intensity = 1.5 + Math.sin(G.clock * 9 + t.phase) * 0.22 + Math.sin(G.clock * 21 + t.phase) * 0.12;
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
