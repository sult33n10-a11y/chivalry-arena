import { METALS, skinById } from '../data/cosmetics.js';
import { scene } from './renderer.js';
import { TEAM } from './knight-assets.js';

const B = () => globalThis.BABYLON;

function tint(mesh, hex, metallic, roughness) {
    if (!mesh?.material) return;
    const m = mesh.material;
    m.albedoColor = new (B().Color3)(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
    if (m.metallic !== undefined) {
        m.metallic = metallic;
        m.roughness = roughness;
    }
}

export function lookParts(k) {
    return k.metalMeshes || [];
}

export function applyLook(k, look, { clearTeams = false, opponent = false } = {}) {
    if (!k) return;
    const key = JSON.stringify([look, clearTeams, opponent]);
    k.pendingLook = { look, clearTeams, opponent };
    if (key === k.lookKey && k.model) return;
    k.lookKey = key;
    if (!k.model) return;
    const team = TEAM[clearTeams && opponent ? 'red' : k.team] || TEAM.blue;
    const skin = look && skinById(look.skin);
    const metalId = look?.metal || skin?.colors.metal || 'steel';
    const metal = METALS.find(m => m.id === metalId) || METALS[0];
    for (const mesh of k.metalMeshes || []) {
        const cloth = /primitive0|skin/i.test(mesh.name);
        tint(mesh, cloth ? team.spark : metal.color, cloth ? 0.08 : 0.86, cloth ? 0.78 : 0.36);
    }
    for (const tab of k.tabards || []) tint(tab, team.spark, 0, 0.88);
    if (k.helmetExtra) k.helmetExtra.dispose();
    const pieces = look && skinById(look.skin)?.pieces;
    if (pieces?.helmet === 'turban' || pieces?.helmet === 'hood' || pieces?.helmet === 'wings') {
        const extra = B().MeshBuilder.CreateTorus('helm-extra', { diameter: 0.28, thickness: 0.06 }, scene);
        extra.parent = k.model;
        extra.position.y = 1.55;
        k.helmetExtra = extra;
        k.helmetExtra.children = [extra];
    } else k.helmetExtra = null;
}

export function applyRankPieces(k, rank = 0) {
    if (!k) return;
    k.rank = rank;
    if (rank >= 11 && k.arms) for (const a of k.arms) a.pad.scale.x = Math.max(a.pad.scale.x, 1.12);
    if (rank >= 12 && k.plume) {
        k.plume.visible = true;
        k.plume.scale.x = Math.max(k.plume.scale.x, 1.45);
    }
}
