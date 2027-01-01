import { getTerrainHeight, sandRipples } from './arena.js';
import { scene } from './renderer.js';

const B = () => globalThis.BABYLON;
const drops = [];
const marks = [];
let dropMesh, markMesh;

function ensureBlood() {
    if (dropMesh) return;
    dropMesh = B().MeshBuilder.CreateSphere('blood', { diameter: 0.12, segments: 4 }, scene);
    const mat = new (B().StandardMaterial)('bloodMat', scene);
    mat.disableLighting = true;
    mat.emissiveColor = new (B().Color3)(0.42, 0.0, 0.03);
    dropMesh.material = mat;
    dropMesh.isVisible = false;
    markMesh = B().MeshBuilder.CreateDisc('mark', { radius: 0.45, tessellation: 12 }, scene);
    markMesh.rotation.x = Math.PI / 2;
    const mm = new (B().StandardMaterial)('markMat', scene);
    mm.disableLighting = true;
    mm.emissiveColor = new (B().Color3)(0.29, 0.0, 0.02);
    mm.alpha = 0.85;
    markMesh.material = mm;
    markMesh.isVisible = false;
}

export function spawnBlood(pos, heavy) {
    ensureBlood();
    const n = heavy ? 8 : 4;
    for (let i = 0; i < n; i++) {
        const bit = dropMesh.createInstance('drop');
        bit.position.set(pos.x, pos.y + 1, pos.z);
        drops.push({ mesh: bit, life: 0.7, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random(), vz: (Math.random() - 0.5) * 2 });
    }
    const mark = markMesh.createInstance('pool');
    mark.position.set(pos.x, getTerrainHeight(pos.x, pos.z) + 0.03, pos.z);
    marks.push(mark);
    if (marks.length > 16) marks.shift()?.dispose();
}

export function spawnBloodPool(pos) {
    spawnBlood(pos, false);
}
export function clearBlood() {
    for (const d of drops) d.mesh.dispose();
    for (const m of marks) m.dispose();
    drops.length = 0;
    marks.length = 0;
}
export function updateBlood(dt) {
    for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.life -= dt;
        d.vy -= 9 * dt;
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt;
        d.mesh.position.z += d.vz * dt;
        if (d.life <= 0) {
            d.mesh.dispose();
            drops.splice(i, 1);
        }
    }
}
export function spawnSparks(pos, color, count) {
    ensureBlood();
    for (let i = 0; i < Math.min(count || 6, 10); i++) {
        const bit = dropMesh.createInstance('spark');
        bit.position.set(pos.x, (pos.y || 1) + 1, pos.z);
        drops.push({ mesh: bit, life: 0.25, vx: (Math.random() - 0.5) * 4, vy: 2, vz: (Math.random() - 0.5) * 4 });
    }
    void color;
}
export function spawnEffekseerRing() {}
export function spawnSandRipple(x, z) {
    sandRipples.push({ x, z, life: 1 });
    if (sandRipples.length > 8) sandRipples.shift();
}
export function drawSparks() {}
export function releaseSpark() {}
export const particles = [];
export const effekseerRings = [];

export function setup1() {}
