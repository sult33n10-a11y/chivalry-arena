import { getTerrainHeight, sandRipples } from './arena.js';
import { camera, scene } from './renderer.js';

export let particles, effekseerRings, sparkGeo, rippleGeo, rippleMat;


        export function spawnSparks(pos, color = 0xffd166, count = 16, speed = 8) {
            const mat = new THREE.MeshBasicMaterial({ color });
            for (let i = 0; i < count; i++) {
                const m = new THREE.Mesh(sparkGeo, mat);
                m.position.copy(pos);
                const vel = new THREE.Vector3(
                    (Math.random() - 0.5) * 2,
                    Math.random() * 1.4 + 0.3,
                    (Math.random() - 0.5) * 2
                ).normalize().multiplyScalar(speed * (0.45 + Math.random() * 0.75));
                scene.add(m);
                particles.push({ mesh: m, vel, life: 0.32 + Math.random() * 0.22, maxLife: 0.5 });
            }
        }

        // 26. Effekseer-inspired Shockwave Burst Ring
        export function spawnEffekseerRing(pos, color = 0x38bdf8, maxScale = 2.8) {
            const m = new THREE.Mesh(
                new THREE.RingGeometry(0.25, 0.48, 24),
                new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
            );
            m.position.copy(pos);
            m.lookAt(camera.position);
            scene.add(m);
            effekseerRings.push({ mesh: m, life: 0.36, maxLife: 0.36, maxScale });
        }

        // 22. Sand Simulation footstep ripple
        export function spawnSandRipple(x, z) {
            if (sandRipples.length > 26) {
                const old = sandRipples.shift();
                scene.remove(old.mesh);
            }
            const m = new THREE.Mesh(rippleGeo, rippleMat.clone());
            m.rotation.x = -Math.PI / 2;
            m.position.set(x, getTerrainHeight(x, z) + 0.03, z);
            scene.add(m);
            sandRipples.push({ mesh: m, life: 2.2 });
        }

export function setup1() {
        // ============================================================
        // 3. PARTICLE SYSTEM (20. Sparks + 22. Sand + 26. Effekseer Shockwaves)
        // ============================================================
        particles = [];
        effekseerRings = [];
        sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.24);
        rippleGeo = new THREE.RingGeometry(0.18, 0.36, 16);
        rippleMat = new THREE.MeshBasicMaterial({ color: 0x5c4734, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
}
