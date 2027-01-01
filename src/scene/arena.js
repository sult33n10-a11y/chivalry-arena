import { MAPS, mapId } from '../data/maps.js';
import { G } from '../core/shared.js';
import { applyMapLight } from './lighting.js';
import { scene } from './renderer.js';
import { clothTex, fbm, floorTex, hash2, leatherTex, stoneTex, woodTex } from './textures.js';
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
        const v = 0.72 + fbm(posAttr.getX(i) * 0.55 + 40, posAttr.getZ(i) * 0.55 + 40) * 0.28;
        tint.set([v, v * 0.96, v * 0.9], i * 3);
    }
    floorGeo.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    const floorMat = std(floorSet, map.ground, {
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.03,
        displacementMap: floorSet.dispMap,
        displacementScale: 0.025
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    world.add(floor);

    const stonePillarMat = std(stoneTex, 0x6a6258, { roughness: 0.88, metalness: 0.04 });
    const woodMat = std(woodTex, 0x4a3424, { roughness: 0.86, metalness: 0.02 });
    buildObstacles(map.obstacles, stonePillarMat, woodMat);
    if (current !== 'arena') return buildSurroundings(map, stonePillarMat, woodMat);

    // Ruined colosseum ring: weathered stone instead of a toy palisade
    instanced(new THREE.BoxGeometry(1.55, 3.05, 0.72), stonePillarMat, 48, (o, i) => {
        const angle = (i / 48) * Math.PI * 2;
        const r = ARENA_RADIUS + 0.55;
        o.position.set(Math.cos(angle) * r, 1.42 + hash2(i, 1) * 0.18, Math.sin(angle) * r);
        o.rotation.set((hash2(i, 4) - 0.5) * 0.04, -angle + Math.PI / 2, (hash2(i, 2) - 0.5) * 0.05);
        o.scale.set(1, 0.82 + hash2(i, 3) * 0.28, 1);
    });

    // Distant spectator row: one instanced layer keeps the draw budget
    const specMesh = instanced(
        new THREE.CylinderGeometry(0.22, 0.28, 1.35, 7),
        new THREE.MeshStandardMaterial({ color: 0x1c1814, roughness: 0.92 }),
        28,
        (o, i) => {
            const angle = (i / 28) * Math.PI * 2;
            const r = ARENA_RADIUS + 2.35;
            o.position.set(Math.cos(angle) * r, 3.65, Math.sin(angle) * r);
            o.rotation.set(0, -angle, 0);
            o.scale.set(1, 1, 1);
        }
    );
    specMesh.userData.crowd = true;

    const bannerCloth = (color, sheen) =>
        new THREE.MeshPhysicalMaterial({
            color,
            map: clothTex.map,
            roughness: 0.82,
            sheen: new THREE.Color(sheen),
            side: THREE.DoubleSide
        });
    const blueBannerMat = bannerCloth(0x2a3d5c, 0x1a2838);
    const redBannerMat = bannerCloth(0x6a3030, 0x3a1818);

    const segments = 32;
    const ringCount = segments / 4;
    const pillars = new THREE.InstancedMesh(new THREE.BoxGeometry(1.35, 5.4, 1.35), stonePillarMat, ringCount);
    const bowls = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.3, 0.18, 0.32, 10),
        new THREE.MeshStandardMaterial({ color: 0x2a2622, metalness: 0.78, roughness: 0.42, map: stoneTex.map }),
        ringCount
    );
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.045, 3.4, 8), woodMat, ringCount);
    const blueBanners = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.25, 2.55), blueBannerMat, ringCount / 2);
    const redBanners = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.25, 2.55), redBannerMat, ringCount / 2);
    pillars.castShadow = true;
    let blueN = 0,
        redN = 0,
        ring = 0;
    for (let i = 0; i < segments; i += 4) {
        const angle = (i / segments) * Math.PI * 2;
        const px = Math.cos(angle) * (ARENA_RADIUS + 0.55);
        const pz = Math.sin(angle) * (ARENA_RADIUS + 0.55);
        dummy.position.set(px, 2.7, pz);
        dummy.rotation.set(0, -angle, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pillars.setMatrixAt(ring, dummy.matrix);

        const tx = Math.cos(angle) * (ARENA_RADIUS - 0.15);
        const tz = Math.sin(angle) * (ARENA_RADIUS - 0.15);
        dummy.position.set(tx, 3.45, tz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        bowls.setMatrixAt(ring, dummy.matrix);

        torchFlames.push({ x: tx, z: tz, baseY: 3.85, phase: Math.random() * Math.PI * 2, index: ring });

        const tLight = new THREE.PointLight(0xff8a3a, 1.55, 14);
        tLight.position.set(tx, 4.1, tz);
        world.add(tLight);
        torchLights.push({ light: tLight, phase: Math.random() * Math.PI * 2 });

        dummy.position.set(Math.cos(angle) * (ARENA_RADIUS - 0.05), 1.9, Math.sin(angle) * (ARENA_RADIUS - 0.05));
        dummy.updateMatrix();
        poles.setMatrixAt(ring, dummy.matrix);
        dummy.position.set(Math.cos(angle) * (ARENA_RADIUS - 0.32), 1.95, Math.sin(angle) * (ARENA_RADIUS - 0.32));
        dummy.rotation.set(0, -angle + Math.PI / 2, 0);
        dummy.updateMatrix();
        if (i < 16) blueBanners.setMatrixAt(blueN++, dummy.matrix);
        else redBanners.setMatrixAt(redN++, dummy.matrix);
        ring++;
    }
    const flames = new THREE.InstancedMesh(new THREE.ConeGeometry(0.18, 0.52, 8), new THREE.MeshBasicMaterial({ color: 0xff9a42 }), ringCount);
    torchFlames.mesh = flames;
    world.add(pillars, bowls, poles, blueBanners, redBanners, flames);

    const wallBack = new THREE.Mesh(new THREE.CylinderGeometry(28, 30, 14, 36, 1, true), std(stoneTex, 0x3e3830, { side: THREE.BackSide, roughness: 0.94 }));
    wallBack.position.y = 5;
    wallBack.receiveShadow = true;
    world.add(wallBack);
}

function buildObstacles(list, stone, wood) {
    const byKind = {};
    for (const o of list) (byKind[o.kind] ||= []).push(o);
    if (byKind.pillar) {
        instanced(new THREE.CylinderGeometry(0.68, 0.78, 3.2, 14), stone, byKind.pillar.length, (d, i) => {
            const o = byKind.pillar[i];
            d.position.set(o.x, 1.5, o.z);
            d.rotation.set(0, 0, 0);
            d.scale.set(1, 1, 1);
        });
    }
    if (byKind.trunk) {
        instanced(new THREE.CylinderGeometry(0.48, 0.6, 4.6, 10), wood, byKind.trunk.length, (d, i) => {
            const o = byKind.trunk[i];
            d.position.set(o.x, 2.3, o.z);
            d.rotation.set(0, hash2(i, 2), 0);
            d.scale.set(1, 1, 1);
        });
        instanced(new THREE.IcosahedronGeometry(1.55, 1), std(floorTex('grass'), 0x2c3c24, { roughness: 0.96 }), byKind.trunk.length, (d, i) => {
            const o = byKind.trunk[i];
            d.position.set(o.x, 5.15, o.z);
            d.rotation.set(hash2(i, 3), hash2(i, 4), 0);
            d.scale.set(1.15, 0.85, 1.15);
        });
    }
    if (byKind.column) {
        const sandStone = std(stoneTex, 0xb89a6c, { roughness: 0.9 });
        instanced(new THREE.CylinderGeometry(0.55, 0.65, 2.1, 12), sandStone, byKind.column.length, (d, i) => {
            const o = byKind.column[i];
            d.position.set(o.x, 1.0, o.z);
            d.rotation.set(0, 0, 0);
            d.scale.set(1, 1, 1);
        });
        instanced(new THREE.BoxGeometry(1.45, 0.22, 1.45), stone, byKind.column.length, (d, i) => {
            const o = byKind.column[i];
            d.position.set(o.x, 0.12, o.z);
            d.rotation.set(0, 0, 0);
            d.scale.set(1, 1, 1);
        });
    }
    if (byKind.basalt) {
        const rock = std(stoneTex, 0x1c1a1c, { roughness: 0.78 });
        instanced(new THREE.CylinderGeometry(0.4, 0.46, 2.1, 7), rock, byKind.basalt.length * 3, (d, i) => {
            const o = byKind.basalt[Math.floor(i / 3)];
            const k = i % 3;
            d.position.set(o.x + (k === 1 ? 0.32 : k === 2 ? -0.28 : 0), 0.95 + k * 0.18, o.z + (k === 2 ? 0.28 : k === 1 ? -0.22 : 0));
            d.rotation.set(0.04 * k, k, 0.03);
            d.scale.set(1, 0.85 + k * 0.2, 1);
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
        ring(new THREE.CylinderGeometry(0.28, 0.46, 6.2, 8), wood, 36, ARENA_RADIUS + 1.4, 3.0, 2.5);
        ring(new THREE.IcosahedronGeometry(2.15, 1), std(floorTex('grass'), 0x2a3a22, { roughness: 0.97 }), 36, ARENA_RADIUS + 3.2, 6.1, 4);
        ring(new THREE.IcosahedronGeometry(0.48, 0), std(floorTex('grass'), 0x314428, { roughness: 1 }), 28, ARENA_RADIUS - 0.7, 0.28);
        const water = new THREE.Mesh(
            new THREE.PlaneGeometry(ARENA_RADIUS * 2, map.special.half * 2).rotateX(-Math.PI / 2),
            new THREE.MeshStandardMaterial({ color: 0x2a4a52, roughness: 0.18, metalness: 0.35, transparent: true, opacity: 0.72 })
        );
        water.position.y = 0.035;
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
        ring(new THREE.BoxGeometry(2.4, 1.8, 0.85), std(stoneTex, 0xa89068, { roughness: 0.92 }), 18, ARENA_RADIUS + 0.9, 0.85, 0.8);
        ring(new THREE.CylinderGeometry(0.38, 0.5, 3.6, 10), std(stoneTex, 0xb89a6c, { roughness: 0.9 }), 8, ARENA_RADIUS + 2.4, 1.7, 1);
    } else if (current === 'volcano') {
        ring(new THREE.ConeGeometry(1.35, 3.4, 7), std(stoneTex, 0x1a1618, { roughness: 0.82 }), 26, ARENA_RADIUS + 1.6, 1.4, 2);
        ring(new THREE.ConeGeometry(9, 15, 8), std(stoneTex, 0x221c1e, { roughness: 0.9 }), 8, ARENA_RADIUS + 20, 5, 5);
        lavaMat = new THREE.MeshStandardMaterial({ color: 0xc43a12, emissive: 0x6a1808, roughness: 0.45, metalness: 0.08, transparent: true, opacity: 0.88 });
        const lava = new THREE.Mesh(new THREE.RingGeometry(map.special.inner, ARENA_RADIUS + 1, 96, 3).rotateX(-Math.PI / 2), lavaMat);
        const pos = lava.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) pos.setY(i, getTerrainHeight(pos.getX(i), pos.getZ(i)) + 0.04);
        world.add(lava);
        const points = new Float32Array(360 * 3);
        for (let i = 0; i < 360; i++) points.set([(hash2(i, 1) - 0.5) * 30, hash2(i, 2) * 8, (hash2(i, 3) - 0.5) * 30], i * 3);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(points, 3));
        ash = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xc88860, size: 0.06, transparent: true, opacity: 0.7 }));
        world.add(ash);
    } else {
        ring(new THREE.BoxGeometry(3.3, 4.8, 2.5), std(stoneTex, 0x6a5e52, { roughness: 0.9 }), 24, ARENA_RADIUS + 2.2, 2.3, 0.8);
        ring(new THREE.BoxGeometry(3.5, 0.55, 2.7), std(stoneTex, 0x3e3834, { roughness: 0.88 }), 24, ARENA_RADIUS + 2.2, 4.95, 0.8);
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
