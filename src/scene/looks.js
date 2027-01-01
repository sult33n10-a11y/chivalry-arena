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
        if (mesh.material?.albedoTexture) {
            mesh.material.metallic = 0.42;
            mesh.material.roughness = 0.46;
            mesh.material.environmentIntensity = 1.1;
            continue;
        }
        const cloth = /primitive2|skin|mail|fauld|coif/i.test(mesh.name);
        tint(mesh, cloth ? 0x3a4048 : metal.color, cloth ? 0.22 : 0.9, cloth ? 0.58 : 0.3);
        if (mesh.material) mesh.material.environmentIntensity = cloth ? 0.85 : 1.35;
        void team;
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
