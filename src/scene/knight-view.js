// Knight meshes and animation. Combat state stays in combat/knight.js.
import { Knight, TRAIL_N } from '../combat/knight.js';
import { KNEE, ikHand, ikHip, tmpQ, tmpV } from '../combat/outcome.js';
import { POSES, UP, blendPose, ikEnd, ikMid, pose, solveLimb } from '../combat/poses.js';
import { clamp, easeOut, lerp } from '../core/math.js';
import { G } from '../core/shared.js';
import { WALK_SPEED } from '../data/combat.js';
import { WEAPONS } from '../data/weapons.js';
import { lowHp } from '../data/low-hp.js';
import { MODELS, buildShield, buildWeapon } from './weapon-models.js';
import { lookParts } from './looks.js';
import { compactKnight } from './compact.js';
import { GEO, TEAM, blobMat, brass, capeMat, darkSteel, leather, mail, slit, steel } from './knight-assets.js';
import { scene } from './renderer.js';
import { hash2 } from './textures.js';
import { getTerrainHeight } from './arena.js';
import { sfx } from '../audio/sfx.js';
import { spawnSandRipple } from './particles.js';

// sword raised high, held out to the side, or planted in front
let cheers;
function cheerPose(i) {
    cheers ||= [pose([0.1, 0.75, 0.25], [0, 1, 0.1]), pose([-0.55, 0.45, 0.2], [-0.8, 0.6, 0]), pose([0, 0.1, 0.45], [0, -1, 0.15])];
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
        this.skirt = add(this.torso, GEO.skirt, col, 0, -0.17, 0);
        add(this.torso, GEO.belt, leather, 0, 0.015, 0, false);
        // رداء قتال (تبارد) بشعار الفريق، أمامي وخلفي
        const tabardGeo = (() => {
            const sh = new THREE.Shape();
            sh.moveTo(-0.17, 0);
            sh.lineTo(0.17, 0);
            sh.lineTo(0.265, -0.72);
            sh.lineTo(-0.265, -0.72);
            sh.closePath();
            return new THREE.ShapeGeometry(sh, 8);
        })();
        const tabF = new THREE.Mesh(tabardGeo, col);
        this.tabards = [tabF];
        tabF.position.set(0, 0.56, 0.235);
        this.torso.add(tabF);
        const tabB = new THREE.Mesh(tabardGeo, col);
        this.tabards.push(tabB);
        tabB.position.set(0, 0.56, -0.235);
        this.torso.add(tabB);
        const emblem = new THREE.Mesh(new THREE.RingGeometry(0.075, 0.125, 24), col2);
        emblem.position.set(0, 0.18, 0.25);
        this.torso.add(emblem);
        const emblemCore = new THREE.Mesh(new THREE.CircleGeometry(0.048, 20), col2);
        emblemCore.position.set(0, 0.18, 0.258);
        this.torso.add(emblemCore);
        this.emblems = [emblem, emblemCore];
        add(this.torso, GEO.gorget, brass, 0, 0.56, 0, false);
        const sides = this.team === 'blue' ? 4 : this.team === 'red' ? 24 : 2 + +this.team.slice(1); // square, circle, or one shape each
        const mark = new THREE.Mesh(new THREE.CircleGeometry(0.11, sides, Math.PI / 4), brass);
        mark.position.set(0, 0.3, -0.33);
        mark.rotation.y = Math.PI;
        this.torso.add(mark);
        this.head = new THREE.Group();
        this.head.position.set(0, 0.59, 0.01);
        this.torso.add(this.head);
        add(this.head, GEO.helmet, steel);
        this.visor = [add(this.head, GEO.visor, brass, 0, 0.228, 0.148, false)];
        add(this.head, GEO.helmBand, brass, 0, 0.035, 0, false);
        add(this.head, GEO.helmRidge, brass, 0, 0.342, 0, false);
        this.visorSlitMesh = add(this.head, GEO.visorSlit, slit, 0, 0.2, 0.158, false);
        this.visor.push(add(this.head, GEO.nose, brass, 0, 0.11, 0.162, false));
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
            o.scale.setScalar(0.75 + hash2(i, 4) * 0.45);
            o.updateMatrix();
            strands.setMatrixAt(i, o.matrix);
        }
        this.plume.add(strands);
        // العباءة المطوية
        this.cape = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.02, 8, 10).translate(0, -0.51, 0), capeMat(col));
        this.cape.position.set(0, 0.53, -0.255);
        this.cape.castShadow = true;
        this.cape.frustumCulled = false;
        this.torso.add(this.cape);
        this.capeRest = this.cape.geometry.attributes.position.array.slice();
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
        });
        this.sword = new THREE.Group();
        this.torso.add(this.sword);
        this.bladeMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.9, roughness: 0.32, envMapIntensity: 1.35, emissive: 0x000000 });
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
        this.cape.geometry.dispose();
        this.bladeMat.dispose();
    };
    K.prototype.animate = function animate(dt) {
        const P = this.pose,
            k = this.dur ? clamp(this.t / this.dur, 0, 1) : 1,
            set = POSES[this.attack];
        const settle = (to, time) => blendPose(P, this.from, to, easeOut(clamp(this.t / time, 0, 1)));
        if (this.attack && this.st === 'windup')
            blendPose(P, this.from, set.wind, easeOut(clamp((this.t - this.windStart) / (this.windT - this.windStart), 0, 1)));
        else if (this.attack && this.st === 'active') {
            if (k < 0.5) blendPose(P, set.wind, set.mid, k * 2);
            else blendPose(P, set.mid, set.end, easeOut(k * 2 - 1));
        } else if (this.st === 'recover' && this.attack) settle(POSES.guard, this.dur);
        else if (this.st === 'parry') settle(POSES.parry, 0.09);
        else if (this.st === 'heal') settle(POSES.heal, 0.25);
        else if (this.st === 'hit') settle(POSES.hit, 0.1);
        else if (this.st === 'stun' || this.st === 'dead') settle(POSES.stun, 0.2);
        else if (this.alive && !G.demo && (G.phase === 'end' || G.phase === 'over')) settle(cheerPose((this.id + G.round) % 3), 0.5);
        else settle(POSES.guard, 0.22);
        const stance = { dagger: 0.08, spear: -0.06, greatsword: -0.1, maul: -0.05, halberd: -0.04, axe: -0.03 }[this.loadout.weapon] || 0;
        if (stance && !this.attack) P.p.y += stance;
        if (this.attack && this.st === 'windup' && this.loadout.weapon === 'dagger') P.p.z += 0.04;
        if (this.attack && this.st === 'windup' && this.loadout.weapon === 'spear') P.p.z -= 0.05;

        this.root.position.copy(this.pos);
        this.root.quaternion.copy(this.quat);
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
        const hipY =
            0.9 +
            breathe -
            this.stride * 0.035 +
            Math.abs(Math.cos(this.phase)) * 0.03 * this.stride -
            (this.st === 'stun' ? 0.1 : 0) -
            (this.st === 'dash' ? 0.14 : 0);
        this.torso.position.set(0, hipY, 0);
        this.lean = lerp(this.lean || 0, this.st === 'windup' && this.charged ? -0.2 : 0, 1 - Math.exp(-12 * dt)); // ميل للخلف أثناء شحن الضربة الثقيلة
        this.torso.rotation.set(P.ln + this.lean + clamp(lz * 0.022, -0.1, 0.12), P.tw, clamp(-lx * 0.02, -0.1, 0.1));
        this.head.rotation.set(-P.ln * 0.7, -P.tw * 0.85, 0);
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
        const dirX = speed > 0.2 ? lx / speed : 0,
            dirZ = speed > 0.2 ? lz / speed : 0;
        for (const l of this.legs) {
            const ph = this.phase + (l.s > 0 ? Math.PI : 0),
                step = Math.sin(ph) * 0.34 * this.stride;
            const fxL = l.s * 0.15 + dirX * step,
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
        // العباءة
        const cp = this.cape.geometry.attributes.position,
            r = this.capeRest;
        const blow = 0.1 + clamp(lz * 0.09, -0.05, 0.42);
        for (let i = 0; i < cp.count; i++) {
            const y = r[i * 3 + 1],
                q = -y / 1.0;
            const fold = Math.sin(r[i * 3] * 7.0) * 0.055 + Math.sin(r[i * 3] * 14.0 + 1.3) * 0.028;
            cp.array[i * 3] = r[i * 3] * (0.82 + q * 0.45) - lx * 0.03 * q;
            cp.array[i * 3 + 1] = y + blow * q * q * 0.3;
            cp.array[i * 3 + 2] = fold - (blow * q + Math.sin(G.clock * 4 + q * 4 + r[i * 3] * 5) * 0.035 * q) - 0.05;
        }
        cp.needsUpdate = true;
        this.cape.geometry.computeVertexNormals();
        if (this.dead) {
            this.dead = Math.min(1, this.dead + dt * 1.7);
            const q = this.dead * this.dead;
            const way = (this.id + G.round) % 3; // backwards, forwards or sideways
            this.fall.rotation.x = way === 0 ? -1.5 * q : way === 1 ? 1.5 * q : -0.2 * q;
            this.fall.rotation.z = way === 2 ? 1.5 * q : 0;
            this.fall.position.y = 0.2 * q;
        }
        // 8. توهج النصل: يحمرّ عند تجهيز الخصم ليكون إنذاراً مقروءاً
        const e = this.bladeMat.emissive;
        if (this.glint > 0) e.setRGB(0.9, 0.9, 1);
        else if (this.surge && (this.st === 'windup' || this.st === 'active')) e.setRGB(0.95, 0.05, 0.08);
        else if (this.st === 'windup' && this.charged) e.setRGB(1, 0.6, 0.08);
        else if (this.st === 'windup' && this.team !== 'blue') e.setRGB(0.95 * k, 0.14 * k, 0.04 * k);
        else if (this.riposte > 0) e.setRGB(0.1, 0.35, 0.8);
        else if (this.st === 'active') e.setRGB(0.4, 0.3, 0.12);
        else e.multiplyScalar(Math.exp(-9 * dt));
        this.updateTrail();
    };
    K.prototype.updateTrail = function updateTrail() {
        const pts = this.trailPts;
        if (this.st === 'active') {
            this.root.updateMatrixWorld(true);
            pts.unshift([
                this.sword.localToWorld(new THREE.Vector3(0, 0.35, 0)),
                this.sword.localToWorld(new THREE.Vector3(0, MODELS[this.loadout.weapon].reach, 0))
            ]);
            if (pts.length > TRAIL_N) pts.pop();
        } else if (pts.length) {
            pts.pop();
            if (pts.length) pts.pop();
        }
        // one trail is enough for the draw budget; the others stay hidden
        this.trail.visible = pts.length > 1 && this === G.player;
        if (!this.trail.visible) return;
        const p = this.trail.geometry.attributes.position,
            c = this.trail.geometry.attributes.color;
        const tint = TEAM[this.team] ? TEAM[this.team].trail : [0.55, 0.78, 1];
        for (let i = 0; i < TRAIL_N; i++) {
            const q = pts[Math.min(i, pts.length - 1)],
                f = Math.max(0, 1 - i / (pts.length - 1)) * 0.6;
            p.setXYZ(i * 2, q[0].x, q[0].y, q[0].z);
            p.setXYZ(i * 2 + 1, q[1].x, q[1].y, q[1].z);
            c.setXYZ(i * 2, 0, 0, 0);
            c.setXYZ(i * 2 + 1, tint[0] * f, tint[1] * f, tint[2] * f);
        }
        p.needsUpdate = c.needsUpdate = true;
    };
}
