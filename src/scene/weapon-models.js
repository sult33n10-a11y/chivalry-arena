import { brass, leather, steel } from './knight-assets.js';

const B = () => globalThis.BABYLON;

export const MODELS = {};

function matFor(scene, color) {
    const m = steel.clone('blade');
    if (color) m.albedoColor = new (B().Color3)(((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255);
    void scene;
    return m;
}

export function buildWeapon(kind, parent) {
    const scene = parent.getScene();
    const blade = B().MeshBuilder.CreateBox('blade', { width: 0.045, height: kind === 'spear' || kind === 'halberd' ? 1.7 : 1.05, depth: 0.012 }, scene);
    blade.material = matFor(scene);
    blade.parent = parent;
    blade.position.y = 0.55;
    const grip = B().MeshBuilder.CreateCylinder('grip', { height: 0.22, diameter: 0.035 }, scene);
    grip.material = leather;
    grip.parent = parent;
    const guard = B().MeshBuilder.CreateBox('guard', { width: 0.22, height: 0.025, depth: 0.03 }, scene);
    guard.material = brass;
    guard.parent = parent;
    guard.position.y = 0.12;
    return parent;
}

export function buildShield(kind) {
    const scene = globalThis.BABYLON.EngineStore.LastCreatedScene;
    const size = kind === 'large' ? 0.62 : kind === 'medium' ? 0.48 : 0.34;
    const shield = B().MeshBuilder.CreateCylinder('shield', { height: 0.05, diameter: size, tessellation: 16 }, scene);
    shield.rotation.x = Math.PI / 2;
    shield.material = steel;
    return shield;
}
