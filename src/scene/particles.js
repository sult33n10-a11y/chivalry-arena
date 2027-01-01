import { getTerrainHeight, sandRipples } from './arena.js';
import { scene } from './renderer.js';
import { G } from '../core/shared.js';

const B = () => globalThis.BABYLON;
const drops = [];
const marks = [];
const rings = [];
let dropMesh, markMesh, sparkMesh, ringMesh;

function ensureBlood() {
    if (dropMesh) return;
    dropMesh = B().MeshBuilder.CreateSphere('blood', { diameter: 0.11, segments: 4 }, scene);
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
    sparkMesh = B().MeshBuilder.CreateSphere('spark', { diameter: 0.06, segments: 3 }, scene);
    const sm = new (B().StandardMaterial)('sparkMat', scene);
    sm.disableLighting = true;
    sm.emissiveColor = new (B().Color3)(1, 0.78, 0.32);
    sparkMesh.material = sm;
    sparkMesh.isVisible = false;
    ringMesh = B().MeshBuilder.CreateTorus('hitRing', { diameter: 0.4, thickness: 0.05, tessellation: 16 }, scene);
    const rm = new (B().StandardMaterial)('ringMat', scene);
    rm.disableLighting = true;
    rm.emissiveColor = new (B().Color3)(0.85, 0.7, 0.32);
    rm.alpha = 0.8;
    ringMesh.material = rm;
    ringMesh.isVisible = false;
}

export function spawnBlood(pos, heavy) {
    ensureBlood();
    const n = Math.round((heavy ? 10 : 5) * (G.fxScale || 1));
    for (let i = 0; i < n; i++) {
        const bit = dropMesh.createInstance('drop');
        bit.position.set(pos.x, pos.y + 1, pos.z);
        drops.push({ mesh: bit, life: 0.7, vx: (Math.random() - 0.5) * 2.4, vy: 2.2 + Math.random(), vz: (Math.random() - 0.5) * 2.4 });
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
    for (const r of rings) r.mesh.dispose();
    drops.length = 0;
    marks.length = 0;
    rings.length = 0;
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
    for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.life -= dt;
        const s = 1 + (1 - r.life / r.max) * r.scale;
        r.mesh.scaling.setAll(s);
        r.mesh.visibility = Math.max(0, r.life / r.max);
        if (r.life <= 0) {
            r.mesh.dispose();
            rings.splice(i, 1);
        }
    }
}
export function spawnSparks(pos, color, count) {
    ensureBlood();
    const n = Math.min(Math.round(count || 6), 14);
    const hex = color ?? 0xffcc66;
    sparkMesh.material.emissiveColor = new (B().Color3)(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
    for (let i = 0; i < n; i++) {
        const bit = sparkMesh.createInstance('spark');
        bit.position.set(pos.x, (pos.y || 1) + 1, pos.z);
        drops.push({ mesh: bit, life: 0.28, vx: (Math.random() - 0.5) * 5, vy: 2.4 + Math.random(), vz: (Math.random() - 0.5) * 5 });
    }
}
export function spawnEffekseerRing(pos, color, scale) {
    ensureBlood();
    const mesh = ringMesh.clone('ring');
    mesh.isVisible = true;
    mesh.position.set(pos.x, (pos.y || 1) + 0.2, pos.z);
    mesh.rotation.x = Math.PI / 2;
    if (color) {
        mesh.material = ringMesh.material.clone('ringMat');
        mesh.material.emissiveColor = new (B().Color3)(((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255);
    }
    rings.push({ mesh, life: 0.28, max: 0.28, scale: scale || 2.4 });
}
export function spawnSandRipple(x, z) {
    sandRipples.push({ x, z, life: 1 });
    if (sandRipples.length > 8) sandRipples.shift();
}
export function drawSparks() {}
export function releaseSpark() {}
export const particles = [];
export const effekseerRings = [];

export function setup1() {}
