import { current, getTerrainHeight, sandRipples } from './arena.js';
import { MAPS } from '../data/maps.js';
import { G } from '../core/shared.js';
import { camera, scene } from './renderer.js';

export let particles, effekseerRings, sparkGeo, rippleGeo, rippleMat;

export let sparkMesh;
const SPARK_MAX = 48;
const vecPool = [];
function allocVec() {
    return vecPool.pop() || new THREE.Vector3();
}
export function releaseSpark(p) {
    if (!p) return;
    if (vecPool.length < 96) {
        vecPool.push(p.pos, p.vel);
    }
}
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
        const vel = allocVec()
            .set((Math.random() - 0.5) * 2, Math.random() * 1.4 + 0.3, (Math.random() - 0.5) * 2)
            .normalize()
            .multiplyScalar(speed * (0.45 + Math.random() * 0.75));
        particles.push({ pos: allocVec().copy(pos), vel, life: 0.32 + Math.random() * 0.22, maxLife: 0.5 });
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
    while (effekseerRings.length >= 1) {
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
    while (sandRipples.length >= 1) {
        const old = sandRipples.shift();
        scene.remove(old.mesh);
    }
    const floor = MAPS[current]?.floor;
    const tint = floor === 'grass' ? 0x6a5a38 : floor === 'ash' ? 0x6a5048 : floor === 'cobble' ? 0x8a8074 : 0xc8ae80;
    const mat = rippleMat.clone();
    mat.color.setHex(tint);
    mat.opacity = 0.42;
    const m = new THREE.Mesh(rippleGeo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, getTerrainHeight(x, z) + 0.03, z);
    m.scale.setScalar(1.35);
    scene.add(m);
    sandRipples.push({ mesh: m, life: 1.6 });
}

export function setup1() {
    // ============================================================
    // 3. PARTICLE SYSTEM (20. Sparks + 22. Sand + 26. Effekseer Shockwaves)
    // ============================================================
    particles = [];
    effekseerRings = [];
    sparkGeo = new THREE.BoxGeometry(0.045, 0.045, 0.16);
    rippleGeo = new THREE.CircleGeometry(0.28, 12);
    rippleMat = new THREE.MeshBasicMaterial({ color: 0xc2a878, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
}

// Light stylised bleeding. Cuts only. A fixed pool, no per-frame allocation, and its own dice so the fight stays the same.
const DROP_MAX = 18;
const MARK_MAX = 12;
const drops = [];
const marks = [];
let dropMesh, markMesh, bloodDummy;
let dropCursor = 0,
    markCursor = 0,
    bloodSeed = 1;
function bloodRand() {
    bloodSeed = (Math.imul(bloodSeed, 1664525) + 1013904223) >>> 0;
    return bloodSeed / 4294967296;
}
function ensureBlood() {
    if (dropMesh) return;
    for (let i = 0; i < DROP_MAX; i++) drops.push({ on: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0 });
    for (let i = 0; i < MARK_MAX; i++) marks.push({ on: 0, x: 0, y: 0, z: 0, s: 0.2 });
    dropMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 5, 4), new THREE.MeshBasicMaterial({ color: 0x7a1822, toneMapped: false }), DROP_MAX);
    markMesh = new THREE.InstancedMesh(
        new THREE.CircleGeometry(0.7, 8),
        new THREE.MeshBasicMaterial({ color: 0x5c1018, toneMapped: false, transparent: true, opacity: 0.82, depthWrite: false, side: THREE.DoubleSide }),
        MARK_MAX
    );
    dropMesh.frustumCulled = markMesh.frustumCulled = false;
    dropMesh.count = markMesh.count = 0;
    scene.add(dropMesh);
    scene.add(markMesh);
    bloodDummy = new THREE.Object3D();
}
function spillMark(x, z, size) {
    const m = marks[markCursor];
    markCursor = (markCursor + 1) % MARK_MAX;
    m.on = 1;
    m.x = x;
    m.z = z;
    m.s = size;
    m.y = getTerrainHeight(x, z) + 0.035;
}
export function spawnBlood(pos, heavy) {
    if (G.bloodOn === false || !pos) return;
    ensureBlood();
    const n = heavy ? 4 : 2;
    for (let i = 0; i < n; i++) {
        const d = drops[dropCursor];
        dropCursor = (dropCursor + 1) % DROP_MAX;
        d.on = 1;
        d.x = pos.x + (bloodRand() - 0.5) * 0.22;
        d.y = pos.y + 0.05;
        d.z = pos.z + (bloodRand() - 0.5) * 0.22;
        d.vx = (bloodRand() - 0.5) * 1.2;
        d.vy = 0.8 + bloodRand();
        d.vz = (bloodRand() - 0.5) * 1.2;
        d.life = 0.5;
    }
    spillMark(pos.x, pos.z, heavy ? 0.7 : 0.45);
}
export function spawnBloodPool(x, z) {
    if (G.bloodOn === false) return;
    ensureBlood();
    spillMark(x, z, 1.05);
}
export function clearBlood() {
    for (const d of drops) d.on = 0;
    for (const m of marks) m.on = 0;
}
export function updateBlood(dt) {
    if (!dropMesh) return;
    const show = G.bloodOn !== false;
    dropMesh.visible = markMesh.visible = show;
    if (!show) return;
    const dummy = bloodDummy;
    let count = 0;
    for (let i = 0; i < DROP_MAX; i++) {
        const d = drops[i];
        if (!d.on) continue;
        d.life -= dt;
        d.vy -= 8 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.y <= getTerrainHeight(d.x, d.z) + 0.06 || d.life <= 0) {
            if (d.life > 0) spillMark(d.x, d.z, 0.28);
            d.on = 0;
            continue;
        }
        dummy.position.set(d.x, d.y, d.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(0.7 + d.life);
        dummy.updateMatrix();
        dropMesh.setMatrixAt(count++, dummy.matrix);
    }
    dropMesh.count = count;
    dropMesh.instanceMatrix.needsUpdate = true;
    count = 0;
    for (let i = 0; i < MARK_MAX; i++) {
        const m = marks[i];
        if (!m.on) continue;
        dummy.position.set(m.x, m.y, m.z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.setScalar(m.s);
        dummy.updateMatrix();
        markMesh.setMatrixAt(count++, dummy.matrix);
    }
    markMesh.count = count;
    markMesh.instanceMatrix.needsUpdate = true;
}
