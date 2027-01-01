import { METALS, skinById } from '../data/cosmetics.js';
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
    if (!k?.model) return;
    const key = JSON.stringify([look, clearTeams, opponent]);
    if (key === k.lookKey) return;
    k.lookKey = key;
    const team = TEAM[clearTeams && opponent ? 'red' : k.team] || TEAM.blue;
    const skin = look && skinById(look.skin);
    const metalId = look?.metal || skin?.colors.metal || 'steel';
    const metal = METALS.find(m => m.id === metalId) || METALS[0];
    for (const mesh of k.metalMeshes || []) {
        const cloth = /primitive0|skin/i.test(mesh.name);
        tint(mesh, cloth ? team.spark : metal.color, cloth ? 0.08 : 0.86, cloth ? 0.78 : 0.36);
    }
    for (const tab of k.tabards || []) tint(tab, team.spark, 0, 0.88);
}

export function applyRankPieces() {}
