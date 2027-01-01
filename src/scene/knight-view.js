// Rigged knight view. Combat state stays in combat/knight.js.
// Model: KayKit Adventurers Knight, CC0. Cape and the pack weapons stay hidden.
import { Knight, fighters } from '../combat/knight.js';
import { angDiff, clamp } from '../core/math.js';
import { G } from '../core/shared.js';
import { WEAPONS } from '../data/weapons.js';
import { TUNE } from '../data/tune.js';
import { sceneVerdict, sceneWinner } from '../match/verdict.js';
import { TEAM, steel } from './knight-assets.js';
import { scene } from './renderer.js';
import { getTerrainHeight } from './arena.js';
import { shadowGen } from './lighting.js';
import { buildShield, buildWeapon } from './weapon-models.js';
import { applyLook } from './looks.js';

const B = () => globalThis.BABYLON;
let container = null;
const SCALE = 0.78;
const WALK_MPS = 0.65;
const RUN_MPS = 2.82;
const LOOP = /Idle|Walk|Run|Block|Cheer|Lie_Idle/;
const HIDE = /Cape|Icosphere|1H_Sword|2H_Sword|Shield|Badge/;

function groupNamed(k, name) {
    return k.groups?.find(g => g.name === name || g.name.startsWith(name + '-')) || null;
}

function stopAll(k) {
    if (!k.groups) return;
    for (const g of k.groups) {
        g.stop();
        g.setWeightForAllAnimatables?.(1);
    }
    k.blend = null;
}

function playOne(k, name, loop, speedRatio = 1, restart = false) {
    const next = groupNamed(k, name);
    if (!next) return false;
    if (!restart && k.clip === name && next.isPlaying) {
        next.speedRatio = speedRatio;
        return true;
    }
    for (const g of k.groups) {
        if (g === next) continue;
        if (g.isPlaying) {
            g.enableBlending = true;
            g.blendingSpeed = 0.16;
            g.stop();
        }
    }
    next.enableBlending = true;
    next.blendingSpeed = 0.18;
    next.start(loop, speedRatio);
    if (restart) next.goToFrame(next.from);
    k.clip = name;
    k.blend = null;
    return true;
}

function localMove(k) {
    const fx = Math.sin(k.yaw),
        fz = Math.cos(k.yaw);
    const rx = Math.cos(k.yaw),
        rz = -Math.sin(k.yaw);
    const fwd = k.vel.x * fx + k.vel.z * fz;
    const side = k.vel.x * rx + k.vel.z * rz;
    return { fwd, side, speed: Math.hypot(k.vel.x, k.vel.z) };
}

function blendClips(k, weights, speedRatio) {
    const key = weights.map(w => w[0] + w[1].toFixed(2)).join();
    let lead = null;
    for (const g of k.groups) {
        g.setWeightForAllAnimatables?.(0);
    }
    for (const [name, w] of weights) {
        if (w < 0.04) continue;
        const g = groupNamed(k, name);
        if (!g) continue;
        if (!g.isPlaying) g.start(true, speedRatio);
        g.speedRatio = speedRatio;
        g.enableBlending = true;
        g.blendingSpeed = 0.08;
        g.setWeightForAllAnimatables?.(w);
        if (!lead || w > (lead.w || 0)) lead = { g, w };
    }
    if (lead && k.lead && k.lead !== lead.g && k.lead.isPlaying) {
        const frame = k.lead.animatables?.[0]?.masterFrame ?? lead.g.from;
        lead.g.goToFrame(frame);
    }
    k.lead = lead?.g || null;
    k.blend = 'loco';
    k.clip = key;
}

function weaponFamily(k) {
    const id = k.loadout?.weapon;
    if (id === 'spear' || id === 'halberd') return 'pole';
    if (id === 'axe' || id === 'maul' || id === 'greatsword' || id === 'longsword') return '2h';
    if (id === 'dagger') return 'dagger';
    return '1h';
}

function attackClip(k) {
    const family = weaponFamily(k);
    const type = k.attack || 'right';
    if (family === 'pole') {
        if (type === 'thrust') return '2H_Melee_Attack_Stab';
        if (type === 'overhead') return '2H_Melee_Attack_Chop';
        return type === 'left' ? '2H_Melee_Attack_Spin' : '2H_Melee_Attack_Slice';
    }
    if (family === '2h') {
        if (type === 'thrust') return '2H_Melee_Attack_Stab';
        if (type === 'overhead') return '2H_Melee_Attack_Chop';
        if (k.charged) return '2H_Melee_Attack_Spinning';
        return '2H_Melee_Attack_Slice';
    }
    if (type === 'thrust') return '1H_Melee_Attack_Stab';
    if (type === 'overhead') return '1H_Melee_Attack_Chop';
    if (type === 'left') return '1H_Melee_Attack_Slice_Diagonal';
    return '1H_Melee_Attack_Slice_Horizontal';
}

function dodgeClip(k) {
    const move = localMove(k);
    if (move.fwd < -0.4) return 'Dodge_Backward';
    if (move.side > 0.45) return 'Dodge_Right';
    if (move.side < -0.45) return 'Dodge_Left';
    return 'Dodge_Forward';
}

function hitClip(k) {
    if (k.dur >= TUNE.logDown - 0.05) return k.t > k.dur * 0.55 ? 'Lie_StandUp' : 'Lie_Down';
    if (k.hitPose === 'hitSide') return 'Hit_B';
    return 'Hit_A';
}

function combatClip(k) {
    const winner = sceneWinner(sceneVerdict());
    if ((G.phase === 'end' || G.phase === 'over') && winner === k) return { name: 'Cheer', loop: true, sync: false };
    if (!k.alive || k.st === 'dead') return { name: 'Death_A', loop: false, sync: true };
    if (k.st === 'dash') return { name: dodgeClip(k), loop: false, sync: true };
    if (k.st === 'stun') return { name: 'Hit_B', loop: false, sync: true };
    if (k.st === 'hit') return { name: hitClip(k), loop: false, sync: true };
    if (k.st === 'heal') return { name: 'Use_Item', loop: false, sync: true };
    if (k.st === 'parry') {
        const perfect = k.t <= (k.guard?.perfect || 0.28);
        return { name: perfect ? 'Block_Hit' : 'Blocking', loop: !perfect, sync: false };
    }
    if (k.st === 'parryEnd') return { name: 'Block', loop: false, sync: true };
    if (k.st === 'windup' || k.st === 'active' || k.st === 'recover')
        return { name: attackClip(k), loop: false, sync: true, restart: k.st === 'windup' && k.t < 0.05 };
    return null;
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

function attachGear(k) {
    const hand = bone(k.model, 'handslot.r') || bone(k.model, 'hand.r');
    const arm = bone(k.model, 'hand.l') || bone(k.model, 'lowerarm.l');
    k.sword = new (B().TransformNode)('sword', scene);
    k.sword.parent = hand || k.model;
    // Blade is built along +Y; pitch it up out of the fist so the guard sits in the hand.
    k.sword.rotation.set(Math.PI / 2, 0, 0);
    fitToBone(k.sword, hand);
    buildWeapon(k.loadout.weapon, k.sword);
    if (k.loadout.shield !== 'none') {
        k.shield = buildShield(k.loadout.shield);
        const mount = new (B().TransformNode)('shield-mount', scene);
        mount.parent = arm || k.model;
        fitToBone(mount, arm);
        k.shield.parent = mount;
        k.shield.rotation.set(Math.PI / 2, 0, 0);
        k.shield.position.set(0, 0.02, 0.04);
        k.shieldMount = mount;
    }
}

export function setup1() {
    const K = Knight;
    K.prototype.build = function build() {
        this.root = new (B().TransformNode)('knight' + this.slot, scene);
        this.groups = [];
        this.clip = '';
        this.blend = null;
        this.lead = null;
        this.lastYaw = 0;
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
            this.model.rotation.y = 0;
            this.groups = inst.animationGroups;
            for (const g of this.groups) {
                g.stop();
                g.enableBlending = true;
                g.blendingSpeed = 0.08;
            }
            for (const mesh of this.model.getChildMeshes()) {
                if (HIDE.test(mesh.name)) {
                    mesh.setEnabled(false);
                    continue;
                }
                mesh.receiveShadows = true;
                if (shadowGen && mesh.getTotalVertices() > 40) shadowGen.addShadowCaster(mesh);
                if (mesh.material) {
                    mesh.material = mesh.material.clone(mesh.material.name + this.slot);
                    if (mesh.material.metallic !== undefined) {
                        mesh.material.metallic = 0.55;
                        mesh.material.roughness = 0.42;
                        mesh.material.environmentIntensity = 1.05;
                    }
                }
                this.metalMeshes.push(mesh);
            }
            attachGear(this);
            const tab = B().MeshBuilder.CreatePlane('tabard', { width: 0.34, height: 0.48 }, scene);
            const cloth = new (B().PBRMaterial)('tab', scene);
            const spark = (TEAM[this.team] || TEAM.blue).spark;
            cloth.albedoColor = new (B().Color3)(((spark >> 16) & 255) / 255, ((spark >> 8) & 255) / 255, (spark & 255) / 255);
            cloth.metallic = 0;
            cloth.roughness = 0.88;
            cloth.backFaceCulling = false;
            tab.material = cloth;
            const torso = bone(this.model, 'chest') || this.model;
            const tabMount = new (B().TransformNode)('tabard-mount', scene);
            tabMount.parent = torso;
            fitToBone(tabMount, torso);
            tab.parent = tabMount;
            tab.position.set(0, -0.18, 0.22);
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
            const arm = this.model && (bone(this.model, 'hand.l') || bone(this.model, 'lowerarm.l') || this.model);
            this.shieldMount?.dispose();
            const mount = new (B().TransformNode)('shield-mount', scene);
            mount.parent = arm;
            fitToBone(mount, arm);
            this.shield.parent = mount;
            this.shield.rotation.set(Math.PI / 2, 0, 0);
            this.shield.position.set(0, 0.02, 0.04);
            this.shieldMount = mount;
        }
    };
    K.prototype.dispose = function dispose() {
        this.root?.dispose();
        this.model = null;
        this.groups = [];
    };
    K.prototype.animate = function animate(dt = 0.016) {
        if (!this.root) return;
        this.root.position.set(this.pos.x, getTerrainHeight(this.pos.x, this.pos.z), this.pos.z);
        this.root.rotation.y = this.yaw;
        if (this.staged) {
            this.root.rotation.x = -Math.PI / 2;
            this.root.position.y += 0.15;
        } else this.root.rotation.x = 0;
        if (!this.ready) return;
        const combat = combatClip(this);
        if (combat) {
            const g = groupNamed(this, combat.name);
            const span = Math.max(0.08, g ? (g.to - g.from) / 24 : 0.8);
            const ratio = combat.sync ? span / Math.max(0.08, this.dur || span) : 1;
            playOne(this, combat.name, combat.loop || LOOP.test(combat.name), ratio, !!combat.restart);
            this.lastYaw = this.yaw;
            return;
        }
        const move = localMove(this);
        const turn = angDiff(this.yaw, this.lastYaw);
        this.lastYaw = this.yaw;
        if (move.speed < 0.22) {
            if (Math.abs(turn) > 0.04) {
                playOne(this, turn > 0 ? 'Running_Strafe_Left' : 'Running_Strafe_Right', true, clamp(Math.abs(turn) / Math.max(dt, 0.001) / 4, 0.6, 1.4));
                return;
            }
            const idle = weaponFamily(this) === '1h' || weaponFamily(this) === 'dagger' ? 'Idle' : '2H_Melee_Idle';
            playOne(this, this.target ? 'Blocking' : idle, true, 1);
            return;
        }
        const run = move.speed > 2.15;
        const mps = run ? RUN_MPS : WALK_MPS;
        const speedRatio = clamp(move.speed / mps, 0.7, 2.4);
        const fwd = move.fwd / move.speed;
        const side = move.side / move.speed;
        const weights = [];
        if (fwd > 0.15) weights.push([run ? 'Running_A' : 'Walking_A', fwd]);
        if (fwd < -0.15) weights.push(['Walking_Backwards', -fwd]);
        if (side > 0.15) weights.push(['Running_Strafe_Right', side]);
        if (side < -0.15) weights.push(['Running_Strafe_Left', -side]);
        if (!weights.length) weights.push([run ? 'Running_A' : 'Walking_A', 1]);
        const sum = weights.reduce((n, w) => n + w[1], 0) || 1;
        blendClips(
            this,
            weights.map(w => [w[0], w[1] / sum]),
            speedRatio
        );
        void fighters;
    };
}
