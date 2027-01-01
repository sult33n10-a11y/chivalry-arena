// Ambient motion only. Nothing here changes combat, collision, or timing.
import './three.js';
import { G } from '../core/shared.js';
import { world } from './arena.js';

const dummy = new THREE.Object3D();
const mat = new THREE.Matrix4();
const pos = new THREE.Vector3();
const quat = new THREE.Quaternion();
const scl = new THREE.Vector3();
const extra = new THREE.Quaternion();
const euler = new THREE.Euler();

export function rememberLife(mesh, kind) {
    if (!mesh?.isInstancedMesh) return mesh;
    const bases = [];
    for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, mat);
        mat.decompose(pos, quat, scl);
        bases.push({ p: pos.clone(), q: quat.clone(), s: scl.clone(), phase: i * 0.73 });
    }
    mesh.userData.life = kind;
    mesh.userData.bases = bases;
    return mesh;
}

export function tickLife() {
    if (!world) return;
    const live = G.quality > 0;
    world.traverse(mesh => {
        if (mesh.userData.waterTime) mesh.userData.waterTime.value = G.clock;
        if (mesh.userData.waterNormal) {
            mesh.userData.waterNormal.offset.x = (G.clock * 0.04) % 1;
            mesh.userData.waterNormal.offset.y = (G.clock * 0.015) % 1;
        }
        if (!mesh.userData?.life || !mesh.userData.bases) return;
        if (mesh.userData.fx && !live) {
            mesh.visible = false;
            return;
        }
        mesh.visible = true;
        if (!live && mesh.userData.life !== 'smoke') return;
        const bases = mesh.userData.bases;
        const kind = mesh.userData.life;
        for (let i = 0; i < bases.length; i++) {
            const b = bases[i];
            dummy.position.copy(b.p);
            dummy.quaternion.copy(b.q);
            dummy.scale.copy(b.s);
            const w = Math.sin(G.clock * (kind === 'banner' ? 2.4 : 1.3) + b.phase);
            if (kind === 'banner') {
                euler.set(0, w * 0.18, w * 0.08);
                extra.setFromEuler(euler);
                dummy.quaternion.multiply(extra);
                dummy.scale.x *= 1 + w * 0.04;
            } else if (kind === 'tree') {
                euler.set(w * 0.035, 0, Math.cos(G.clock * 1.1 + b.phase) * 0.03);
                extra.setFromEuler(euler);
                dummy.quaternion.multiply(extra);
            } else if (kind === 'smoke') {
                const rise = (G.clock * 0.35 + b.phase) % 1;
                dummy.position.y = b.p.y + rise * 1.6;
                dummy.scale.setScalar(b.s.x * (0.45 + rise * 0.9));
            } else if (kind === 'dust') {
                dummy.position.x = b.p.x + Math.sin(G.clock * 0.7 + b.phase) * 0.8;
                dummy.position.z = b.p.z + Math.cos(G.clock * 0.5 + b.phase) * 0.6;
            }
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
    });
}
