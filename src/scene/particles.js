import { getTerrainHeight, sandRipples } from './arena.js';
import { camera, scene } from './renderer.js';

export let particles, effekseerRings, sparkGeo, rippleGeo, rippleMat;

export let sparkMesh;
const SPARK_MAX = 48;
const sparkDummy = () => sparkMesh.userData.dummy || (sparkMesh.userData.dummy = new THREE.Object3D());
export function spawnSparks(pos, color = 0xd8c090, count = 16, speed = 8) {
    if (!sparkMesh) {
        sparkMesh = new THREE.InstancedMesh(sparkGeo, new THREE.MeshBasicMaterial({ color: 0xd8c090 }), SPARK_MAX);
        sparkMesh.frustumCulled = false;
        sparkMesh.count = 0;
        scene.add(sparkMesh);
    }
    sparkMesh.material.color.setHex(color);
    for (let i = 0; i < count && particles.length < SPARK_MAX; i++) {
        const vel = new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.4 + 0.3, (Math.random() - 0.5) * 2)
            .normalize()
            .multiplyScalar(speed * (0.45 + Math.random() * 0.75));
        particles.push({ pos: pos.clone(), vel, life: 0.32 + Math.random() * 0.22, maxLife: 0.5 });
    }
}
export function drawSparks() {
    if (!sparkMesh) return;
    const dummy = sparkDummy();
    particles.forEach((p, i) => {
        dummy.position.copy(p.pos);
        dummy.scale.setScalar(Math.max(0.05, p.life / p.maxLife));
        dummy.updateMatrix();
        sparkMesh.setMatrixAt(i, dummy.matrix);
    });
    sparkMesh.count = particles.length;
    sparkMesh.visible = particles.length > 0;
    sparkMesh.instanceMatrix.needsUpdate = true;
}

// 26. Effekseer-inspired Shockwave Burst Ring
export function spawnEffekseerRing(pos, color = 0x38bdf8, maxScale = 2.8) {
    while (effekseerRings.length >= 2) {
        const old = effekseerRings.shift();
        scene.remove(old.mesh);
        old.mesh.geometry.dispose();
        old.mesh.material.dispose();
    }
    const m = new THREE.Mesh(
        new THREE.RingGeometry(0.25, 0.48, 24),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
    );
    m.position.copy(pos);
    m.lookAt(camera.position);
    scene.add(m);
    effekseerRings.push({ mesh: m, life: 0.36, maxLife: 0.36, maxScale });
}

// 22. Sand Simulation footstep ripple
export function spawnSandRipple(x, z) {
    if (sandRipples.length > 6) {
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
    sparkGeo = new THREE.BoxGeometry(0.045, 0.045, 0.16);
    rippleGeo = new THREE.RingGeometry(0.18, 0.36, 16);
    rippleMat = new THREE.MeshBasicMaterial({ color: 0x4a3c2c, transparent: true, opacity: 0.42, side: THREE.DoubleSide });
}
