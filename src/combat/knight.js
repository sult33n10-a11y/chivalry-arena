import { count, countStrike } from '../match/record.js';
import { trainingEvent } from '../match/training.js';
import { MORPH, canMorph, morphTiming } from './rules.js';
import { DIFF } from '../ai/ai.js';
import { sfx } from '../audio/sfx.js';
import { KNEE, ikHand, ikHip, outcome, tmpQ, tmpV } from './outcome.js';
import { breakVoxel, collide, pillarBetween } from './physics.js';
import { POSES, UP, blendPose, ikEnd, ikMid, pose, solveLimb } from './poses.js';
import { angDiff, clamp, easeOut, lerp, rand } from '../core/math.js';
import { G } from '../core/shared.js';
import { ATTACK_DATA, BANDAGE, CHARGEABLE, CLASH_CHANCE, HEAVY, PARRY, WALK_SPEED, family, sameKindStrike } from '../data/combat.js';
import { DEFAULT_LOADOUT, WEAPONS, blockCost, cleanLoadout, guardOf, rawDamage, stopsAtFirst, strikeStats, throughBlock } from '../data/weapons.js';
import { lookParts } from '../scene/looks.js';
import { MODELS, buildShield, buildWeapon } from '../scene/weapon-models.js';
import { moveRemote, netEvent, netHitAttempt } from '../net/sync.js';
import { current, getTerrainHeight, voxelBlocks } from '../scene/arena.js';
import { MAPS, inStream } from '../data/maps.js';
import { netBreak } from '../net/sync.js';
import { GEO, TEAM, blobMat, brass, capeMat, darkSteel, leather, mail, slit, steel } from '../scene/knight-assets.js';
import { spawnEffekseerRing, spawnSandRipple } from '../scene/particles.js';
import { scene } from '../scene/renderer.js';
import { hash2 } from '../scene/textures.js';
import { popup, staminaShake } from '../ui/hud.js';
import { compactKnight } from '../scene/compact.js';
import { LOW_HP, lowHp } from '../data/low-hp.js';
import { TUNE } from '../data/tune.js';

export let TRAIL_N, fighters, Knight;

// sword raised high, held out to the side, or planted in front
let cheers;
function cheerPose(i) {
    cheers ||= [pose([0.1, 0.75, 0.25], [0, 1, 0.1]), pose([-0.55, 0.45, 0.2], [-0.8, 0.6, 0]), pose([0, 0.1, 0.45], [0, -1, 0.15])];
    return cheers[i];
}
export function setup1() {
    TRAIL_N = 14;
    G.swingCounter = 0;
    fighters = [];

    Knight = class Knight {
        constructor(team, slot, name) {
            this.team = team;
            this.slot = slot;
            this.name = this.baseName = name;
            this.id = 0;
            this.local = true;
            this.bot = true;
            this.frozen = false;
            this.net = null;
            this.q = 0;
            this.pos = new THREE.Vector3();
            this.vel = new THREE.Vector3();
            this.push = new THREE.Vector3();
            this.moveX = 0;
            this.moveZ = 0;
            this.quat = new THREE.Quaternion();
            this.yaw = 0;
            this.pose = pose([0, 0, 0.4], [0, 1, 0]);
            this.from = pose([0, 0, 0.4], [0, 1, 0]);
            this.body = 0.86 + hash2(slot + 3, team === 'red' ? 7 : 2) * 0.3;
            this.stride = 0;
            this.phase = Math.random() * 6;
            this.tip = new THREE.Vector3();
            this.hilt = new THREE.Vector3();
            this.loadout = { ...DEFAULT_LOADOUT };
            this.guard = guardOf(this.loadout);
            this.build();
            compactKnight(this);
            this.metalMeshes = lookParts(this);
            this.reset(0, 0, 0);
        }
        build() {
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
            this.bladeMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, metalness: 1.0, roughness: 0.15, envMapIntensity: 2.4, emissive: 0x000000 });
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
            this.trailPts = [];
            scene.add(this.root);
            scene.add(this.trail);
        }
        mountWeapon() {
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
        }
        setLoadout(l) {
            const next = cleanLoadout(l);
            if (next.weapon === this.loadout.weapon && next.shield === this.loadout.shield) return;
            this.loadout = next;
            this.guard = guardOf(next);
            this.mountWeapon();
        }
        stats(type) {
            return strikeStats(this.loadout, type);
        }
        dispose() {
            scene.remove(this.root);
            scene.remove(this.trail);
            this.trail.geometry.dispose();
            this.trail.material.dispose();
            this.cape.geometry.dispose();
            this.bladeMat.dispose();
        }
        reset(x, z, yaw) {
            this.pos.set(x, getTerrainHeight(x, z), z);
            this.vel.set(0, 0, 0);
            this.push.set(0, 0, 0);
            this.yaw = yaw;
            this.quat.setFromAxisAngle(UP, yaw);
            this.hp = 100;
            this.stam = 100;
            this.regenWait = 0;
            this.alive = true;
            this.st = 'idle';
            this.t = 0;
            this.dur = 0;
            this.attack = null;
            this.queued = null;
            this.wantParry = false;
            this.parryCd = 0;
            this.q = 0;
            this.net = null;
            this.netSwing = -1;
            this.predict = 0;
            this.behind = 0;
            this.riposte = 0;
            this.invuln = 0;
            this.holding = null;
            this.charged = false;
            this.counter = 0;
            this.armor = false;
            this.morphed = false;
            this.surge = false;
            this.surgeUsed = false;
            this.stuck = 0;
            this.blockHold = 0;
            this.fleeT = 0;
            this.windStart = 0;
            this.swingSpeed = 1;
            this.glint = 0;
            this.poise = 0;
            this.sinceHit = 99;
            this.bandages = 1;
            this.windT = 1;
            this.dead = 0;
            this.target = null;
            this.hitSet = new Set();
            this.ai = {
                next: rand(0.6, 1.4),
                side: Math.random() < 0.5 ? 1 : -1,
                sideT: 1,
                seen: 0,
                parryAt: -1,
                dashAt: -1,
                feintAt: -1,
                release: 0,
                stuck: 0,
                lastX: x,
                lastZ: z
            };
            blendPose(this.pose, POSES.guard, POSES.guard, 1);
            this.trailPts.length = 0;
            this.fall.rotation.set(0, 0, 0);
            this.fall.position.set(0, 0, 0);
        }
        set(st, dur) {
            this.q++;
            this.st = st;
            this.t = 0;
            this.dur = dur;
            blendPose(this.from, this.pose, this.pose, 1);
        }
        spend(n) {
            this.stam = Math.max(0, this.stam - n);
            this.regenWait = 0.85;
        }
        get busy() {
            return this.st !== 'idle';
        }

        // ---------- أوامر القتال ----------
        strike(type) {
            if (!this.alive) return false;
            // ضغطة أثناء التجهيز: تبديل الضربة إن سمحت القاعدة، وإلا تبقى هي الضربة التالية
            if (this.st === 'windup') {
                if (canMorph(this, type)) return this.morph(type);
                if (type !== this.attack) this.queued = type;
                return false;
            }
            const late = this.st === 'recover' && this.t > this.dur * 0.35;
            // هجوم مضاد: من وضع الصد بنفس نوع ضربة الخصم القادمة
            const counter =
                (this.st === 'parry' || this.st === 'parryEnd') &&
                this.riposte <= 0 &&
                fighters.some(
                    f =>
                        f.team !== this.team &&
                        (f.st === 'windup' || f.st === 'active') &&
                        f.attack &&
                        family(f.attack) === family(type) &&
                        f.pos.distanceTo(this.pos) < 3.5
                );
            if (this.st === 'active' || (this.st === 'recover' && !late) || (this.st === 'parryEnd' && !counter)) {
                this.queued = type;
                return false;
            }
            if (this.st !== 'idle' && this.st !== 'parry' && !late && !counter) return false;
            const a = this.stats(type);
            if (this.stam < a.stam * 0.6) {
                if (this === G.player && !G.demo) {
                    staminaShake();
                    popup('لا طاقة!', '#7dd3fc', this);
                }
                return false;
            }
            const combo = late && this.landed;
            this.spend(a.stam);
            this.attack = type;
            this.queued = null;
            this.landed = false;
            this.hitSet.clear();
            this.swing = ++G.swingCounter;
            this.power = this.riposte > 0 ? 1.35 : 1;
            this.surge = !this.surgeUsed && lowHp(this.hp);
            if (this.surge) {
                this.surgeUsed = true;
                this.power *= LOW_HP.damage;
                sfx.playSurge(this.pos);
            }
            this.fromRiposte = this.riposte > 0;
            if (this.fromRiposte && this === G.player) count('ripostes');
            this.charged = false;
            this.armor = this.riposte > 0;
            this.counter = counter ? 0.7 : 0;
            const speed = this.riposte > 0 ? 0.5 : combo ? 0.82 : 1;
            this.riposte = 0;
            this.morphed = false;
            this.windStart = 0;
            this.swingSpeed = speed;
            this.set('windup', a.wind * speed);
            this.windT = this.dur * 0.8;
            return true;
        }
        // نفس الضربة (نفس رقم السيف ونفس قائمة من أُصيبوا) بشكل آخر
        morph(type) {
            const next = morphTiming(this.t, this.dur, this.stats(type).wind, this.swingSpeed);
            this.spend(MORPH.cost);
            this.attack = type;
            this.morphed = true;
            this.holding = null;
            this.queued = null;
            this.set('windup', next.dur);
            this.t = this.windStart = next.t;
            this.windT = Math.max(next.t + 0.1, next.dur * 0.8);
            this.morphFx();
            if (this === G.player) trainingEvent('morph');
            if (this === G.player) count('morphs');
            if (this === G.player && !G.demo) popup('تبديل', '#fde68a', this);
            return true;
        }
        morphFx() {
            this.glint = 0.18;
            sfx.playScrape(this.pos);
        }
        parry() {
            if (!this.alive) return;
            // الضغط على الصد أثناء التجهيز = خداع (Feint)
            if (this.st === 'windup') {
                if (this.t < this.dur * 0.72 && this.stam > 10) {
                    this.spend(10);
                    this.attack = null;
                    this.set('parryEnd', 0.12);
                    if (this === G.player && !G.demo) popup('خداع', '#fde68a', this);
                }
                return;
            }
            const late = this.st === 'recover' && this.t > this.dur * 0.45;
            if ((this.st !== 'idle' && this.st !== 'heal' && !late) || this.parryCd > 0) return;
            this.attack = null;
            this.queued = null;
            this.set('parry', this.guard.hold);
        }
        endParry() {
            if (this.st === 'parry') {
                this.parryCd = 0.25;
                this.set('parryEnd', PARRY.recover);
            }
        }
        dash(x, z) {
            if (this.alive && this.stam < this.guard.dodge * 0.67 && this === G.player && !G.demo) staminaShake();
            if (!this.alive || this.stam < this.guard.dodge * 0.67) return;
            const early = this.st === 'windup' && this.t < this.dur * 0.5;
            if (this.st !== 'idle' && this.st !== 'parry' && this.st !== 'parryEnd' && this.st !== 'heal' && !early) return;
            const l = Math.hypot(x, z);
            if (l < 0.2) {
                x = -Math.sin(this.yaw);
                z = -Math.cos(this.yaw);
            } else {
                x /= l;
                z /= l;
            }
            this.spend(this.guard.dodge);
            this.attack = null;
            this.set('dash', 0.3);
            if (this === G.player && G.training && fighters.some(f => f !== this && (f.st === 'windup' || f.st === 'active'))) trainingEvent('dodge');
            this.invuln = 0.22;
            this.dashX = x;
            this.dashZ = z;
            sfx.playWhoosh(0.6, this.pos);
            spawnSandRipple(this.pos.x, this.pos.z);
            if (this === G.player && !G.demo) G.blurKick = 1;
        }

        bandage() {
            if (!this.alive || this.st !== 'idle' || !this.bandages || this.hp > 94) return false;
            this.bandages--;
            this.set('heal', BANDAGE.time);
            if (this === G.player) trainingEvent('bandage');
            if (this === G.player) count('bandages');
            sfx.playBandage(this.pos);
            return true;
        }
        // يُستدعى على جهاز صاحب الفارس المضروب فقط: يحسم النتيجة ثم يطبقها ويبلغ البقية
        receive(from, type, power, ox, oz, oy) {
            power = power || 1;
            const a = from.stats(type),
                heavy = !!(a.heavy || from.charged);
            const vx = ox !== undefined ? ox : this.pos.x,
                vz = oz !== undefined ? oz : this.pos.z,
                vy = oy !== undefined ? oy : this.yaw;
            const nx = vx - from.pos.x,
                nz = vz - from.pos.z,
                nl = Math.hypot(nx, nz) || 1;
            const facing = (Math.sin(vy) * -nx + Math.cos(vy) * -nz) / nl;
            const guarding = this.st === 'parry' && facing > 0.15,
                ready = this.st === 'windup' && facing > 0.15;
            let kind = 'hit',
                dmg = 0;
            if (this.invuln > 0) kind = 'dodge';
            else if (this.alive && from.alive && this.st === 'active' && this.attack && sameKindStrike(this.attack, type) && Math.random() < CLASH_CHANCE)
                kind = 'clash';
            else if (ready && this.counter > 0 && family(type) === family(this.attack)) kind = 'counter';
            else if (ready && this.armor)
                kind = 'armor'; // المرتدة تحمي صاحبها من ضربة واحدة أثناء تجهيزها
            else if (guarding)
                kind =
                    this.t <= this.guard.perfect + (this.loadout.weapon === 'longsword' ? 0.03 : 0)
                        ? 'perfect'
                        : this.stam <= blockCost(from.loadout, this.loadout, type, from.charged)
                          ? 'crush'
                          : 'guard';
            if (kind === 'hit' || kind === 'guard' || kind === 'crush') {
                let raw = rawDamage(from.loadout, type, { power, roll: 0.93 + Math.random() * 0.14, distance: nl });
                if (from.bot && !this.bot) raw *= DIFF[G.difficulty].dmg;
                // a block lets part of the damage through but never takes the last point of health
                if (kind === 'hit') dmg = Math.max(1, Math.round(raw * (facing < -0.35 ? 1.3 : 1)));
                else dmg = Math.max(0, Math.min(Math.floor(this.hp) - 1, throughBlock(raw, this.loadout, from.charged, from.loadout)));
            }
            outcome(this, from, kind, dmg, heavy, type);
            netEvent(this, from, kind, dmg, heavy, type);
        }
        die(from) {
            this.alive = false;
            this.attack = null;
            sfx.playDeath(this);
            sfx.cheer(true);
            this.dead = 0.001;
            this.set('dead', 1);
            this.surge = false;
            spawnEffekseerRing(this.pos.clone().setY(this.pos.y + 0.9), TEAM[this.team].spark, 3.4);
            if (!G.demo) {
                G.slowMo = 0.55;
                popup(this === G.player ? 'سقطت!' : 'سقط ' + this.name, TEAM[this.team] ? TEAM[this.team].fall : '#f87171', this, true);
            }
            if (from && from.ai) from.ai.next = 1;
        }

        // ---------- التحديث ----------
        update(dt) {
            if (this.frozen) {
                this.animate(dt);
                return;
            }
            this.t += dt;
            this.predict -= dt;
            this.counter -= dt;
            this.invuln -= dt;
            this.parryCd -= dt;
            this.riposte -= dt;
            this.regenWait -= dt;
            this.poise -= dt;
            this.sinceHit += dt;
            this.glint -= dt;
            if (this.alive && this.regenWait <= 0 && this.st !== 'parry') this.stam = Math.min(100, this.stam + this.guard.regen * dt);
            const a = this.attack && this.stats(this.attack);
            switch (this.st) {
                case 'windup':
                    // إبقاء زر الضربة مضغوطاً يحوّلها إلى ضربة ثقيلة
                    if (this.t >= this.dur && this.holding === this.attack && !this.charged && !this.morphed && CHARGEABLE.includes(this.attack)) {
                        this.charged = true;
                        this.power *= HEAVY.power;
                        this.dur += HEAVY.extra;
                        this.spend(6);
                    }
                    if (this.t >= this.dur) {
                        this.set('active', a.act);
                        if (this === G.player) countStrike(this.attack);
                        sfx.playWhoosh((a.heavy || this.charged ? 0.8 : 1.15) / Math.sqrt(WEAPONS[this.loadout.weapon].windup), this.pos);
                        if (this.charged || Math.random() < 0.45) sfx.playEffort(this, this.charged);
                        if (this === G.player && !G.demo) G.blurKick = 0.7;
                    }
                    break;
                case 'active':
                    this.sweep(a);
                    if (this.st === 'active' && this.t >= this.dur) {
                        if (this === G.player && !G.demo && !this.hitSet.size) {
                            const near = Math.min(...fighters.filter(e => e.team !== this.team && e.alive).map(e => e.pos.distanceTo(this.pos)));
                            popup(near > a.range ? 'خارج المدى' : 'أخطأت', '#cbd5e1', this);
                        }
                        this.set('recover', a.rec * (this.landed ? 0.85 : 1.1));
                    }
                    break;
                case 'recover':
                    if (this.queued && this.t > this.dur * 0.36) {
                        const q = this.queued;
                        this.queued = null;
                        if (this.strike(q)) break;
                    }
                    if (this.t >= this.dur) {
                        this.attack = null;
                        this.set('idle', 0);
                    }
                    break;
                case 'parry':
                    if (this.t >= this.dur) this.endParry();
                    break;
                case 'parryEnd':
                    if (this.queued && (this.riposte > 0 || this.t >= this.dur)) {
                        const q = this.queued;
                        this.queued = null;
                        this.set('idle', 0);
                        this.strike(q);
                        break;
                    }
                case 'heal':
                    if (this.st === 'heal') this.hp = Math.min(100, this.hp + (BANDAGE.heal / BANDAGE.time) * dt);
                case 'dash':
                case 'hit':
                case 'stun':
                    if (this.t >= this.dur) {
                        this.queued = null;
                        this.set('idle', 0);
                    }
                    break;
            }
            this.move(dt);
            this.animate(dt);
        }
        // النصل يعبر الأهداف زاويةً زاوية، فالضربة الجانبية تصيب من تمر به أولاً
        sweep(a) {
            if (!this.local) return; // صاحب الفارس فقط يكشف الضربات (الأونلاين) لتجنب الحساب المزدوج
            const k = this.t / this.dur;
            for (const e of fighters) {
                if (e.team === this.team || !e.alive || this.hitSet.has(e)) continue;
                const dx = e.pos.x - this.pos.x,
                    dz = e.pos.z - this.pos.z,
                    dist = Math.hypot(dx, dz);
                const rel = angDiff(Math.atan2(dx, dz), this.yaw);
                if (dist > a.range || Math.abs(rel) > a.arc) continue;
                if (stopsAtFirst(this.loadout, this.charged) && [...this.hitSet].some(h => h !== 'wood')) break;
                const need = a.side ? clamp(0.5 + (a.side * rel) / (a.arc * 2), 0.08, 0.92) : 0.4;
                if (k < need || pillarBetween(this.pos, e.pos)) continue;
                this.hitSet.add(e);
                if (e.local) e.receive(this, this.attack, this.power);
                else netHitAttempt(this, e, this.attack, this.power); // خصم أونلاين: محاولة إصابة تُحسم على جهازه
                if (this.st !== 'active') return;
                if (stopsAtFirst(this.loadout, this.charged)) break;
            }
            if (k > 0.4 && !this.hitSet.has('wood')) {
                const b = voxelBlocks.find(v => {
                    const dx = v.position.x - this.pos.x,
                        dz = v.position.z - this.pos.z;
                    return v.position.y < this.pos.y + 2 && Math.hypot(dx, dz) < 1.7 && Math.abs(angDiff(Math.atan2(dx, dz), this.yaw)) < 0.6;
                });
                if (b) {
                    this.hitSet.add('wood');
                    netBreak(b.userData.id);
                    breakVoxel(b);
                }
            }
        }
        move(dt) {
            if (!this.local) return moveRemote(this, dt);
            let mx = this.moveX,
                mz = this.moveZ,
                sp = 1;
            const st = this.st;
            if (st === 'windup') sp = 0.72;
            else if (st === 'active') sp = 0.35;
            else if (st === 'recover') sp = 0.55;
            else if (st === 'parry') sp = 0.5;
            else if (st === 'stun' || st === 'hit' || st === 'dead') sp = 0;
            if (this.stuck > 0) {
                this.stuck -= dt;
                this.vel.set(0, 0, 0);
                return;
            }
            let slow = G.effects !== false && inStream(current, this.pos.z) ? MAPS[current].special.speed : 1;
            if (G.effects !== false && current === 'desert') {
                const hands = WEAPONS[this.loadout.weapon].hands;
                slow *= TUNE.desertWalk * (TUNE.desertShield[this.loadout.shield] || 1) * (TUNE.desertHands[hands] || 1);
            }
            const fx = Math.sin(this.yaw),
                fz = Math.cos(this.yaw);
            if (mx * fx + mz * fz < -0.3) sp *= 0.78;
            let tx = mx * WALK_SPEED * this.guard.speed * sp * slow,
                tz = mz * WALK_SPEED * this.guard.speed * sp * slow;
            if (st === 'active') {
                tx += fx * 1.9;
                tz += fz * 1.9;
            }
            if (st === 'dash') {
                const s = 9.5 * (1 - (0.55 * this.t) / this.dur);
                this.vel.x = this.dashX * s;
                this.vel.z = this.dashZ * s;
            } else {
                const k = 1 - Math.exp(-13 * dt);
                this.vel.x += (tx - this.vel.x) * k;
                this.vel.z += (tz - this.vel.z) * k;
            }
            this.pos.x += (this.vel.x + this.push.x) * dt;
            this.pos.z += (this.vel.z + this.push.z) * dt;
            this.push.multiplyScalar(Math.exp(-7 * dt));
            collide(this);
            this.pos.y = lerp(this.pos.y, getTerrainHeight(this.pos.x, this.pos.z) + 0.015, 1 - Math.exp(-18 * dt));
            // 11. دوران سلس بالكواتيرنيون نحو الهدف
            if (this.alive && this.target && st !== 'stun') {
                const want = Math.atan2(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z);
                const rate = st === 'active' ? 2.5 : st === 'windup' ? 8 : 11;
                this.quat.slerp(tmpQ.setFromAxisAngle(UP, want), 1 - Math.exp(-rate * dt));
                tmpV.set(0, 0, 1).applyQuaternion(this.quat);
                this.yaw = Math.atan2(tmpV.x, tmpV.z);
            }
        }
        animate(dt) {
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
            this.plume.rotation.set(
                Math.sin(G.clock * 5.2 + this.slot) * 0.06 - clamp(lz * 0.05, -0.25, 0.3),
                0,
                Math.sin(G.clock * 3.7 + this.slot * 2) * 0.09
            );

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
        }
        updateTrail() {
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
        }
    };
}
