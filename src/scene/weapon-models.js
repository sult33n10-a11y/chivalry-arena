import { brass, leather, steel } from './knight-assets.js';

const B = () => globalThis.BABYLON;

export const MODELS = {};

function metal(color) {
    const m = steel.clone('blade');
    if (color) m.albedoColor = new (B().Color3)(((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255);
    m.metallic = 0.92;
    m.roughness = 0.28;
    return m;
}

function add(parent, mesh, y = 0) {
    mesh.parent = parent;
    mesh.position.y = y;
    mesh.material = mesh.material || metal();
    return mesh;
}

export function buildWeapon(kind, parent) {
    const scene = parent.getScene();
    const bladeMat = metal();
    const grip = B().MeshBuilder.CreateCylinder('grip', { height: kind === 'dagger' ? 0.14 : 0.24, diameter: 0.034 }, scene);
    grip.material = leather;
    grip.parent = parent;
    const guard = B().MeshBuilder.CreateBox('guard', { width: kind === 'spear' || kind === 'halberd' ? 0.08 : 0.26, height: 0.028, depth: 0.04 }, scene);
    guard.material = brass;
    guard.parent = parent;
    guard.position.y = 0.13;

    if (kind === 'spear' || kind === 'halberd') {
        const shaft = B().MeshBuilder.CreateCylinder('shaft', { height: 1.35, diameter: 0.035 }, scene);
        shaft.material = leather;
        add(parent, shaft, 0.7);
        const tip = B().MeshBuilder.CreateCylinder('tip', { height: 0.28, diameterTop: 0.002, diameterBottom: 0.05 }, scene);
        tip.material = bladeMat;
        add(parent, tip, 1.42);
        if (kind === 'halberd') {
            const axe = B().MeshBuilder.CreateBox('axehead', { width: 0.28, height: 0.16, depth: 0.03 }, scene);
            axe.material = bladeMat;
            add(parent, axe, 1.22);
            axe.position.x = 0.12;
        }
        return parent;
    }
    if (kind === 'axe') {
        const haft = B().MeshBuilder.CreateCylinder('haft', { height: 0.95, diameter: 0.038 }, scene);
        haft.material = leather;
        add(parent, haft, 0.5);
        const head = B().MeshBuilder.CreateBox('axehead', { width: 0.32, height: 0.2, depth: 0.04 }, scene);
        head.material = bladeMat;
        add(parent, head, 0.92);
        head.position.x = 0.1;
        return parent;
    }
    if (kind === 'mace' || kind === 'maul') {
        const haft = B().MeshBuilder.CreateCylinder('haft', { height: kind === 'maul' ? 1.05 : 0.72, diameter: 0.04 }, scene);
        haft.material = leather;
        add(parent, haft, kind === 'maul' ? 0.55 : 0.4);
        const head = B().MeshBuilder.CreateSphere('head', { diameter: kind === 'maul' ? 0.28 : 0.16, segments: 8 }, scene);
        head.material = bladeMat;
        add(parent, head, kind === 'maul' ? 1.08 : 0.78);
        return parent;
    }
    const len = kind === 'dagger' ? 0.32 : kind === 'greatsword' ? 0.98 : kind === 'longsword' ? 0.82 : kind === 'falchion' ? 0.7 : 0.64;
    const width = kind === 'falchion' ? 0.07 : kind === 'greatsword' ? 0.07 : 0.048;
    const blade = B().MeshBuilder.CreateBox('blade', { width, height: len, depth: 0.012 }, scene);
    blade.material = bladeMat;
    add(parent, blade, 0.16 + len / 2);
    const tip = B().MeshBuilder.CreateCylinder('tip', { height: 0.12, diameterTop: 0.002, diameterBottom: width }, scene);
    tip.material = bladeMat;
    add(parent, tip, 0.16 + len + 0.04);
    return parent;
}

export function buildShield(kind) {
    const scene = globalThis.BABYLON.EngineStore.LastCreatedScene;
    const size = kind === 'large' ? 0.7 : kind === 'medium' ? 0.52 : 0.36;
    const shield = B().MeshBuilder.CreateCylinder('shield', { height: 0.05, diameter: size, tessellation: 18 }, scene);
    shield.rotation.x = Math.PI / 2;
    const m = steel.clone('shield');
    m.metallic = 0.7;
    m.roughness = 0.4;
    shield.material = m;
    const rim = B().MeshBuilder.CreateTorus('rim', { diameter: size, thickness: 0.03 }, scene);
    rim.parent = shield;
    rim.material = brass;
    return shield;
}
