import { MAPS, mapId } from '../data/maps.js';
import { hemiLight, skyMat, sunLight } from './lighting.js';
import { scene } from './renderer.js';
import { fbm, hash2, sandTex, stoneTex, woodTex } from './textures.js';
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

// 27. Terrain3D Height Sampling Function
export function getTerrainHeight(x, z) {
    const r = Math.hypot(x, z);
    const bowl = Math.max(0, (r - 8.5) * 0.08);
    const map = MAPS[current || 'arena'];
    let n = (fbm(x * 0.22 + 10, z * 0.22 + 10) - 0.5) * map.bumps;
    if (map.special?.type === 'stream' && Math.abs(z) < map.special.half + 0.3) n -= 0.07 * Math.min(1, (map.special.half + 0.3 - Math.abs(z)) * 2);
    return bowl + n;
}

export function buildArena() {
    const map = MAPS[current];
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
        const v = 0.42 + fbm(posAttr.getX(i) * 0.55 + 40, posAttr.getZ(i) * 0.55 + 40) * 0.38;
        tint.set([Math.min(1.0, v * 1.0), Math.min(1.0, v * 0.92), Math.min(1.0, v * 0.82)], i * 3);
    }
    floorGeo.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    // 2. PBR Material + 14. Displacement + 15. Normal + 16. Roughness
    const floorMat = new THREE.MeshStandardMaterial({
        color: map.ground,
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.04,
        normalMap: sandTex.normalMap,
        roughnessMap: sandTex.roughnessMap,
        displacementMap: sandTex.dispMap,
        displacementScale: 0.03
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    world.add(floor);

    const stonePillarMat = new THREE.MeshStandardMaterial({
        color: 0x6b645c,
        roughness: 0.85,
        normalMap: stoneTex.normalMap,
        roughnessMap: stoneTex.roughnessMap
    });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x4f3622, roughness: 0.9, normalMap: woodTex.normalMap });
    for (const o of map.obstacles) buildObstacle(o, stonePillarMat, woodMat);
    if (current !== 'arena') return buildSurroundings(map, stonePillarMat, woodMat);
    // 1. Instancing: Wooden palisade stakes + spectator silhouettes + rocks
    const stakeCount = 64;
    const stakeMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.45, 3.25, 0.45), woodMat, stakeCount);
    stakeMesh.castShadow = true;
    stakeMesh.receiveShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < stakeCount; i++) {
        const angle = (i / stakeCount) * Math.PI * 2;
        const r = ARENA_RADIUS + 0.45;
        dummy.position.set(Math.cos(angle) * r, 1.55 + hash2(i, 1) * 0.25, Math.sin(angle) * r);
        dummy.rotation.set(0, -angle + Math.PI / 2, (hash2(i, 2) - 0.5) * 0.06);
        dummy.scale.set(1, 0.9 + hash2(i, 3) * 0.25, 1);
        dummy.updateMatrix();
        stakeMesh.setMatrixAt(i, dummy.matrix);
    }
    world.add(stakeMesh);
    stakeMesh.visible = true;

    // Instanced Rocks
    const rockCount = 40;
    const rockMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.32, 1), stonePillarMat, rockCount);
    for (let i = 0; i < rockCount; i++) {
        const angle = (i / rockCount) * Math.PI * 2 + 0.1;
        const r = ARENA_RADIUS - 0.7 - hash2(i, 5) * 1.1;
        const rx = Math.cos(angle) * r;
        const rz = Math.sin(angle) * r;
        dummy.position.set(rx, getTerrainHeight(rx, rz) + 0.12, rz);
        dummy.rotation.set(hash2(i, 6) * 3, hash2(i, 7) * 3, 0);
        const s = 0.6 + hash2(i, 8) * 1.1;
        dummy.scale.set(s, s * 0.65, s);
        dummy.updateMatrix();
        rockMesh.setMatrixAt(i, dummy.matrix);
    }
    rockMesh.visible = false;
    world.add(rockMesh);

    // Instanced distant spectator knights
    const specCount = 24;
    const specMesh = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.28, 0.34, 1.7, 6),
        new THREE.MeshStandardMaterial({ color: 0x3b3530, roughness: 0.8 }),
        specCount
    );
    for (let i = 0; i < specCount; i++) {
        const angle = (i / specCount) * Math.PI * 2;
        const r = ARENA_RADIUS + 2.2;
        dummy.position.set(Math.cos(angle) * r, 3.85, Math.sin(angle) * r);
        dummy.rotation.set(0, -angle, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        specMesh.setMatrixAt(i, dummy.matrix);
    }
    world.add(specMesh);
    specMesh.userData.crowd = true;

    // 19. Subsurface Scattering style banners (cloth sheen/translucency tint)
    const blueBannerMat = new THREE.MeshPhysicalMaterial({ color: 0x1d4ed8, roughness: 0.72, sheen: new THREE.Color(0x2f5c9c), side: THREE.DoubleSide });
    const redBannerMat = new THREE.MeshPhysicalMaterial({ color: 0xb91c1c, roughness: 0.72, sheen: new THREE.Color(0x9c4040), side: THREE.DoubleSide });

    // Torches, pillars, banners & 9. Volumetric Light shafts
    const segments = 32;
    const ringCount = segments / 4;
    const pillars = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3, 5.2, 1.3), stonePillarMat, ringCount);
    const bowls = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.28, 0.16, 0.35, 8),
        new THREE.MeshStandardMaterial({ color: 0x22201e, metalness: 0.85, roughness: 0.35 }),
        ringCount
    );
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 3.4, 8), woodMat, ringCount);
    const blueBanners = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.35, 2.7), blueBannerMat, ringCount / 2);
    const redBanners = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.35, 2.7), redBannerMat, ringCount / 2);
    pillars.castShadow = true;
    let blueN = 0,
        redN = 0,
        ring = 0;
    for (let i = 0; i < segments; i += 4) {
        const angle = (i / segments) * Math.PI * 2;
        const px = Math.cos(angle) * (ARENA_RADIUS + 0.55);
        const pz = Math.sin(angle) * (ARENA_RADIUS + 0.55);
        dummy.position.set(px, 2.6, pz);
        dummy.rotation.set(0, -angle, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pillars.setMatrixAt(ring, dummy.matrix);

        // 8. Emission Torch & Brazier
        const tx = Math.cos(angle) * (ARENA_RADIUS - 0.15);
        const tz = Math.sin(angle) * (ARENA_RADIUS - 0.15);
        dummy.position.set(tx, 3.45, tz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        bowls.setMatrixAt(ring, dummy.matrix);

        torchFlames.push({ x: tx, z: tz, baseY: 3.85, phase: Math.random() * Math.PI * 2, index: ring });

        const tLight = new THREE.PointLight(0xff8c33, 1.35, 13);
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
    const flames = new THREE.InstancedMesh(new THREE.ConeGeometry(0.22, 0.58, 7), new THREE.MeshBasicMaterial({ color: 0xffaa33 }), ringCount);
    torchFlames.mesh = flames;
    world.add(pillars, bowls, poles, blueBanners, redBanners, flames);

    // Distant castle wall (stone) + battlements
    const wallBack = new THREE.Mesh(
        new THREE.CylinderGeometry(28, 30, 14, 32, 1, true),
        new THREE.MeshStandardMaterial({
            color: 0x3a332a,
            side: THREE.BackSide,
            roughness: 0.96,
            normalMap: stoneTex.normalMap,
            roughnessMap: stoneTex.roughnessMap
        })
    );
    wallBack.position.y = 5;
    wallBack.receiveShadow = true;
    wallBack.visible = false;
    world.add(wallBack);
    const merlons = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 1.6, 1.6), stonePillarMat, 28);
    for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        dummy.position.set(Math.cos(a) * 29, 12.7, Math.sin(a) * 29);
        dummy.rotation.set(0, -a, 0);
        dummy.updateMatrix();
        merlons.setMatrixAt(i, dummy.matrix);
    }
    merlons.visible = false;
    world.add(merlons);
}

function buildObstacle(o, stone, wood) {
    const add = (geo, mat, x, y, z, ry = 0) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        m.castShadow = true;
        m.receiveShadow = true;
        world.add(m);
        return m;
    };
    if (o.kind === 'pillar') add(new THREE.CylinderGeometry(0.68, 0.78, 3.2, 12), stone, o.x, 1.5, o.z);
    else if (o.kind === 'trunk') {
        add(new THREE.CylinderGeometry(o.r * 0.8, o.r, 4.6, 9), wood, o.x, 2.3, o.z);
        add(new THREE.DodecahedronGeometry(1.5, 0), new THREE.MeshStandardMaterial({ color: 0x3d5a2a, roughness: 1, flatShading: true }), o.x, 5.2, o.z);
    } else if (o.kind === 'column') {
        add(
            new THREE.CylinderGeometry(o.r * 0.85, o.r, 2.1, 10),
            new THREE.MeshStandardMaterial({ color: 0xc7ab7c, roughness: 0.9, flatShading: true }),
            o.x,
            1.0,
            o.z
        );
        add(new THREE.BoxGeometry(o.r * 2.2, 0.25, o.r * 2.2), stone, o.x, 0.12, o.z);
    } else if (o.kind === 'basalt') {
        const rock = new THREE.MeshStandardMaterial({ color: 0x1d1a1d, roughness: 0.7, flatShading: true });
        for (let i = 0; i < 4; i++)
            add(
                new THREE.CylinderGeometry(o.r * 0.5, o.r * 0.55, 1.6 + i * 0.5, 6),
                rock,
                o.x + (i % 2 ? 0.32 : -0.32),
                0.8 + i * 0.2,
                o.z + (i > 1 ? 0.3 : -0.3)
            );
    } else {
        const turn = Math.atan2(o.x, o.z) + Math.PI / 2;
        add(new THREE.BoxGeometry(1.6, 0.55, 1.0), wood, o.x, 0.75, o.z, turn);
        add(new THREE.BoxGeometry(1.7, 0.12, 1.1), new THREE.MeshStandardMaterial({ color: 0x8a2f2a, roughness: 0.85 }), o.x, 1.75, o.z, turn);
        for (const s of [-1, 1]) {
            const wheel = add(new THREE.TorusGeometry(0.38, 0.07, 6, 14), wood, o.x + Math.cos(turn) * 0.62 * s, 0.4, o.z - Math.sin(turn) * 0.62 * s, turn);
            wheel.receiveShadow = false;
        }
    }
}
// the edge of the ring, the far scenery and the special element of the other maps
function buildSurroundings(map, stone, wood) {
    const dummy = new THREE.Object3D();
    const ring = (geo, mat, count, radius, y, jitter = 0.6) => {
        const mesh = new THREE.InstancedMesh(geo, mat, count);
        for (let i = 0; i < count; i++) {
            const a = (i / count) * Math.PI * 2,
                r = radius + hash2(i, 11) * jitter;
            dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
            dummy.rotation.set(0, -a + hash2(i, 12) * 0.5, 0);
            dummy.scale.setScalar(0.8 + hash2(i, 13) * 0.45);
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
        }
        world.add(mesh);
        return mesh;
    };
    const flat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true, ...extra });
    if (current === 'forest') {
        ring(new THREE.CylinderGeometry(0.3, 0.45, 5, 7), wood, 42, ARENA_RADIUS + 1.2, 2.4, 2.5);
        ring(new THREE.ConeGeometry(2.1, 5.5, 8), flat(0x2f4a24), 42, ARENA_RADIUS + 3.2, 5.5, 4);
        ring(new THREE.DodecahedronGeometry(0.5, 0), flat(0x46662c), 36, ARENA_RADIUS - 0.7, 0.3);
        const water = new THREE.Mesh(
            new THREE.PlaneGeometry(ARENA_RADIUS * 2, map.special.half * 2).rotateX(-Math.PI / 2),
            new THREE.MeshStandardMaterial({ color: 0x3a7a8c, roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.7 })
        );
        water.position.y = 0.035;
        world.add(water);
    } else if (current === 'desert') {
        ring(new THREE.SphereGeometry(5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1), flat(0xc49a5c), 18, ARENA_RADIUS + 7, -0.1, 3);
        ring(new THREE.BoxGeometry(2.6, 2.2, 0.7), flat(0xbb9c6c), 22, ARENA_RADIUS + 0.9, 0.9, 0.8);
        ring(new THREE.CylinderGeometry(0.4, 0.5, 4.2, 8), flat(0xc7ab7c), 9, ARENA_RADIUS + 2.4, 2, 1);
    } else if (current === 'volcano') {
        ring(new THREE.ConeGeometry(1.4, 3.6, 6), flat(0x1a1518), 30, ARENA_RADIUS + 1.6, 1.4, 2);
        ring(new THREE.ConeGeometry(9, 16, 7), flat(0x241c1e), 9, ARENA_RADIUS + 20, 5, 5);
        lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5a14, transparent: true, opacity: 0.85 });
        const lava = new THREE.Mesh(new THREE.RingGeometry(map.special.inner, ARENA_RADIUS + 1, 96, 3).rotateX(-Math.PI / 2), lavaMat);
        const pos = lava.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) pos.setY(i, getTerrainHeight(pos.getX(i), pos.getZ(i)) + 0.04);
        world.add(lava);
        const points = new Float32Array(360 * 3);
        for (let i = 0; i < 360; i++) points.set([(hash2(i, 1) - 0.5) * 30, hash2(i, 2) * 8, (hash2(i, 3) - 0.5) * 30], i * 3);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(points, 3));
        ash = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffb070, size: 0.07, transparent: true, opacity: 0.8 }));
        world.add(ash);
    } else {
        ring(new THREE.BoxGeometry(3.4, 4.6, 2.4), flat(0x8a7260), 26, ARENA_RADIUS + 2.2, 2.2, 0.8);
        ring(new THREE.ConeGeometry(2.6, 1.8, 4), flat(0x7a3328), 26, ARENA_RADIUS + 2.2, 5.3, 0.8);
        ring(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 5), wood, 16, ARENA_RADIUS + 0.3, 1.4, 0);
        ring(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc766 }), 16, ARENA_RADIUS + 0.3, 2.9, 0);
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
    blockMesh = new THREE.InstancedMesh(
        barrel ? new THREE.CylinderGeometry(0.3, 0.3, 0.62, 10) : new THREE.BoxGeometry(0.58, 0.58, 0.58),
        barrel ? crateMat || new THREE.MeshStandardMaterial({ color: 0x8b5a2b }) : crateMat,
        voxelBlocks.length
    );
    const dummy = new THREE.Object3D();
    voxelBlocks.forEach((b, i) => {
        dummy.position.copy(b.position);
        dummy.updateMatrix();
        blockMesh.setMatrixAt(i, dummy.matrix);
    });
    blockMesh.castShadow = true;
    scene.add(blockMesh);
}
export function spawnVoxelBlock(x, y, z, mat) {
    const barrel = MAPS[current].special?.type === 'barrels';
    crateMat ||= new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.88, normalMap: woodTex.normalMap });
    const box = new THREE.Mesh(barrel ? new THREE.CylinderGeometry(0.3, 0.3, 0.62, 10) : new THREE.BoxGeometry(0.58, 0.58, 0.58), mat || crateMat);
    box.position.set(x, y, z);
    box.castShadow = true;
    box.receiveShadow = true;
    box.userData.id = ++blockId;
    // collision still uses the mesh, but drawing is batched below
    box.visible = false;
    scene.add(box);
    voxelBlocks.push(box);
    syncBlockMesh();
}
function clearBlocks() {
    blockId = 0; // the same ids on every device
    voxelBlocks.splice(0).forEach(b => {
        scene.remove(b);
        b.geometry.dispose();
    });
    syncBlockMesh();
}
// Barrels come back every round; the arena's crates come back with them.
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
// Builds a map and frees the previous one.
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
    scene.fog = new THREE.FogExp2(map.fog.color, map.fog.density);
    skyMat.uniforms.uZenith.value.setRGB(...map.sky.zenith);
    skyMat.uniforms.uHorizon.value.setRGB(...map.sky.horizon);
    sunLight.color.setHex(map.sun.color);
    sunLight.intensity = map.sun.power;
    hemiLight.color.setHex(map.hemi.sky);
    hemiLight.groundColor.setHex(map.hemi.ground);
    hemiLight.intensity = map.hemi.power;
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

    // 3. Ray Tracing (Shader-based raymarched reflective pool)
    rayTraceUniforms = {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.55, 0.36, 0.42).normalize() }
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
                    vec3 col = mix(vec3(0.14, 0.19, 0.24), vec3(0.95, 0.78, 0.52), fresnel * 0.55) + vec3(1.0, 0.9, 0.7) * spec;
                    gl_FragColor = vec4(col, 0.55 + fresnel * 0.35);
                }
            `
    });

    loadMap('arena');
}
