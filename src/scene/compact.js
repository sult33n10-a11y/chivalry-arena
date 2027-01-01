// Merge meshes that share a material and never move on their own, so six knights stay inside the draw-call budget.
import { brass } from './knight-assets.js';
function bake(mesh, rootInverse) {
    const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    mesh.updateWorldMatrix(true, false);
    const local = new THREE.Matrix4().multiplyMatrices(rootInverse, mesh.matrixWorld);
    geo.applyMatrix4(local);
    return geo;
}

function mergeGeos(geos) {
    let count = 0;
    for (const g of geos) count += g.attributes.position.count;
    const position = new Float32Array(count * 3);
    const normal = new Float32Array(count * 3);
    let offset = 0;
    for (const g of geos) {
        position.set(g.attributes.position.array, offset * 3);
        if (g.attributes.normal) normal.set(g.attributes.normal.array, offset * 3);
        offset += g.attributes.position.count;
        g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(position, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    return out;
}

// Fold a child mesh into its parent when they share a material. The parent keeps moving as one piece.
function foldChildren(mesh) {
    const kids = mesh.children.filter(c => c.isMesh && !c.isInstancedMesh && c.material === mesh.material);
    if (!kids.length) return;
    mesh.updateWorldMatrix(true, true);
    const inverse = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
    const geos = [mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()];
    for (const kid of kids) {
        geos.push(bake(kid, inverse));
        mesh.remove(kid);
    }
    mesh.geometry = mergeGeos(geos);
}

// `keep` meshes stay separate because animation or a look change moves them.
export function compact(root, keep = new Set()) {
    root.updateWorldMatrix(true, true);
    const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const groups = new Map();
    const doomed = [];
    const visit = node => {
        for (const mesh of node.children) {
            if (keep.has(mesh)) continue;
            if (mesh.isMesh && !mesh.isInstancedMesh && !mesh.userData.keep && !mesh.children.some(c => c.isMesh)) {
                const key = mesh.material.uuid + (mesh.castShadow ? ':s' : '');
                if (!groups.has(key)) groups.set(key, []);
                groups.get(key).push(mesh);
            } else if (!mesh.isMesh) visit(mesh);
        }
    };
    visit(root);
    for (const list of groups.values()) {
        if (list.length < 2) continue;
        const merged = new THREE.Mesh(mergeGeos(list.map(m => bake(m, inverse))), list[0].material);
        merged.castShadow = list[0].castShadow;
        merged.userData.keep = true;
        root.add(merged);
        doomed.push(...list);
    }
    for (const mesh of doomed) mesh.parent?.remove(mesh);
    root.traverse(mesh => {
        if (mesh.isMesh && !mesh.isInstancedMesh) foldChildren(mesh);
    });
}

function mergeCloth(k) {
    const groups = [
        ['tabards', k.tabards],
        ['emblems', k.emblems],
        ['bands', k.bands]
    ];
    for (const [name, list] of groups) {
        const live = list.filter(m => m && m.parent);
        if (live.length < 2) continue;
        const parent = live[0].parent;
        if (live.some(m => m.parent !== parent || m.material !== live[0].material)) continue;
        parent.updateWorldMatrix(true, true);
        const inverse = new THREE.Matrix4().copy(parent.matrixWorld).invert();
        const merged = new THREE.Mesh(mergeGeos(live.map(m => bake(m, inverse))), live[0].material);
        merged.castShadow = true;
        merged.userData.keep = true;
        parent.add(merged);
        for (const m of live) m.parent.remove(m);
        if (name === 'tabards') k.tabards = [merged];
        else k[name] = [merged];
    }
}

export function compactKnight(k, torso = true) {
    // cloth and team marks are recolored, so they stay separate; metal can merge and is recolored afterwards
    const keep = new Set([k.visorSlitMesh, k.blob, k.lining, ...(k.skirts || []), ...k.tabards, ...k.emblems, ...k.bands, k.plume.children[0]]);
    for (const a of k.arms) {
        keep.add(a.up);
        keep.add(a.lo);
        keep.add(a.joint);
        keep.add(a.hand);
        keep.add(a.pad);
    }
    for (const l of k.legs) {
        keep.add(l.up);
        keep.add(l.lo);
        keep.add(l.joint);
        keep.add(l.boot);
    }
    // looks recolor these, so they cannot be baked into one mesh
    if (torso) {
        compact(k.torso, keep);
        compact(k.fall, keep);
        compact(k.head, new Set([...k.visor, k.visorSlitMesh]));
        k.root.traverse(mesh => {
            if (mesh.isMesh && !mesh.isInstancedMesh) foldChildren(mesh);
        });
        for (const a of k.arms) a.joint.visible = false;
        for (const l of k.legs) {
            l.joint.visible = false;
            for (const child of l.boot.children) child.visible = false;
        }
        k.visorSlitMesh.visible = false;
        k.blob.visible = false;
        for (const a of k.arms) for (const m of a.pad.children) m.visible = false;
        if (k.emblems?.[1]) k.emblems[1].visible = false;
        if (k.visor?.[1]) k.visor[1].visible = false;
        for (const s of k.skirts || []) s.visible = false;
        mergeCloth(k);
    }
    compact(k.sword, new Set());
    if (k.shield) compact(k.shield, new Set());
    k.sword.traverse(mesh => {
        if (mesh.isMesh) foldChildren(mesh);
    });
}
