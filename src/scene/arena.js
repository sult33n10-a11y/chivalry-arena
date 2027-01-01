import { MAPS, mapId } from '../data/maps.js';
import { G } from '../core/shared.js';
import { applyMapLight } from './lighting.js';
import { scene } from './renderer.js';
import { clothTex, fbm, floorTex, hash2, leatherTex, stoneTex, woodTex } from './textures.js';
import { rememberLife } from './life.js';
import { emit } from '../combat/hooks.js';

let blockId = 0;
export let ARENA_RADIUS,
    current,
    world,
    barrelMat,
    crateMat,
    lavaMat,
    ash,
    torchLights,
    torchFlames,
    sandRipples,
    voxelBlocks,
    obstaclePillars,
    rayTraceUniforms,
    rayPoolMat;

const dummy = new THREE.Object3D();

// 27. Terrain3D Height Sampling Function
export function getTerrainHeight(x, z) {
    const r = Math.hypot(x, z);
    const bowl = Math.max(0, (r - 8.5) * 0.08);
    const map = MAPS[current || 'arena'];
    let n = (fbm(x * 0.22 + 10, z * 0.22 + 10) - 0.5) * map.bumps;
    if (map.special?.type === 'stream' && Math.abs(z) < map.special.half + 0.3) n -= 0.07 * Math.min(1, (map.special.half + 0.3 - Math.abs(z)) * 2);
    return bowl + n;
}

function std(tex, color, extra = {}) {
    return new THREE.MeshStandardMaterial({
        color,
        map: tex.map,
        normalMap: tex.normalMap,
        roughnessMap: tex.roughnessMap,
        roughness: extra.roughness ?? 0.9,
        metalness: extra.metalness ?? 0.04,
        ...extra
    });
}

function instanced(geo, mat, count, fill) {
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    for (let i = 0; i < count; i++) {
        fill(dummy, i);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
    }
    world.add(mesh);
    return mesh;
}

function placed(geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(sx, sy, sz)
    );
    g.applyMatrix4(m);
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
}

function mergeGeos(geos) {
    let count = 0;
    for (const g of geos) count += g.attributes.position.count;
    const position = new Float32Array(count * 3);
    const normal = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2);
    let offset = 0;
    for (const g of geos) {
        position.set(g.attributes.position.array, offset * 3);
        if (g.attributes.normal) normal.set(g.attributes.normal.array, offset * 3);
        if (g.attributes.uv) uv.set(g.attributes.uv.array, offset * 2);
        offset += g.attributes.position.count;
        g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(position, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return out;
}

function columnParts(x = 0) {
    return [
        placed(new THREE.BoxGeometry(0.92, 0.28, 0.92), x, 0.14, 0),
        placed(new THREE.CylinderGeometry(0.3, 0.36, 0.22, 12), x, 0.38, 0),
        placed(new THREE.CylinderGeometry(0.24, 0.3, 2.85, 12), x, 1.9, 0),
        placed(new THREE.CylinderGeometry(0.34, 0.24, 0.18, 12), x, 3.4, 0),
        placed(new THREE.BoxGeometry(0.78, 0.14, 0.78), x, 3.56, 0),
        placed(new THREE.BoxGeometry(0.96, 0.16, 0.96), x, 3.72, 0)
    ];
}

function columnGeo() {
    return mergeGeos(columnParts());
}

function bayGeo() {
    return mergeGeos([
        ...columnParts(-0.78),
        ...columnParts(0.78),
        placed(new THREE.TorusGeometry(0.78, 0.15, 7, 14, Math.PI), 0, 3.78, 0),
        placed(new THREE.BoxGeometry(1.9, 0.22, 0.42), 0, 4.62, 0),
        placed(new THREE.BoxGeometry(0.34, 0.7, 0.34), 0, 4.2, 0)
    ]);
}

function seatGeo() {
    return mergeGeos([
        placed(new THREE.BoxGeometry(2.55, 0.28, 0.95), 0, 0, 0.08),
        placed(new THREE.BoxGeometry(2.55, 0.46, 0.22), 0, 0.34, -0.42),
        placed(new THREE.BoxGeometry(2.55, 0.16, 0.55), 0, -0.2, 0.42)
    ]);
}

function wallSegGeo() {
    return mergeGeos([
        placed(new THREE.BoxGeometry(3.4, 2.6, 0.72), 0, 1.3, 0),
        placed(new THREE.BoxGeometry(1.15, 1.5, 0.58), -0.95, 3.15, 0.04),
        placed(new THREE.BoxGeometry(0.85, 1.05, 0.5), 0.85, 2.85, -0.02),
        placed(new THREE.BoxGeometry(0.7, 0.42, 0.46), 0.15, 3.55, 0.08),
        placed(new THREE.BoxGeometry(0.55, 0.7, 0.4), -0.2, 0.35, 0.42, 0.2, 0.4, 0.1)
    ]);
}

function rubbleGeo() {
    return mergeGeos([
        placed(new THREE.DodecahedronGeometry(0.42, 0), 0, 0.22, 0, 0.3, 0.4, 0.1),
        placed(new THREE.BoxGeometry(0.55, 0.28, 0.38), 0.38, 0.14, 0.12, 0.1, 0.5, 0.2),
        placed(new THREE.DodecahedronGeometry(0.26, 0), -0.32, 0.16, 0.18, 0.2, 0.8, 0),
        placed(new THREE.BoxGeometry(0.34, 0.18, 0.5), 0.08, 0.1, -0.28, 0, 0.3, 0.15)
    ]);
}

function brazierGeo() {
    return mergeGeos([
        placed(new THREE.CylinderGeometry(0.28, 0.36, 1.05, 8), 0, 0.52, 0),
        placed(new THREE.CylinderGeometry(0.46, 0.28, 0.32, 10), 0, 1.18, 0),
        placed(new THREE.TorusGeometry(0.4, 0.045, 6, 12), 0, 1.34, 0, Math.PI / 2, 0, 0)
    ]);
}

function trunkGeo() {
    return mergeGeos([
        placed(new THREE.CylinderGeometry(0.55, 0.78, 0.45, 8), 0, 0.22, 0),
        placed(new THREE.CylinderGeometry(0.28, 0.46, 6.4, 8), 0, 3.4, 0),
        placed(new THREE.CylinderGeometry(0.16, 0.24, 2.3, 6), 0.85, 4.35, 0.15, 0, 0.2, 1.05),
        placed(new THREE.CylinderGeometry(0.14, 0.22, 2.05, 6), -0.75, 4.75, -0.2, 0.25, 0.4, -0.95),
        placed(new THREE.CylinderGeometry(0.12, 0.18, 1.7, 6), 0.15, 5.35, 0.7, 0.9, 0.2, 0.15)
    ]);
}

function bushGeo() {
    return mergeGeos([
        placed(new THREE.IcosahedronGeometry(0.42, 0), 0, 0.22, 0, 0.2, 0.4, 0.1, 1.3, 0.7, 1.15),
        placed(new THREE.IcosahedronGeometry(0.32, 0), 0.28, 0.16, 0.12, 0.3, 0.8, 0.15, 1.15, 0.62, 1.05),
        placed(new THREE.IcosahedronGeometry(0.28, 0), -0.24, 0.14, -0.1, 0.15, 0.2, 0.2, 1.1, 0.58, 1)
    ]);
}

function crownGeo() {
    return mergeGeos([
        placed(new THREE.IcosahedronGeometry(1.05, 1), 0, 0.05, 0, 0.35, 0.4, 0.15, 1.7, 0.55, 1.45),
        placed(new THREE.IcosahedronGeometry(0.88, 1), 1.25, -0.08, 0.35, 0.2, 0.9, 0.25, 1.4, 0.5, 1.15),
        placed(new THREE.IcosahedronGeometry(0.8, 1), -1.15, -0.02, -0.4, 0.45, 0.25, 0.1, 1.35, 0.48, 1.2),
        placed(new THREE.ConeGeometry(1.05, 1.7, 7), 0.1, 0.85, -0.05, 0.12, 0.35, 0.04),
        placed(new THREE.ConeGeometry(0.82, 1.35, 6), -0.55, 0.62, 0.5, -0.18, 0.2, 0.08),
        placed(new THREE.ConeGeometry(0.78, 1.28, 6), 0.72, 0.55, 0.42, 0.22, 0.55, -0.1),
        placed(new THREE.IcosahedronGeometry(0.52, 0), -0.15, 0.28, 0.95, 0.3, 0.5, 0.2, 1.25, 0.5, 1.05),
        placed(new THREE.IcosahedronGeometry(0.62, 0), 0.35, 0.42, -0.85, 0.2, 0.7, 0.15, 1.35, 0.52, 1.1),
        placed(new THREE.ConeGeometry(0.7, 1.2, 6), -0.2, 1.05, 0.15, 0.08, 0.4, 0.05)
    ]);
}

function houseGeo() {
    return mergeGeos([
        placed(new THREE.BoxGeometry(3.2, 0.42, 2.5), 0, -1.85, 0),
        placed(new THREE.BoxGeometry(3.05, 3.5, 2.35), 0, -0.05, 0),
        placed(new THREE.BoxGeometry(3.28, 0.16, 2.55), 0, 1.78, 0),
        placed(new THREE.BoxGeometry(0.18, 3.4, 0.18), -1.45, -0.05, 1.12),
        placed(new THREE.BoxGeometry(0.18, 3.4, 0.18), 1.45, -0.05, 1.12),
        placed(new THREE.BoxGeometry(2.9, 0.14, 0.16), 0, 0.7, 1.16)
    ]);
}

function roofGeo() {
    const shape = new THREE.Shape();
    shape.moveTo(-1.72, 0);
    shape.lineTo(1.72, 0);
    shape.lineTo(0, 1.15);
    shape.closePath();
    const roof = new THREE.ExtrudeGeometry(shape, { depth: 2.7, bevelEnabled: false });
    roof.translate(0, 1.82, -1.35);
    return mergeGeos([roof, placed(new THREE.BoxGeometry(0.38, 1.05, 0.38), 0.95, 2.55, -0.4)]);
}

function openingGeo() {
    return mergeGeos([
        placed(new THREE.BoxGeometry(0.72, 1.4, 0.08), 0, -1.05, 1.2),
        placed(new THREE.BoxGeometry(0.52, 0.66, 0.08), -0.9, 0.28, 1.2),
        placed(new THREE.BoxGeometry(0.52, 0.66, 0.08), 0.9, 0.28, 1.2)
    ]);
}

function ruinGeo() {
    return mergeGeos([
        placed(new THREE.BoxGeometry(2.4, 1.7, 0.55), 0, 0.85, 0),
        placed(new THREE.BoxGeometry(0.7, 1.15, 0.5), -0.7, 2.15, 0.02),
        placed(new THREE.BoxGeometry(0.55, 0.7, 0.46), 0.55, 1.9, -0.02),
        placed(new THREE.BoxGeometry(0.9, 0.32, 0.7), 0.85, 0.16, 0.45, 0.1, 0.4, 0.2),
        placed(new THREE.BoxGeometry(0.48, 0.28, 0.4), -0.95, 0.14, 0.35, 0, 0.6, 0.1),
        placed(new THREE.TorusGeometry(0.42, 0.09, 6, 10, Math.PI), 0.15, 1.55, 0.08)
    ]);
}

function fortGeo() {
    return mergeGeos([
        placed(new THREE.BoxGeometry(4.2, 2.4, 2.2), 0, 1.2, 0),
        placed(new THREE.CylinderGeometry(0.7, 0.82, 3.6, 8), -1.8, 1.8, 0),
        placed(new THREE.CylinderGeometry(0.7, 0.82, 3.6, 8), 1.8, 1.8, 0),
        placed(new THREE.ConeGeometry(0.95, 1.1, 8), -1.8, 4.1, 0),
        placed(new THREE.ConeGeometry(0.95, 1.1, 8), 1.8, 4.1, 0),
        placed(new THREE.BoxGeometry(4.4, 0.28, 0.28), 0, 2.5, 1.05)
    ]);
}

function towerGeo() {
    return mergeGeos([
        placed(new THREE.CylinderGeometry(1.05, 1.2, 6.2, 8), 0, 3.1, 0),
        placed(new THREE.CylinderGeometry(1.25, 1.25, 0.28, 8), 0, 6.3, 0),
        placed(new THREE.ConeGeometry(1.45, 1.6, 8), 0, 7.2, 0),
        placed(new THREE.BoxGeometry(0.28, 0.7, 0.08), 0, 3.4, 1.12)
    ]);
}

function rockGeo() {
    return mergeGeos([
        placed(new THREE.DodecahedronGeometry(0.85, 0), 0, 0.45, 0, 0.3, 0.4, 0.1, 1.15, 0.8, 1),
        placed(new THREE.DodecahedronGeometry(0.55, 0), 0.55, 0.28, 0.25, 0.2, 0.7, 0.3, 1, 0.7, 0.9),
        placed(new THREE.DodecahedronGeometry(0.42, 0), -0.48, 0.22, -0.2, 0.4, 0.2, 0.1),
        placed(new THREE.BoxGeometry(0.7, 0.28, 0.5), 0.1, 0.12, 0.5, 0.1, 0.5, 0.15)
    ]);
}

function peakGeo() {
    return mergeGeos([
        placed(new THREE.DodecahedronGeometry(4.4, 0), 0, 1.2, 0, 0.2, 0.3, 0.1, 1.1, 1.7, 1),
        placed(new THREE.DodecahedronGeometry(3.2, 0), 2.6, -0.6, 1.2, 0.5, 0.3, 0.2, 1.2, 1.1, 1),
        placed(new THREE.DodecahedronGeometry(2.8, 0), -2.5, -1.1, -1.1, 0.2, 0.7, 0.1, 1.1, 1.4, 0.9),
        placed(new THREE.DodecahedronGeometry(2.1, 0), -0.8, 3.4, 0.6, 0.3, 0.2, 0.4, 0.8, 1.3, 0.7),
        placed(new THREE.DodecahedronGeometry(1.8, 0), 1.1, 2.2, -1.4, 0.1, 0.5, 0.2)
    ]);
}

export function buildArena() {
    const map = MAPS[current];
    const floorSet = floorTex(map.floor);
    // 27. Terrain3D displaced circular ground mesh
    const floorGeo = new THREE.PlaneGeometry((ARENA_RADIUS + 2) * 2, (ARENA_RADIUS + 2) * 2, 64, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const posAttr = floorGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        posAttr.setY(i, getTerrainHeight(vx, vz));
    }
    floorGeo.computeVertexNormals();
    const tint = new Float32Array(posAttr.count * 3);
    for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i),
            vz = posAttr.getZ(i);
        const v = 0.72 + fbm(vx * 0.55 + 40, vz * 0.55 + 40) * 0.28;
        let r = v,
            g = v * 0.96,
            b = v * 0.9;
        if (map.special?.type === 'stream') {
            const wet = Math.max(0, 1 - Math.abs(vz) / (map.special.half + 0.55));
            r *= 1 - wet * 0.42;
            g *= 1 - wet * 0.34;
            b *= 1 - wet * 0.22;
        }
        tint.set([r, g, b], i * 3);
    }
    floorGeo.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    const floorMat = std(floorSet, map.ground, {
        vertexColors: true,
        roughness: 0.96,
        metalness: 0.02,
        normalScale: new THREE.Vector2(0.38, 0.38),
        displacementMap: floorSet.dispMap,
        displacementScale: 0.004
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    world.add(floor);

    const stonePillarMat = std(stoneTex, 0x6a6258, { roughness: 0.94, metalness: 0.03, normalScale: new THREE.Vector2(0.85, 0.85) });
    const woodMat = std(woodTex, 0x4a3424, { roughness: 0.86, metalness: 0.02 });
    buildObstacles(map.obstacles, stonePillarMat, woodMat);
    if (current !== 'arena') return buildSurroundings(map, stonePillarMat, woodMat);

    // Ruined colosseum: arched bays, tiered seating, broken outer wall, rubble
    const arcade = 20;
    instanced(bayGeo(), stonePillarMat, arcade, (o, i) => {
        const angle = (i / arcade) * Math.PI * 2;
        const r = ARENA_RADIUS + 1.15;
        const broken = hash2(i, 7) > 0.84;
        o.position.set(Math.cos(angle) * r, 0, Math.sin(angle) * r);
        o.rotation.set(broken ? 0.05 : 0, -angle - Math.PI / 2, broken ? 0.04 : 0);
        o.scale.set(1, broken ? 0.72 : 0.96 + hash2(i, 2) * 0.08, 1);
    });
    const seatCount = 28;
    instanced(seatGeo(), stonePillarMat, seatCount * 3, (o, i) => {
        const tier = Math.floor(i / seatCount);
        const slot = i % seatCount;
        const angle = (slot / seatCount) * Math.PI * 2 + tier * 0.03;
        const r = ARENA_RADIUS + 2.55 + tier * 1.22;
        o.position.set(Math.cos(angle) * r, 0.55 + tier * 0.72, Math.sin(angle) * r);
        o.rotation.set(0, -angle - Math.PI / 2, 0);
        o.scale.set(0.94 + hash2(i, tier + 3) * 0.1, 1, 1);
    });
    instanced(wallSegGeo(), stonePillarMat, 22, (o, i) => {
        const angle = (i / 22) * Math.PI * 2 + 0.08;
        const r = ARENA_RADIUS + 6.4;
        const fallen = hash2(i, 9) > 0.86;
        o.position.set(Math.cos(angle) * r, fallen ? 0.4 : 0, Math.sin(angle) * r);
        o.rotation.set(fallen ? 0.18 : 0, -angle - Math.PI / 2, fallen ? 0.12 : 0);
        o.scale.set(0.92 + hash2(i, 4) * 0.16, fallen ? 0.45 : 0.85 + hash2(i, 5) * 0.3, 1);
    });
    instanced(rubbleGeo(), stonePillarMat, 26, (o, i) => {
        const angle = (i / 26) * Math.PI * 2 + hash2(i, 6);
        const r = ARENA_RADIUS + 1.7 + hash2(i, 8) * 4.2;
        o.position.set(Math.cos(angle) * r, 0, Math.sin(angle) * r);
        o.rotation.set(0, hash2(i, 2) * 6, 0);
        o.scale.setScalar(0.8 + hash2(i, 3) * 0.7);
    });

    const bannerCloth = (color, sheen) =>
        new THREE.MeshPhysicalMaterial({
            color,
            map: clothTex.map,
            roughness: 0.86,
            sheen: new THREE.Color(sheen),
            side: THREE.DoubleSide
        });
    const tatter = (() => {
        const s = new THREE.Shape();
        s.moveTo(-0.72, 1.55);
        s.lineTo(0.72, 1.55);
        s.lineTo(0.66, -0.85);
        s.lineTo(0.38, -1.45);
        s.lineTo(0.1, -0.95);
        s.lineTo(-0.16, -1.6);
        s.lineTo(-0.42, -1.05);
        s.lineTo(-0.68, -1.35);
        s.closePath();
        return new THREE.ShapeGeometry(s);
    })();
    const bannerMat = bannerCloth(0xffffff, 0x222018);

    const segments = 32;
    const ringCount = segments / 4;
    const braziers = new THREE.InstancedMesh(
        brazierGeo(),
        new THREE.MeshStandardMaterial({ color: 0x3a342e, metalness: 0.45, roughness: 0.62, map: stoneTex.map, emissive: 0x4a1c08, emissiveIntensity: 0.55 }),
        ringCount
    );
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.055, 4.4, 8), woodMat, ringCount);
    const banners = new THREE.InstancedMesh(tatter, bannerMat, ringCount);
    const bannerBlue = new THREE.Color(0x2a3348);
    const bannerRed = new THREE.Color(0x5a2c28);
    let ring = 0;
    for (let i = 0; i < segments; i += 4) {
        const angle = (i / segments) * Math.PI * 2;
        const tx = Math.cos(angle) * (ARENA_RADIUS - 1.35);
        const tz = Math.sin(angle) * (ARENA_RADIUS - 1.35);
        dummy.position.set(tx, 0, tz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1.15, 1.15, 1.15);
        dummy.updateMatrix();
        braziers.setMatrixAt(ring, dummy.matrix);

        torchFlames.push({ x: tx, z: tz, baseY: 1.95, phase: Math.random() * Math.PI * 2, index: ring });

        const tLight = new THREE.PointLight(0xff8a3a, 2.8, 16);
        tLight.position.set(tx, 2.05, tz);
        world.add(tLight);
        torchLights.push({ light: tLight, phase: Math.random() * Math.PI * 2 });

        dummy.scale.set(1, 1, 1);
        dummy.position.set(Math.cos(angle) * (ARENA_RADIUS + 0.35), 3.15, Math.sin(angle) * (ARENA_RADIUS + 0.35));
        dummy.updateMatrix();
        poles.setMatrixAt(ring, dummy.matrix);
        dummy.position.set(Math.cos(angle) * (ARENA_RADIUS + 0.12), 2.85, Math.sin(angle) * (ARENA_RADIUS + 0.12));
        dummy.rotation.set(0, -angle + Math.PI / 2, 0);
        dummy.updateMatrix();
        banners.setMatrixAt(ring, dummy.matrix);
        banners.setColorAt(ring, i < 16 ? bannerBlue : bannerRed);
        ring++;
    }
    banners.instanceColor.needsUpdate = true;
    rememberLife(banners, 'banner');
    const flames = new THREE.InstancedMesh(
        new THREE.ConeGeometry(0.38, 1.15, 8),
        new THREE.MeshBasicMaterial({ color: 0xffb24a, toneMapped: false }),
        ringCount
    );
    torchFlames.mesh = flames;
    braziers.castShadow = true;
    braziers.receiveShadow = true;
    world.add(braziers, poles, banners, flames);
    const smoke = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.22, 6, 5),
        new THREE.MeshBasicMaterial({ color: 0x6a5a4a, transparent: true, opacity: 0.28, depthWrite: false }),
        ringCount
    );
    for (let i = 0; i < ringCount; i++) {
        const angle = ((i * 4) / segments) * Math.PI * 2;
        dummy.position.set(Math.cos(angle) * (ARENA_RADIUS - 1.35), 2.2, Math.sin(angle) * (ARENA_RADIUS - 1.35));
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        smoke.setMatrixAt(i, dummy.matrix);
    }
    smoke.userData.fx = true;
    rememberLife(smoke, 'smoke');
    world.add(smoke);
}

function buildObstacles(list, stone, wood) {
    const byKind = {};
    for (const o of list) (byKind[o.kind] ||= []).push(o);
    if (byKind.pillar) {
        instanced(columnGeo(), stone, byKind.pillar.length, (d, i) => {
            const o = byKind.pillar[i];
            d.position.set(o.x, 0, o.z);
            d.rotation.set(0, hash2(i, 2), 0);
            d.scale.set(1.35, 0.92, 1.35);
        });
    }
    if (byKind.trunk) {
        instanced(trunkGeo(), wood, byKind.trunk.length, (d, i) => {
            const o = byKind.trunk[i];
            d.position.set(o.x, 0, o.z);
            d.rotation.set(0, hash2(i, 2) * 6, 0);
            d.scale.set(1.05, 0.92, 1.05);
        });
        rememberLife(
            instanced(crownGeo(), std(floorTex('grass'), 0x3a4e2c, { roughness: 0.97 }), byKind.trunk.length, (d, i) => {
                const o = byKind.trunk[i];
                d.position.set(o.x, 5.35, o.z);
                d.rotation.set(hash2(i, 3) * 0.3, hash2(i, 4) * 3, 0);
                d.scale.set(1.45, 1.2, 1.4);
            }),
            'tree'
        );
    }
    if (byKind.column) {
        const sandStone = std(stoneTex, 0x8a7352, { roughness: 0.92 });
        instanced(columnGeo(), sandStone, byKind.column.length, (d, i) => {
            const o = byKind.column[i];
            d.position.set(o.x, 0, o.z);
            d.rotation.set(hash2(i, 1) > 0.7 ? 0.12 : 0, hash2(i, 2), 0);
            d.scale.set(1.15, 0.72 + hash2(i, 3) * 0.2, 1.15);
        });
    }
    if (byKind.basalt) {
        const rock = std(stoneTex, 0x1c1a1c, { roughness: 0.78 });
        instanced(rockGeo(), rock, byKind.basalt.length, (d, i) => {
            const o = byKind.basalt[i];
            d.position.set(o.x, 0, o.z);
            d.rotation.set(0, hash2(i, 2) * 6, 0);
            d.scale.set(1.15, 1.35, 1.15);
        });
    }
    if (byKind.cart) {
        const carts = byKind.cart;
        instanced(new THREE.BoxGeometry(1.6, 0.55, 1.0), wood, carts.length, (d, i) => {
            const o = carts[i];
            d.position.set(o.x, 0.75, o.z);
            d.rotation.set(0, Math.atan2(o.x, o.z) + Math.PI / 2, 0);
            d.scale.set(1, 1, 1);
        });
        instanced(new THREE.BoxGeometry(1.7, 0.1, 1.1), std(leatherTex, 0x5a3830, { roughness: 0.84 }), carts.length, (d, i) => {
            const o = carts[i];
            d.position.set(o.x, 1.72, o.z);
            d.rotation.set(0, Math.atan2(o.x, o.z) + Math.PI / 2, 0);
            d.scale.set(1, 1, 1);
        });
        instanced(new THREE.TorusGeometry(0.38, 0.07, 8, 16), wood, carts.length * 2, (d, i) => {
            const o = carts[Math.floor(i / 2)];
            const turn = Math.atan2(o.x, o.z) + Math.PI / 2;
            const s = i % 2 ? 1 : -1;
            d.position.set(o.x + Math.cos(turn) * 0.62 * s, 0.4, o.z - Math.sin(turn) * 0.62 * s);
            d.rotation.set(0, turn, 0);
            d.scale.set(1, 1, 1);
        });
    }
}

function tatterBanner() {
    const s = new THREE.Shape();
    s.moveTo(-0.42, 0.9);
    s.lineTo(0.42, 0.9);
    s.lineTo(0.36, -0.55);
    s.lineTo(0.12, -0.95);
    s.lineTo(-0.08, -0.6);
    s.lineTo(-0.38, -0.88);
    s.closePath();
    return new THREE.ShapeGeometry(s);
}

function bannerClothLite() {
    return new THREE.MeshStandardMaterial({ color: 0x6a3030, map: clothTex.map, roughness: 0.86, side: THREE.DoubleSide });
}

function buildSurroundings(map, stone, wood) {
    const ring = (geo, mat, count, radius, y, jitter = 0.6) =>
        instanced(geo, mat, count, (o, i) => {
            const a = (i / count) * Math.PI * 2,
                r = radius + hash2(i, 11) * jitter;
            o.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
            o.rotation.set(0, -a + hash2(i, 12) * 0.5, 0);
            o.scale.setScalar(0.8 + hash2(i, 13) * 0.45);
        });
    if (current === 'forest') {
        ring(trunkGeo(), wood, 32, ARENA_RADIUS + 2.4, 0, 2.4);
        rememberLife(ring(crownGeo(), std(floorTex('grass'), 0x2f4426, { roughness: 0.97 }), 32, ARENA_RADIUS + 2.7, 5.15, 2.8), 'tree');
        rememberLife(ring(crownGeo(), std(floorTex('grass'), 0x3a5230, { roughness: 0.96 }), 24, ARENA_RADIUS + 5.1, 6.15, 3.2), 'tree');
        instanced(ruinGeo(), std(stoneTex, 0x6a6458, { roughness: 0.95 }), 8, (o, i) => {
            const a = (i / 8) * Math.PI * 2 + 0.2,
                r = ARENA_RADIUS + 0.2 + hash2(i, 11) * 0.35;
            o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
            o.rotation.set(0, -a + hash2(i, 12) * 0.35, 0);
            o.scale.setScalar(2.05 + hash2(i, 13) * 0.35);
        });
        ring(rubbleGeo(), std(floorTex('dirt'), 0x3a3428, { roughness: 1 }), 18, ARENA_RADIUS - 0.6, 0, 0.8);
        rememberLife(ring(bushGeo(), std(floorTex('grass'), 0x2a3c22, { roughness: 0.98 }), 20, ARENA_RADIUS - 0.35, 0, 0.7), 'tree');
        // r128 stores hex as linear, then sRGB output lifts it. These channels land as dark forest water.
        const waterMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.94, toneMapped: false });
        waterMat.color.setRGB(0.012, 0.034, 0.028);
        const water = new THREE.Mesh(new THREE.PlaneGeometry(ARENA_RADIUS * 2, map.special.half * 2).rotateX(-Math.PI / 2), waterMat);
        water.position.y = 0.02;
        world.add(water);
    } else if (current === 'desert') {
        ring(
            new THREE.SphereGeometry(5.4, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.38, 1),
            std(floorTex('sand'), 0xa88858, { roughness: 0.96 }),
            16,
            ARENA_RADIUS + 7,
            -0.15,
            3
        );
        ring(ruinGeo(), std(stoneTex, 0x7a684c, { roughness: 0.94 }), 14, ARENA_RADIUS + 1.1, 0, 0.8);
        ring(columnGeo(), std(stoneTex, 0x8a7352, { roughness: 0.92 }), 12, ARENA_RADIUS + 2.6, 0, 1);
        ring(rubbleGeo(), std(stoneTex, 0x6e5c42, { roughness: 0.95 }), 16, ARENA_RADIUS + 1.5, 0, 1.2);
        instanced(fortGeo(), std(stoneTex, 0x7a684c, { roughness: 0.94 }), 6, (o, i) => {
            const a = (i / 6) * Math.PI * 2 + 0.35,
                r = ARENA_RADIUS + 13.5 + hash2(i, 11) * 1.4;
            o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
            o.rotation.set(0, -a + hash2(i, 12) * 0.3, 0);
            o.scale.setScalar(1.9 + hash2(i, 13) * 0.4);
        });
        const dust = new THREE.InstancedMesh(
            new THREE.SphereGeometry(0.08, 5, 4),
            new THREE.MeshBasicMaterial({ color: 0xd8bc90, transparent: true, opacity: 0.12, depthWrite: false }),
            28
        );
        for (let i = 0; i < 28; i++) {
            dummy.position.set((hash2(i, 2) - 0.5) * 22, 0.4 + hash2(i, 3) * 1.6, (hash2(i, 4) - 0.5) * 22);
            dummy.scale.setScalar(0.35 + hash2(i, 5) * 0.35);
            dummy.updateMatrix();
            dust.setMatrixAt(i, dummy.matrix);
        }
        dust.userData.fx = true;
        rememberLife(dust, 'dust');
        world.add(dust);
    } else if (current === 'volcano') {
        ring(rockGeo(), std(stoneTex, 0x1a1618, { roughness: 0.82 }), 20, ARENA_RADIUS + 1.7, 0, 2);
        ring(peakGeo(), std(stoneTex, 0x1c1618, { roughness: 0.92 }), 8, ARENA_RADIUS + 20, 4.4, 5);
        // Bright orange clips to cream under ACES + sRGB, so the lava stays untonemapped.
        lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5a14, transparent: true, opacity: 0.9, toneMapped: false });
        const lavaLight = new THREE.PointLight(0xff6a28, 2.4, 22);
        lavaLight.position.set(0, 1.4, 0);
        world.add(lavaLight);
        const smoke = new THREE.InstancedMesh(
            new THREE.SphereGeometry(0.28, 6, 5),
            new THREE.MeshBasicMaterial({ color: 0x3a2a24, transparent: true, opacity: 0.32, depthWrite: false }),
            10
        );
        for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2;
            dummy.position.set(Math.cos(a) * (ARENA_RADIUS + 0.4), 0.6, Math.sin(a) * (ARENA_RADIUS + 0.4));
            dummy.rotation.set(0, 0, 0);
            dummy.scale.setScalar(1);
            dummy.updateMatrix();
            smoke.setMatrixAt(i, dummy.matrix);
        }
        smoke.userData.fx = true;
        rememberLife(smoke, 'smoke');
        world.add(smoke);
        const lava = new THREE.Mesh(new THREE.RingGeometry(map.special.inner, ARENA_RADIUS + 1, 96, 3).rotateX(-Math.PI / 2), lavaMat);
        const pos = lava.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) pos.setY(i, getTerrainHeight(pos.getX(i), pos.getZ(i)) + 0.04);
        world.add(lava);
        const points = new Float32Array(360 * 3);
        for (let i = 0; i < 360; i++) points.set([(hash2(i, 1) - 0.5) * 30, hash2(i, 2) * 8, (hash2(i, 3) - 0.5) * 30], i * 3);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(points, 3));
        const ashMap = (() => {
            const c = document.createElement('canvas');
            c.width = c.height = 32;
            const g = c.getContext('2d');
            const grd = g.createRadialGradient(16, 16, 1, 16, 16, 15);
            grd.addColorStop(0, 'rgba(255, 214, 160, 1)');
            grd.addColorStop(1, 'rgba(255, 214, 160, 0)');
            g.fillStyle = grd;
            g.fillRect(0, 0, 32, 32);
            return new THREE.CanvasTexture(c);
        })();
        ash = new THREE.Points(
            geo,
            new THREE.PointsMaterial({ color: 0xc88860, size: 0.09, map: ashMap, transparent: true, opacity: 0.72, depthWrite: false })
        );
        world.add(ash);
    } else {
        const houses = (geo, mat, count, radius, y, jitter) =>
            instanced(geo, mat, count, (o, i) => {
                const a = (i / count) * Math.PI * 2,
                    r = radius + hash2(i, 11) * jitter;
                o.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
                o.rotation.set(0, -a - Math.PI / 2, 0);
                o.scale.setScalar(0.86 + hash2(i, 13) * 0.28);
            });
        houses(houseGeo(), std(stoneTex, 0x7a6c5c, { roughness: 0.92 }), 18, ARENA_RADIUS + 2.4, 2.05, 0.55);
        houses(roofGeo(), std(woodTex, 0x6a4030, { roughness: 0.86 }), 18, ARENA_RADIUS + 2.4, 2.05, 0.55);
        houses(openingGeo(), std(woodTex, 0x241810, { roughness: 0.8 }), 18, ARENA_RADIUS + 2.4, 2.05, 0.55);
        houses(houseGeo(), std(stoneTex, 0x5c5046, { roughness: 0.94 }), 12, ARENA_RADIUS + 5.1, 2.15, 0.8);
        ring(towerGeo(), std(stoneTex, 0x5a5048, { roughness: 0.93 }), 6, ARENA_RADIUS + 7.2, 0, 0.6);
        const cityBanners = instanced(tatterBanner(), bannerClothLite(), 10, (o, i) => {
            const a = (i / 10) * Math.PI * 2;
            o.position.set(Math.cos(a) * (ARENA_RADIUS + 1.15), 3.35, Math.sin(a) * (ARENA_RADIUS + 1.15));
            o.rotation.set(0, -a + Math.PI / 2, 0);
            o.scale.set(1.7, 1.85, 1);
        });
        rememberLife(cityBanners, 'banner');
        ring(new THREE.CylinderGeometry(0.045, 0.045, 2.8, 6), wood, 16, ARENA_RADIUS + 0.3, 1.4, 0);
        ring(
            new THREE.SphereGeometry(0.16, 8, 6),
            new THREE.MeshStandardMaterial({ color: 0xc8a060, emissive: 0x6a4010, roughness: 0.4 }),
            16,
            ARENA_RADIUS + 0.3,
            2.9,
            0
        );
    }
}

let blockMesh = null;
export function syncBlockMesh() {
    if (blockMesh) {
        scene.remove(blockMesh);
        blockMesh.geometry.dispose();
        blockMesh = null;
    }
    if (!voxelBlocks.length) return;
    const barrel = MAPS[current]?.special?.type === 'barrels';
    crateMat ||= std(woodTex, 0x5a3c24, { roughness: 0.86 });
    blockMesh = new THREE.InstancedMesh(
        barrel ? new THREE.CylinderGeometry(0.3, 0.3, 0.62, 12) : new THREE.BoxGeometry(0.58, 0.58, 0.58),
        barrel ? crateMat : crateMat,
        voxelBlocks.length
    );
    voxelBlocks.forEach((b, i) => {
        dummy.position.copy(b.position);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        blockMesh.setMatrixAt(i, dummy.matrix);
    });
    blockMesh.castShadow = true;
    scene.add(blockMesh);
}
export function spawnVoxelBlock(x, y, z, mat) {
    const barrel = MAPS[current].special?.type === 'barrels';
    crateMat ||= std(woodTex, 0x5a3c24, { roughness: 0.86 });
    const box = new THREE.Mesh(barrel ? new THREE.CylinderGeometry(0.3, 0.3, 0.62, 12) : new THREE.BoxGeometry(0.58, 0.58, 0.58), mat || crateMat);
    box.position.set(x, y, z);
    box.castShadow = true;
    box.receiveShadow = true;
    box.userData.id = ++blockId;
    box.visible = false;
    scene.add(box);
    voxelBlocks.push(box);
    syncBlockMesh();
}
function clearBlocks() {
    blockId = 0;
    voxelBlocks.splice(0).forEach(b => {
        scene.remove(b);
        b.geometry.dispose();
    });
    syncBlockMesh();
}
export function resetBlocks() {
    clearBlocks();
    const special = MAPS[current].special;
    if (current === 'arena')
        [
            [-8.5, 0, -5],
            [-7.9, 0, -5],
            [-8.2, 0.6, -5],
            [8.5, 0, 5],
            [7.9, 0, 5],
            [8.2, 0.6, 5]
        ].forEach(c => spawnVoxelBlock(c[0], c[1] + 0.3, c[2]));
    if (special?.type === 'barrels')
        for (const p of special.spots)
            for (const [dx, dz] of [
                [-0.32, 0],
                [0.32, 0]
            ])
                spawnVoxelBlock(p.x + dx, getTerrainHeight(p.x + dx, p.z + dz) + 0.31, p.z + dz);
}
export function loadMap(id) {
    const next = mapId(id);
    if (next === current) return;
    const bar = document.getElementById('map-load'),
        fill = document.getElementById('map-load-bar');
    if (bar) {
        bar.classList.remove('hidden');
        if (fill) fill.style.width = '35%';
    }
    if (world) {
        world.traverse(o => {
            o.geometry?.dispose();
            o.material?.dispose();
        });
        scene.remove(world);
    }
    current = next;
    emit('map', next);
    const map = MAPS[next];
    world = new THREE.Group();
    scene.add(world);
    torchLights.length = torchFlames.length = 0;
    ash = lavaMat = null;
    obstaclePillars.splice(0, obstaclePillars.length, ...map.obstacles.map(o => Object.assign(new THREE.Vector3(o.x, 0, o.z), { r: o.r })));
    scene.fog = G.quality === 0 ? null : new THREE.FogExp2(map.fog.color, map.fog.density);
    applyMapLight(map);
    buildArena();
    resetBlocks();
    if (fill) fill.style.width = '100%';
    if (bar) requestAnimationFrame(() => bar.classList.add('hidden'));
}

export function setup1() {
    ARENA_RADIUS = 13.5;
    torchLights = [];
    torchFlames = [];
    sandRipples = [];
    voxelBlocks = [];
    obstaclePillars = [];

    rayTraceUniforms = {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.62, 0.22, 0.38).normalize() }
    };
    rayPoolMat = new THREE.ShaderMaterial({
        transparent: true,
        uniforms: rayTraceUniforms,
        vertexShader: `
                varying vec3 vWorld;
                void main() {
                    vec4 wp = modelMatrix * vec4(position, 1.0);
                    vWorld = wp.xyz;
                    gl_Position = projectionMatrix * viewMatrix * wp;
                }
            `,
        fragmentShader: `
                uniform float uTime;
                uniform vec3 uSunDir;
                varying vec3 vWorld;
                void main() {
                    vec3 ro = cameraPosition;
                    vec3 rd = normalize(vWorld - ro);
                    float wave = sin(vWorld.x * 3.5 + uTime * 2.2) * cos(vWorld.z * 3.1 - uTime * 1.8) * 0.04;
                    vec3 n = normalize(vec3(wave, 1.0, wave));
                    vec3 refl = reflect(rd, n);
                    float spec = pow(max(dot(refl, uSunDir), 0.0), 42.0);
                    float fresnel = pow(1.0 - max(dot(-rd, n), 0.0), 3.0);
                    vec3 col = mix(vec3(0.12, 0.16, 0.18), vec3(0.72, 0.6, 0.42), fresnel * 0.5) + vec3(1.0, 0.88, 0.68) * spec;
                    gl_FragColor = vec4(col, 0.55 + fresnel * 0.35);
                }
            `
    });

    loadMap('arena');
}
