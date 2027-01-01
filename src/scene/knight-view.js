// Rigged knight view. Combat state stays in combat/knight.js.
import { Knight, fighters } from '../combat/knight.js';
import { G } from '../core/shared.js';
import { sceneVerdict, sceneWinner } from '../match/verdict.js';
import { TEAM, steel } from './knight-assets.js';
import { scene } from './renderer.js';
import { getTerrainHeight } from './arena.js';
import { shadowGen } from './lighting.js';
import { buildShield, buildWeapon } from './weapon-models.js';
import { applyLook } from './looks.js';

const B = () => globalThis.BABYLON;
let container = null;
const SCALE = 1.86 / 5.58;

function clipFor(k) {
    const speed = Math.hypot(k.vel.x, k.vel.z);
    if (!k.alive || k.st === 'dead') return 'HumanArmature|Death';
    if (k.st === 'dash') return 'HumanArmature|Roll_sword';
    if (k.st === 'hit' || k.st === 'stun') return 'HumanArmature|Idle';
    if (k.st === 'parry' || k.st === 'parryEnd') return 'HumanArmature|Idle_swordLeft';
    if (k.st === 'windup' || k.st === 'active' || k.st === 'recover') return 'HumanArmature|Run_swordAttack';
    if (speed > 2.4) return 'HumanArmature|Run_swordRight';
    if (speed > 0.25) return 'HumanArmature|Walking';
    return 'HumanArmature|Idle_swordRight';
}

function play(k, name) {
    if (k.clip === name || !k.groups) return;
    const next = k.groups.find(g => g.name === name || g.name.startsWith(name + '-'));
    if (!next) return;
    for (const g of k.groups) if (g !== next) g.stop();
    const loop = !name.endsWith('Death') && !name.endsWith('Roll_sword') && !name.endsWith('Run_swordAttack');
    next.start(loop, name.endsWith('Walking') ? 1.15 : 1);
    k.clip = name;
}

function bone(root, name) {
    return root.getChildTransformNodes?.(false).find(n => n.name === name || n.name.startsWith(name + '-')) || null;
}
function fitToBone(node, boneNode) {
    if (!boneNode) return;
    boneNode.computeWorldMatrix(true);
    const s = boneNode.absoluteScaling?.x || boneNode.scaling?.x || 1;
    node.scaling.setAll(1 / Math.max(s, 0.001));
}

export function setup1() {
    const K = Knight;
    K.prototype.build = function build() {
        this.root = new (B().TransformNode)('knight' + this.slot, scene);
        this.groups = [];
        this.clip = '';
        this.ready = false;
        this.trailPts = [];
        this.fall = { rotation: { set() {}, x: 0, z: 0 }, position: { set() {}, y: 0 } };
        this.metalMeshes = [];
        this.tabards = [];
        this.bladeMat = steel;
        this.cape = null;
        this.rank = 0;
        this.arms = [-1, 1].map(() => ({ pad: { scale: { x: 1 } } }));
        this.plume = { visible: true, scale: { x: 1 } };
        this.helmetExtra = null;
        const place = () => {
            if (!container) return;
            const inst = container.instantiateModelsToScene(n => n + '-' + this.id + '-' + this.slot, false);
            this.model = inst.rootNodes[0];
            this.model.parent = this.root;
            this.model.scaling.setAll(SCALE);
            this.model.rotation.y = Math.PI;
            this.groups = inst.animationGroups;
            for (const g of this.groups) g.stop();
            for (const mesh of this.model.getChildMeshes()) {
                mesh.receiveShadows = true;
                if (shadowGen && mesh.getTotalVertices() > 80) shadowGen.addShadowCaster(mesh);
                if (mesh.material) {
                    mesh.material = mesh.material.clone(mesh.material.name + this.slot);
                    if (mesh.material.metallic !== undefined) {
                        mesh.material.metallic = mesh.name.includes('primitive0') ? 0.15 : 0.82;
                        mesh.material.roughness = mesh.name.includes('primitive0') ? 0.7 : 0.38;
                    }
                }
                this.metalMeshes.push(mesh);
            }
            const hand = bone(this.model, 'Palm.R') || bone(this.model, 'MiddleHand.R');
            const arm = bone(this.model, 'LowerArm.L');
            this.sword = new (B().TransformNode)('sword', scene);
            this.sword.parent = hand || this.model;
            this.sword.rotation.x = Math.PI / 2;
            fitToBone(this.sword, hand);
            buildWeapon(this.loadout.weapon, this.sword);
            if (this.loadout.shield !== 'none') {
                this.shield = buildShield(this.loadout.shield);
                this.shield.parent = arm || this.model;
                fitToBone(this.shield, arm);
                this.shield.position.set(0, 0.12, 0.08);
            }
            const tab = B().MeshBuilder.CreatePlane('tabard', { width: 0.42, height: 0.7 }, scene);
            const cloth = new (B().PBRMaterial)('tab', scene);
            const spark = (TEAM[this.team] || TEAM.blue).spark;
            cloth.albedoColor = new (B().Color3)(((spark >> 16) & 255) / 255, ((spark >> 8) & 255) / 255, (spark & 255) / 255);
            cloth.metallic = 0;
            cloth.roughness = 0.88;
            cloth.backFaceCulling = false;
            tab.material = cloth;
            const torso = bone(this.model, 'Torso') || this.model;
            tab.parent = torso;
            fitToBone(tab, torso);
            tab.position.set(0, -0.15, 0.22);
            this.tabards = [tab];
            this.ready = true;
            const pending = this.pendingLook;
            applyLook(this, pending?.look ?? null, pending || {});
        };
        if (container) place();
        else
            B()
                .SceneLoader.LoadAssetContainerAsync('assets/knights/', 'knight.glb', scene)
                .then(c => {
                    container = c;
                    place();
                })
                .catch(err => console.error(err));
    };
    K.prototype.mountWeapon = function mountWeapon() {
        if (!this.sword) return;
        for (const child of this.sword.getChildren()) child.dispose();
        buildWeapon(this.loadout.weapon, this.sword);
        if (this.shield) this.shield.dispose();
        this.shield = null;
        if (this.loadout.shield !== 'none') {
            this.shield = buildShield(this.loadout.shield);
            const arm = this.model && (bone(this.model, 'LowerArm.L') || this.model);
            this.shield.parent = arm;
            fitToBone(this.shield, arm);
        }
    };
    K.prototype.dispose = function dispose() {
        this.root?.dispose();
        this.model = null;
        this.groups = [];
    };
    K.prototype.animate = function animate() {
        if (!this.root) return;
        this.root.position.set(this.pos.x, getTerrainHeight(this.pos.x, this.pos.z), this.pos.z);
        this.root.rotation.y = this.yaw;
        if (this.staged) {
            this.root.rotation.x = -Math.PI / 2;
            this.root.position.y += 0.15;
        } else this.root.rotation.x = 0;
        if (!this.ready) return;
        play(this, clipFor(this));
        const winner = sceneWinner(sceneVerdict());
        if ((G.phase === 'end' || G.phase === 'over') && winner === this) play(this, 'HumanArmature|Idle_swordRight');
        void fighters;
    };
}
