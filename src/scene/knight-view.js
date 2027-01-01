// Knight meshes and animation. Combat state stays in combat/knight.js.
import { Knight, TRAIL_N, fighters } from '../combat/knight.js';
import { KNEE, ikHand, ikHip, tmpQ, tmpV } from '../combat/outcome.js';
import { POSES, UP, blendPose, ikEnd, ikMid, pose, solveLimb } from '../combat/poses.js';
import { clamp, easeOut, lerp } from '../core/math.js';
import { G } from '../core/shared.js';
import { sceneVerdict, sceneWinner } from '../match/verdict.js';
import { WALK_SPEED } from '../data/combat.js';
import { WEAPONS } from '../data/weapons.js';
import { lowHp } from '../data/low-hp.js';
import { MODELS, buildShield, buildWeapon } from './weapon-models.js';
import { lookParts } from './looks.js';
import { compactKnight } from './compact.js';
import { GEO, TEAM, blobMat, brass, darkSteel, leather, mail, slit, steel } from './knight-assets.js';
import { scene } from './renderer.js';
import { hash2 } from './textures.js';
import { getTerrainHeight } from './arena.js';
import { sfx } from '../audio/sfx.js';
import { spawnBloodPool, spawnSandRipple } from './particles.js';

// sword raised high, held out to the side, or planted in front
let cheers;
const trailPool = [];
function takeTrail() {
    return trailPool.pop() || new THREE.Vector3();
}
function giveTrail(v) {
    if (v && trailPool.length < 80) trailPool.push(v);
}
function smoothStep(u) {
    const x = clamp(u, 0, 1);
    return x * x * (3 - 2 * x);
}
function cheerPose(i) {
    cheers ||= [pose([0.04, 1.05, 0.1], [0.04, 1, 0], 0, -0.22), pose([-0.55, 0.45, 0.2], [-0.8, 0.6, 0]), pose([0, 0.1, 0.45], [0, -1, 0.15])];
    return cheers[i];
}

export function setup1() {
    const K = Knight;
    K.prototype.build = function build() {
        const T = TEAM[this.team];
        const col = this.slot === 0 ? T.main : T.alt;
        const col2 = this.slot === 0 ? T.alt : T.main;
        const add = (parent, geo, mat, x = 0, y = 0, z = 0, shadow = true) => {
            const m = new THREE.Mesh(geo, mat);
            m.position.set(x, y, z);
            m.castShadow = shadow;
            parent.add(m);
            return m;
        };
        this.root = new THREE.Group();
        this.fall = new THREE.Group();
        this.torso = new THREE.Group();
        this.root.add(this.fall);
        this.fall.add(this.torso);
        add(this.torso, GEO.chest, steel);
        add(this.torso, GEO.fauld, steel, 0, -0.08, 0);
        for (const s of [-1, 0, 1]) {
            const plate = add(this.torso, GEO.tasset, steel, s * 0.12, -0.22, 0.16);
            plate.rotation.x = 0.18;
        }
        add(this.torso, GEO.belt, leather, 0, 0.015, 0, false);
        // رداء أمامي ضيق فقط؛ الظهر صفائح فولاذ بلا قماش
        const tabardGeo = (() => {
            const sh = new THREE.Shape();
            sh.moveTo(-0.13, 0);
            sh.lineTo(0.13, 0);
            sh.lineTo(0.15, -0.52);
            sh.lineTo(-0.15, -0.52);
            sh.closePath();
            return new THREE.ShapeGeometry(sh, 6);
        })();
        const tabF = new THREE.Mesh(tabardGeo, col);
        this.tabards = [tabF];
        tabF.position.set(0, 0.5, 0.248);
        this.torso.add(tabF);
        // Team cloth wraps the chest. Cosmetics never replace these meshes.
        const wrap = (geo, bulge) => {
            const p = geo.attributes.position;
            for (let i = 0; i < p.count; i++) {
                const x = p.getX(i);
                p.setZ(i, bulge * (0.035 + x * x * 1.1));
            }
            geo.computeVertexNormals();
            return geo;
        };
        const chestShape = () => {
            const sh = new THREE.Shape();
            sh.moveTo(-0.16, 0.02);
            sh.lineTo(-0.05, 0.1);
            sh.lineTo(0.05, 0.1);
            sh.lineTo(0.16, 0.02);
            sh.lineTo(0.18, -0.14);
            sh.lineTo(0.12, -0.46);
            sh.lineTo(0, -0.56);
            sh.lineTo(-0.12, -0.46);
            sh.lineTo(-0.18, -0.14);
            sh.closePath();
            return new THREE.ShapeGeometry(sh, 6);
        };
        const skirtShape = () => {
            const sh = new THREE.Shape();
            sh.moveTo(-0.2, 0.04);
            sh.lineTo(0.2, 0.04);
            sh.lineTo(0.28, -0.26);
            sh.lineTo(-0.28, -0.26);
            sh.closePath();
            return new THREE.ShapeGeometry(sh, 4);
        };
        const lining = new THREE.Mesh(wrap(chestShape(), 1), col);
        lining.position.set(0, 0.46, 0.2);
        lining.userData.keep = true;
        this.lining = lining;
        this.torso.add(lining);
        const backCloth = new THREE.Mesh(wrap(chestShape(), -1), col);
        backCloth.position.set(0, 0.46, -0.2);
        backCloth.userData.keep = true;
        this.backCloth = backCloth;
        this.torso.add(backCloth);
        this.skirts = [-1, 1].map(side => {
            const skirt = new THREE.Mesh(wrap(skirtShape(), side), col);
            skirt.position.set(0, -0.02, side * 0.16);
            skirt.userData.keep = true;
            this.torso.add(skirt);
            return skirt;
        });
        const emblem = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.13, 24), col2);
        emblem.position.set(0, 0.2, 0.252);
        this.torso.add(emblem);
        const emblemCore = new THREE.Mesh(new THREE.CircleGeometry(0.052, 20), col2);
        emblemCore.position.set(0, 0.2, 0.26);
        this.torso.add(emblemCore);
        add(this.torso, GEO.gorget, brass, 0, 0.56, 0, false);
        const sides = this.team === 'blue' ? 4 : this.team === 'red' ? 24 : 2 + +this.team.slice(1); // square, circle, or one shape each
        const mark = new THREE.Mesh(new THREE.CircleGeometry(0.15, sides, Math.PI / 4), col2);
        mark.position.set(0, 0.3, -0.33);
        mark.rotation.y = Math.PI;
        this.torso.add(mark);
        this.emblems = [emblem, emblemCore, mark];
        this.head = new THREE.Group();
        this.head.position.set(0, 0.59, 0.01);
        this.torso.add(this.head);
        add(this.head, GEO.helmet, steel);
        this.visor = [add(this.head, GEO.visor, steel, 0, 0.18, 0.132, false)];
        add(this.head, GEO.helmBand, steel, 0, 0.04, 0, false);
        add(this.head, GEO.helmRidge, steel, 0, 0.39, 0, false);
        add(this.head, GEO.brow, steel, 0, 0.24, 0.128, false);
        this.visorSlitMesh = add(this.head, GEO.visorSlit, slit, 0, 0.185, 0.154, false);
        this.visor.push(add(this.head, GEO.nose, steel, 0, 0.1, 0.15, false));
        this.helmetExtra = null;
        // 5. ريش الخوذة
        this.plume = new THREE.Group();
        this.plume.position.set(0, 0.38, -0.02);
        this.head.add(this.plume);
        const strands = new THREE.InstancedMesh(GEO.feather, col, 26),
            o = new THREE.Object3D();
        for (let i = 0; i < 26; i++) {
            const k = i / 25;
            o.position.set((hash2(i, 3) - 0.5) * 0.05, 0, 0.09 - k * 0.2);
            o.rotation.set(0.15 - k * 1.9, 0, (hash2(i, 9) - 0.5) * 0.4);
            o.scale.setScalar(0.55 + hash2(i, 4) * 0.28);
            o.updateMatrix();
            strands.setMatrixAt(i, o.matrix);
        }
        this.plume.add(strands);
        this.arms = [-1, 1].map(s => ({
            s,
            sh: new THREE.Vector3(s * 0.265, 0.47, 0),
            pole: new THREE.Vector3(s * 0.7, -0.8, -0.35),
            up: add(this.torso, GEO.upperArm, mail),
            lo: add(this.torso, GEO.foreArm, steel),
            joint: add(this.torso, GEO.joint, steel, 0, 0, 0, false),
            hand: add(this.torso, GEO.hand, leather),
            pad: add(this.torso, GEO.pauldron, steel, s * 0.29, 0.475, 0)
        }));
        this.bands = [];
        this.arms.forEach(a => {
            a.pad.rotation.z = -a.s * 0.5;
            const p2 = new THREE.Mesh(GEO.pauldron2, steel);
            p2.position.set(0, -0.022, 0);
            a.pad.add(p2);
            const p3 = new THREE.Mesh(GEO.pauldron3, steel);
            p3.position.set(0, -0.07, 0);
            a.pad.add(p3);
            const p4 = new THREE.Mesh(GEO.pauldron4, steel);
            p4.position.set(0, -0.115, 0);
            a.pad.add(p4);
            // shoulder band in the team colour
            const band = new THREE.Mesh(GEO.rondel, col);
            band.position.y = -0.045;
            a.pad.add(band);
            this.bands.push(band);
            const rd = new THREE.Mesh(GEO.rondel, brass);
            a.pad.add(rd);
        });
        this.arms.forEach(a => {
            const g = new THREE.Mesh(GEO.gauntlet, steel);
            a.hand.add(g);
            const e = new THREE.Mesh(GEO.elbow, steel);
            e.position.set(0, 0.03, 0.05);
            a.lo.add(e);
        });
        this.legs = [-1, 1].map(s => ({
            s,
            foot: new THREE.Vector3(),
            up: add(this.fall, GEO.thigh, mail),
            lo: add(this.fall, GEO.shin, steel),
            joint: add(this.fall, GEO.joint, steel, 0, 0, 0, false),
            boot: add(this.fall, GEO.foot, steel)
        }));
        this.legs.forEach(l => {
            const c = new THREE.Mesh(GEO.bootCuff, steel);
            l.boot.add(c);
            const k = new THREE.Mesh(GEO.knee, steel);
            k.position.set(0, 0.02, 0.07);
            l.lo.add(k);
            const greave = new THREE.Mesh(GEO.shin, steel);
            greave.scale.set(1.08, 0.92, 1.08);
            l.lo.add(greave);
            const plate = new THREE.Mesh(GEO.greave, steel);
            plate.position.set(0, -0.2, 0.055);
            l.lo.add(plate);
        });
        this.sword = new THREE.Group();
        this.torso.add(this.sword);
        this.bladeMat = new THREE.MeshStandardMaterial({ color: 0xa8adb4, metalness: 0.7, roughness: 0.42, envMapIntensity: 0.45, emissive: 0x000000 });
        this.shield = null;
        this.mountWeapon();
        this.blob = new THREE.Mesh(GEO.blob, blobMat);
        this.blob.visible = false;
        this.root.add(this.blob);
        // أثر النصل
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 6), 3));
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 6), 3));
        const idx = [];
        for (let i = 0; i < TRAIL_N - 1; i++) {
            const a = i * 2;
            idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
        g.setIndex(idx);
        this.trail = new THREE.Mesh(
            g,
            new THREE.MeshBasicMaterial({
                vertexColors: true,
                transparent: true,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide
            })
        );
        this.trail.frustumCulled = false;
        this.trail.visible = false;
        this.trailPts = [];
        scene.add(this.root);
        scene.add(this.trail);
        compactKnight(this);
        this.metalMeshes = lookParts(this);
    };
    K.prototype.mountWeapon = function mountWeapon() {
        this.sword.clear();
        buildWeapon(this.loadout.weapon, this.sword, this.bladeMat);
        if (this.shield) this.torso.remove(this.shield);
        this.shield = this.loadout.shield === 'none' ? null : buildShield(this.loadout.shield, (TEAM[this.team] || TEAM.blue).main);
        if (this.shield) {
            this.shield.position.set(0.27, 0.22, 0.3);
            this.torso.add(this.shield);
        }
        this.sword.traverse(mesh => {
            if (mesh.isMesh && mesh.material !== this.bladeMat && mesh.material !== leather) mesh.material = this.bladeMat;
        });
        compactKnight(this, false);
        const level = this.mastery || 1;
        if (level >= 4) this.bladeMat.color.setHex(level >= 5 ? 0xc4b07a : 0xb0b6bc);
        if (level >= 5) this.bladeMat.emissive.setRGB(0.12, 0.1, 0.02);
    };
    K.prototype.dispose = function dispose() {
        scene.remove(this.root);
        scene.remove(this.trail);
        this.trail.geometry.dispose();
        this.trail.material.dispose();
        this.bladeMat.dispose();
        if (this.teamMat) this.teamMat.dispose();
    };
    K.prototype.animate = function animate(dt) {
        const P = this.pose,
            k = this.dur ? clamp(this.t / this.dur, 0, 1) : 1,
            set = POSES[this.attack];
        const settle = (to, time) => blendPose(P, this.from, to, smoothStep(this.t / Math.max(time, 0.001)));
        if (this.attack && this.st === 'windup') {
            // The tell finishes early and holds, so the direction can be read before the blade moves.
            const span = Math.max(0.08, (this.windT - this.windStart) * 0.45);
            blendPose(P, this.from, set.wind, easeOut(clamp((this.t - this.windStart) / span, 0, 1)));
        } else if (this.attack && this.st === 'active') {
            if (k < 0.5) blendPose(P, set.wind, set.mid, k * 2);
            else blendPose(P, set.mid, set.end, easeOut(k * 2 - 1));
        } else if (this.st === 'recover' && this.attack) settle(POSES.guard, this.dur);
        else if (this.st === 'parry') settle(POSES.parry, 0.14);
        else if (this.st === 'crouch') settle(POSES.crouch, 0.08);
        else if (this.st === 'heal') settle(POSES.heal, 0.25);
        else if (this.st === 'hit') settle(POSES[this.hitPose] || POSES.hit, 0.16);
        else if (this.st === 'stun' || this.st === 'dead') settle(POSES.stun, 0.2);
        else if (this.alive && !G.demo && (G.phase === 'end' || G.phase === 'over')) settle(cheerPose(0), 0.45);
        else settle(POSES.guard, 0.28);
        const stance = { dagger: 0.08, spear: -0.06, greatsword: -0.1, maul: -0.05, halberd: -0.04, axe: -0.03 }[this.loadout.weapon] || 0;
        if (stance && !this.attack) P.p.y += stance;
        if (this.attack && this.st === 'windup' && this.loadout.weapon === 'dagger') P.p.z += 0.04;
        if (this.attack && this.st === 'windup' && this.loadout.weapon === 'spear') P.p.z -= 0.05;

        this.root.position.copy(this.pos);
        this.root.quaternion.copy(this.quat);
        this.staged = 0;
        const verdict = sceneVerdict();
        const winner = sceneWinner(verdict);
        if (winner) {
            const down = this !== winner && (verdict.team ? this.team !== verdict.team : true);
            if (down) {
                this.staged = 1;
                const a = winner.yaw;
                const fx = Math.sin(a),
                    fz = Math.cos(a);
                const side = verdict.team ? (this.id % 2 === 0 ? 1.35 : -1.35) : 1.25;
                // Offset is (fz, -fx) * side. Lay the head along that same direction so the body stays beside the winner.
                const tx = winner.pos.x - fx * 1.15 + fz * side;
                const tz = winner.pos.z - fz * 1.15 - fx * side;
                const sign = side < 0 ? -1 : 1;
                const lie = Math.atan2(-fz * sign, fx * sign);
                this.lay = Math.min(1, (this.lay || 0) + dt * 2.2);
                const u = this.lay;
                this.root.position.x += (tx - this.root.position.x) * u;
                this.root.position.z += (tz - this.root.position.z) * u;
                this.root.position.y = getTerrainHeight(this.root.position.x, this.root.position.z) + 0.02;
                this.root.quaternion.slerp(tmpQ.setFromAxisAngle(UP, lie), u);
                blendPose(P, P, POSES.stun, 1);
                P.p.set(0.02, 0.02, 0.08);
                P.d.set(0.05, -1, 0).normalize();
                P.ln = 0;
                P.tw = 0;
                this.stride = 0;
                if (!this.layBlood && u > 0.9) {
                    this.layBlood = 1;
                    // Rx(-π/2) lays local +Y (the head) onto local -Z. Yaw then sends that to (-sin, -cos).
                    const hx = -Math.sin(lie),
                        hz = -Math.cos(lie);
                    spawnBloodPool(tx + hx * 0.7, tz + hz * 0.7);
                }
            }
        } else this.lay = 0;
        const speed = Math.hypot(this.vel.x, this.vel.z);
        const c = Math.cos(this.yaw),
            s = Math.sin(this.yaw);
        const lx = this.vel.x * c - this.vel.z * s,
            lz = this.vel.x * s + this.vel.z * c;
        this.stride = lerp(this.stride, clamp(speed / WALK_SPEED, 0, 1.3), 1 - Math.exp(-10 * dt));
        const before = Math.sin(this.phase);
        this.phase += dt * (2.2 + speed * 2.1);
        if (speed > 1.4 && before * Math.sin(this.phase) < 0) {
            sfx.playStep(this.pos, this === G.player ? 1 : 0.7);
            if (G.fxScale > 0.5) spawnSandRipple(this.pos.x, this.pos.z);
        }
        const breathe = Math.sin(G.clock * 2.4 + this.slot * 2) * 0.008;
        const ducked = this.st === 'crouch';
        const bend = ducked ? 0.62 : this.alive && this.st !== 'dead' && this.st !== 'stun' ? 0.11 : 0;
        const hipY =
            0.9 +
            breathe -
            this.stride * 0.035 +
            Math.abs(Math.cos(this.phase)) * 0.03 * this.stride -
            (this.st === 'stun' ? 0.1 : 0) -
            (this.st === 'dash' ? 0.14 : 0) -
            bend -
            (this.st === 'hit' && this.hitPose === 'hitOver' ? 0.08 : 0);
        this.torso.position.set(0, hipY, 0);
        this.lean = lerp(this.lean || 0, this.st === 'windup' && this.charged ? -0.2 : 0, 1 - Math.exp(-12 * dt)); // ميل للخلف أثناء شحن الضربة الثقيلة
        let flinchLn = 0,
            flinchTw = 0;
        if ((this.shieldShake || 0) > 0 && this.blockDir) {
            const qk = this.shieldShake / 0.32;
            if (this.blockDir === 'overhead') flinchLn = 0.22 * qk;
            else if (this.blockDir === 'thrust') flinchLn = -0.18 * qk;
            else flinchTw = 0.3 * qk;
        }
        this.torso.rotation.set(P.ln + this.lean + flinchLn + clamp(lz * 0.022, -0.1, 0.12), P.tw + flinchTw, clamp(-lx * 0.02, -0.1, 0.1));
        if (this.tabards?.[0] && G.quality > 0) {
            const sway = Math.sin(G.clock * 3.1 + this.slot) * 0.07;
            this.tabards[0].rotation.x = sway;
            if (this.lining) this.lining.rotation.x = sway * 0.35;
            if (this.backCloth) this.backCloth.rotation.x = -sway * 0.2;
            if (this.skirts) for (const s of this.skirts) s.rotation.x = sway * 0.15;
        }
        this.head.rotation.set(-P.ln * 0.7 - (ducked ? 0.72 : 0), -P.tw * 0.85, 0);
        this.plume.rotation.set(Math.sin(G.clock * 5.2 + this.slot) * 0.06 - clamp(lz * 0.05, -0.25, 0.3), 0, Math.sin(G.clock * 3.7 + this.slot * 2) * 0.09);

        this.sword.position.copy(P.p);
        this.sword.quaternion.setFromUnitVectors(UP, P.d);
        if (this.shield) {
            const up = this.st === 'parry';
            this.shieldShake = Math.max(0, (this.shieldShake || 0) - dt);
            const q = 1 - Math.exp(-18 * dt);
            this.shield.position.x += ((up ? 0.04 : 0.28) - this.shield.position.x) * q;
            this.shield.position.y += ((up ? 0.36 : 0.2) - this.shield.position.y) * q;
            this.shield.position.z += ((up ? 0.46 : 0.28) - this.shield.position.z) * q;
            this.shield.rotation.set(0, up ? 0 : 0.45, Math.sin(G.clock * 70) * this.shieldShake);
        }
        for (const a of this.arms) {
            const off = a.s > 0 && WEAPONS[this.loadout.weapon].hands === 1;
            if (off && this.shield) ikHand.copy(this.shield.position).z -= 0.07;
            else if (off) ikHand.set(0.3, this.st === 'parry' ? 0.3 : 0.12, 0.24);
            else ikHand.copy(P.p).addScaledVector(P.d, a.s < 0 ? 0.0 : -MODELS[this.loadout.weapon].grip);
            solveLimb(a.up, a.lo, a.sh, ikHand, 0.36, 0.36, a.pole);
            a.joint.position.copy(ikMid);
            a.hand.position.copy(ikEnd);
        }
        // 6. تثبيت الأقدام على التضاريس بالـ IK
        if (this.staged) this.stride = 0;
        const dirX = speed > 0.2 ? lx / speed : 0,
            dirZ = speed > 0.2 ? lz / speed : 0;
        for (const l of this.legs) {
            const ph = this.phase + (l.s > 0 ? Math.PI : 0),
                step = Math.sin(ph) * 0.34 * this.stride;
            const spread = ducked ? 0.18 : this.alive && this.st !== 'dead' ? 0.045 : 0;
            const fxL = l.s * (0.15 + spread) + dirX * step,
                fzL = (l.s > 0 ? 0.12 : -0.12) * (1 - Math.min(1, this.stride)) + dirZ * step;
            let y = getTerrainHeight(this.pos.x + fxL * c + fzL * s, this.pos.z - fxL * s + fzL * c) - this.pos.y + 0.015;
            y += Math.max(0, Math.cos(ph)) * 0.17 * this.stride;
            l.foot.set(fxL, y, fzL);
            let pitch = Math.max(0, Math.cos(ph)) * 0.3 * this.stride;
            ikHip.set(l.s * 0.115, hipY + 0.02, 0);
            ikHand.copy(l.foot);
            ikHand.y += 0.09;
            solveLimb(l.up, l.lo, ikHip, ikHand, 0.46, 0.46, KNEE);
            l.joint.position.copy(ikMid);
            l.boot.position.copy(ikEnd);
            l.boot.position.y -= 0.09;
            l.boot.rotation.set(pitch, l.s * 0.18, 0);
        }
        if (this.dead) {
            this.dead = Math.min(1, this.dead + dt * 1.7);
            const q = this.dead * this.dead;
            const way = (this.id + G.round) % 3; // backwards, forwards or sideways
            this.fall.rotation.x = way === 0 ? -1.5 * q : way === 1 ? 1.5 * q : -0.2 * q;
            this.fall.rotation.z = way === 2 ? 1.5 * q : 0;
            this.fall.position.y = 0.2 * q;
        }
        if (this.staged) {
            this.fall.rotation.set(-Math.PI / 2, 0, 0);
            this.fall.position.y = 0.08;
        } else if (!this.dead) {
            this.fall.rotation.set(0, 0, 0);
            this.fall.position.y = 0;
        }
        // 8. توهج النصل: يحمرّ عند تجهيز الخصم ليكون إنذاراً مقروءاً
        const e = this.bladeMat.emissive;
        if (this.glint > 0) e.setRGB(0.9, 0.9, 1);
        else if (this.surge && (this.st === 'windup' || this.st === 'active')) e.setRGB(0.95, 0.05, 0.08);
        else if (this.st === 'windup' && this.charged) e.setRGB(1, 0.6, 0.08);
        else if (this.st === 'windup' && G.player && this.team !== G.player.team) {
            const tell = clamp((this.t - this.windStart) / Math.max(0.12, (this.windT - this.windStart) * 0.35), 0, 1);
            if (this.attack === 'overhead') e.setRGB(tell, 0.72 * tell, 0.15 * tell);
            else if (this.attack === 'thrust') e.setRGB(0.45 * tell, 0.75 * tell, tell);
            else e.setRGB(tell, 0.32 * tell, 0.08 * tell);
        } else if (this.riposte > 0) e.setRGB(0.1, 0.35, 0.8);
        else if (this.st === 'active') e.setRGB(0.4, 0.3, 0.12);
        else e.multiplyScalar(Math.exp(-9 * dt));
        this.updateTrail();
    };
    K.prototype.updateTrail = function updateTrail() {
        const pts = this.trailPts;
        if (this.st === 'active') {
            this.root.updateMatrixWorld(true);
            const a = takeTrail().set(0, 0.35, 0),
                b = takeTrail().set(0, MODELS[this.loadout.weapon].reach, 0);
            this.sword.localToWorld(a);
            this.sword.localToWorld(b);
            pts.unshift([a, b]);
            if (pts.length > TRAIL_N) {
                const old = pts.pop();
                giveTrail(old[0]);
                giveTrail(old[1]);
            }
        } else if (pts.length) {
            const old = pts.pop();
            giveTrail(old[0]);
            giveTrail(old[1]);
        }
        // one trail is enough for the draw budget; the others stay hidden
        this.trail.visible = pts.length > 1 && this === G.player;
        if (!this.trail.visible) return;
        const p = this.trail.geometry.attributes.position,
            c = this.trail.geometry.attributes.color;
        const tint = TEAM[this.team] ? TEAM[this.team].trail : [0.55, 0.78, 1];
        for (let i = 0; i < TRAIL_N; i++) {
            const q = pts[Math.min(i, pts.length - 1)],
                f = Math.max(0, 1 - i / (pts.length - 1));
            p.setXYZ(i * 2, q[0].x, q[0].y, q[0].z);
            p.setXYZ(i * 2 + 1, q[1].x, q[1].y, q[1].z);
            c.setXYZ(i * 2, tint[0] * f * 0.45, tint[1] * f * 0.45, tint[2] * f * 0.45);
            c.setXYZ(i * 2 + 1, tint[0] * f, tint[1] * f, tint[2] * f);
        }
        p.needsUpdate = c.needsUpdate = true;
    };
}
