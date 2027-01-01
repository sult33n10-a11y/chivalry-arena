import { MAPS, mapId } from '../data/maps.js';
import { G } from '../core/shared.js';
import { applyMapLight } from './lighting.js';
import { scene } from './renderer.js';
import { fbm, floorTex, stoneTex } from './textures.js';
import { clearLife, rememberLife } from './life.js';
import { emit } from '../combat/hooks.js';
import { glow, shadowGen } from './lighting.js';

const B = () => globalThis.BABYLON;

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

export function getTerrainHeight(x, z) {
    const r = Math.hypot(x, z);
    const bowl = Math.max(0, (r - 8.5) * 0.08);
    const map = MAPS[current || 'arena'];
    let n = (fbm(x * 0.22 + 10, z * 0.22 + 10) - 0.5) * map.bumps;
    if (map.special?.type === 'stream' && Math.abs(z) < map.special.half + 0.3) n -= 0.07 * Math.min(1, (map.special.half + 0.3 - Math.abs(z)) * 2);
    return bowl + n;
}

function pbr(name, tex, color, roughness = 0.9, metallic = 0.02) {
    const m = new (B().PBRMaterial)(name, scene);
    const hex = color ?? 0xffffff;
    const tint = tex?.map ? 0xffffff : hex;
    m.albedoColor = new (B().Color3)(((tint >> 16) & 255) / 255, ((tint >> 8) & 255) / 255, (tint & 255) / 255);
    if (tex?.map) m.albedoTexture = tex.map;
    if (tex?.normalMap) m.bumpTexture = tex.normalMap;
    m.metallic = metallic;
    m.roughness = roughness;
    return m;
}

function addMesh(mesh, shadow = true) {
    mesh.parent = world;
    mesh.receiveShadows = true;
    if (shadow && shadowGen) shadowGen.addShadowCaster(mesh);
    return mesh;
}

function ground(map) {
    const size = (ARENA_RADIUS + 4) * 2;
    const floor = B().MeshBuilder.CreateGround('floor', { width: size, height: size, subdivisions: 48 }, scene);
    const pos = floor.getVerticesData(B().VertexBuffer.PositionKind);
    for (let i = 0; i < pos.length; i += 3) pos[i + 1] = getTerrainHeight(pos[i], pos[i + 2]);
    floor.updateVerticesData(B().VertexBuffer.PositionKind, pos);
    floor.createNormals(true);
    floor.material = pbr('floor', floorTex(map.floor), map.ground, 0.94, 0.02);
    floor.receiveShadows = true;
    floor.parent = world;
}

function ring(count, radius, make) {
    for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        make(Math.cos(a) * radius, Math.sin(a) * radius, a, i);
    }
}

function brazier(x, z) {
    const y = getTerrainHeight(x, z);
    const stand = B().MeshBuilder.CreateCylinder('brazier', { height: 1.05, diameterTop: 0.18, diameterBottom: 0.28 }, scene);
    stand.position.set(x, y + 0.52, z);
    stand.material = pbr('iron', stoneTex, 0x3a342e, 0.55, 0.55);
    addMesh(stand);
    const bowl = B().MeshBuilder.CreateCylinder('bowl', { height: 0.22, diameterTop: 0.72, diameterBottom: 0.38 }, scene);
    bowl.position.set(x, y + 1.12, z);
    bowl.material = stand.material;
    addMesh(bowl);
    const flame = B().MeshBuilder.CreateSphere('flame', { diameter: 0.38, segments: 6 }, scene);
    flame.position.set(x, y + 1.42, z);
    const fm = new (B().StandardMaterial)('flame', scene);
    fm.disableLighting = true;
    fm.emissiveColor = new (B().Color3)(1, 0.55, 0.16);
    flame.material = fm;
    flame.parent = world;
    glow?.addIncludedOnlyMesh(flame);
    const light = new (B().PointLight)('torch', new (B().Vector3)(x, y + 1.5, z), scene);
    light.diffuse = new (B().Color3)(1, 0.55, 0.22);
    light.intensity = 1.4;
    light.range = 10;
    light.shadowEnabled = false;
    torchLights.push({ light, phase: Math.random() * 6 });
    torchFlames.push({ mesh: flame, phase: Math.random() * 6, baseY: y + 1.42 });
}

function banner(x, z, color) {
    const y = getTerrainHeight(x, z);
    const pole = B().MeshBuilder.CreateCylinder('pole', { height: 4.2, diameter: 0.08 }, scene);
    pole.position.set(x, y + 2.1, z);
    pole.material = pbr('wood', stoneTex, 0x4a3424, 0.8, 0.02);
    addMesh(pole, false);
    const cloth = B().MeshBuilder.CreatePlane('banner', { width: 0.9, height: 1.6 }, scene);
    cloth.position.set(x, y + 2.6, z);
    const m = new (B().PBRMaterial)('banner', scene);
    m.albedoColor = new (B().Color3)(((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255);
    m.metallic = 0;
    m.roughness = 0.86;
    m.backFaceCulling = false;
    cloth.material = m;
    cloth.parent = world;
    rememberLife(cloth, 'banner');
}

function column(x, z, h = 4.2) {
    const y = getTerrainHeight(x, z);
    const mesh = B().MeshBuilder.CreateCylinder('column', { height: h, diameter: 0.7, tessellation: 10 }, scene);
    mesh.position.set(x, y + h / 2, z);
    mesh.material = pbr('stone', stoneTex, 0x8a7a62, 0.88, 0.04);
    addMesh(mesh);
}

function buildArenaMap() {
    ring(16, ARENA_RADIUS + 1.2, (x, z, a, i) => {
        column(x, z, 3.6 + (i % 3) * 0.3);
        if (i % 2 === 0) banner(x * 0.92, z * 0.92, i < 8 ? 0x8a3030 : 0x2a4a8a);
        const wall = B().MeshBuilder.CreateBox('arcade', { width: 2.4, height: 1.1, depth: 0.45 }, scene);
        wall.position.set(x * 1.08, getTerrainHeight(x, z) + 3.4, z * 1.08);
        wall.rotation.y = -a;
        wall.material = pbr('arcade', stoneTex, 0x7a6a58, 0.9, 0.03);
        addMesh(wall);
    });
    ring(8, ARENA_RADIUS - 1.4, (x, z) => brazier(x, z));
    for (const side of [-1, 1]) {
        const wall = B().MeshBuilder.CreateBox('wall', { width: 8, height: 2.4, depth: 0.6 }, scene);
        wall.position.set(side * 10.5, 1.2, side * 8);
        wall.material = pbr('ruin', stoneTex, 0x6a6258, 0.9, 0.03);
        addMesh(wall);
    }
}

function buildForest() {
    ring(18, ARENA_RADIUS + 2.2, (x, z, a, i) => {
        const y = getTerrainHeight(x, z);
        const trunk = B().MeshBuilder.CreateCylinder('trunk', { height: 5.5, diameterTop: 0.35, diameterBottom: 0.6 }, scene);
        trunk.position.set(x, y + 2.7, z);
        trunk.material = pbr('bark', stoneTex, 0x3a2a1c, 0.9, 0.02);
        addMesh(trunk);
        const crown = B().MeshBuilder.CreateSphere('crown', { diameter: 3.2, segments: 6 }, scene);
        crown.position.set(x, y + 5.4, z);
        crown.scaling.y = 0.55;
        crown.material = pbr('leaf', null, i % 2 ? 0x2f4426 : 0x3a5230, 0.95, 0);
        addMesh(crown);
        rememberLife(crown, 'tree');
    });
    const stream = B().MeshBuilder.CreateGround('stream', { width: ARENA_RADIUS * 2, height: 1.8 }, scene);
    stream.position.y = -0.04;
    const water = new (B().PBRMaterial)('water', scene);
    water.albedoColor = new (B().Color3)(0.12, 0.28, 0.32);
    water.metallic = 0.2;
    water.roughness = 0.15;
    water.alpha = 0.72;
    stream.material = water;
    stream.parent = world;
    for (const log of [
        [2.4, 1.6],
        [-2.4, -1.6]
    ]) {
        const mesh = B().MeshBuilder.CreateCylinder('log', { height: 1.6, diameter: 0.45 }, scene);
        mesh.rotation.z = Math.PI / 2;
        mesh.position.set(log[0], getTerrainHeight(log[0], log[1]) + 0.22, log[1]);
        mesh.material = pbr('log', stoneTex, 0x4a3424, 0.88, 0.02);
        addMesh(mesh);
    }
}

function buildDesert() {
    ring(6, ARENA_RADIUS + 6, (x, z) => {
        const fort = B().MeshBuilder.CreateBox('fort', { width: 2.2, height: 4.5, depth: 2.2 }, scene);
        fort.position.set(x, 2.2, z);
        fort.material = pbr('fort', stoneTex, 0x8a7352, 0.9, 0.03);
        addMesh(fort);
    });
    ring(8, ARENA_RADIUS + 1.5, (x, z) => column(x, z, 3.2));
}

function buildVolcano() {
    ring(10, ARENA_RADIUS + 1.4, (x, z, a, i) => {
        const rock = B().MeshBuilder.CreatePolyhedron('rock', { type: 1, size: 1.4 + (i % 3) * 0.4 }, scene);
        rock.position.set(x, getTerrainHeight(x, z) + 1.1, z);
        rock.material = pbr('basalt', stoneTex, 0x1a1618, 0.86, 0.04);
        addMesh(rock);
    });
    const lava = B().MeshBuilder.CreateTorus('lava', { diameter: 24, thickness: 2.2, tessellation: 32 }, scene);
    lava.position.y = 0.05;
    lavaMat = new (B().StandardMaterial)('lava', scene);
    lavaMat.disableLighting = true;
    lavaMat.emissiveColor = new (B().Color3)(0.85, 0.28, 0.05);
    lavaMat.alpha = 0.85;
    lava.material = lavaMat;
    lava.parent = world;
    glow?.addIncludedOnlyMesh(lava);
    const positions = [];
    for (let i = 0; i < 80; i++) positions.push((Math.random() - 0.5) * 24, Math.random() * 8, (Math.random() - 0.5) * 24);
    ash = {
        positions,
        geometry: {
            attributes: {
                position: {
                    count: 80,
                    getY: i => positions[i * 3 + 1],
                    setY: (i, y) => {
                        positions[i * 3 + 1] = y;
                    },
                    needsUpdate: false
                }
            }
        },
        mesh: null
    };
    const pcs = new (B().PointsCloudSystem)('ash', 4, scene);
    pcs.addPoints(80, (particle, i) => {
        particle.position.set(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
        particle.color = new (B().Color4)(0.7, 0.55, 0.4, 0.7);
    });
    ash.mesh = pcs.buildMeshAsync ? null : null;
    pcs.buildMeshAsync().then(mesh => {
        ash.mesh = mesh;
        mesh.parent = world;
    });
    ash.system = pcs;
}

function buildCity() {
    ring(12, ARENA_RADIUS + 2.4, (x, z, a, i) => {
        const h = 3.2 + (i % 4);
        const house = B().MeshBuilder.CreateBox('house', { width: 2.4, height: h, depth: 2.2 }, scene);
        house.position.set(x, h / 2, z);
        house.rotation.y = -a;
        house.material = pbr('house', stoneTex, 0x6a5a4a, 0.9, 0.03);
        addMesh(house);
        if (i % 3 === 0) banner(x * 0.86, z * 0.86, 0x6a3030);
    });
    ring(4, ARENA_RADIUS + 0.6, (x, z) => {
        const tower = B().MeshBuilder.CreateCylinder('tower', { height: 7, diameter: 1.8 }, scene);
        tower.position.set(x, 3.5, z);
        tower.material = pbr('tower', stoneTex, 0x5a5248, 0.88, 0.03);
        addMesh(tower);
    });
}

export function buildArena() {
    const map = MAPS[current];
    ground(map);
    for (const o of map.obstacles) {
        if (o.kind === 'pillar' || o.kind === 'column') column(o.x, o.z, 3.4);
        else if (o.kind === 'trunk') {
            const trunk = B().MeshBuilder.CreateCylinder('obs', { height: 5, diameter: 0.8 }, scene);
            trunk.position.set(o.x, 2.5, o.z);
            trunk.material = pbr('obs', stoneTex, 0x3a2a1c, 0.9, 0.02);
            addMesh(trunk);
        } else {
            const rock = B().MeshBuilder.CreateBox('obs', { width: 1.4, height: 1.1, depth: 1.2 }, scene);
            rock.position.set(o.x, 0.55, o.z);
            rock.material = pbr('obs', stoneTex, 0x4a4038, 0.9, 0.03);
            addMesh(rock);
        }
    }
    if (current === 'arena') buildArenaMap();
    else if (current === 'forest') buildForest();
    else if (current === 'desert') buildDesert();
    else if (current === 'volcano') buildVolcano();
    else buildCity();
}

export function syncBlockMesh() {
    for (const b of voxelBlocks) {
        if (!b.mesh) continue;
        b.mesh.position.set(b.position.x, b.position.y, b.position.z);
        b.mesh.rotation.y = b.rotation.y;
        b.mesh.setEnabled(true);
    }
}

export function spawnVoxelBlock(x, y, z) {
    const barrel = MAPS[current]?.special?.type === 'barrels';
    const mesh = barrel
        ? B().MeshBuilder.CreateCylinder('barrel', { height: 0.62, diameter: 0.6 }, scene)
        : B().MeshBuilder.CreateBox('crate', { size: 0.58 }, scene);
    mesh.material = pbr('crate', stoneTex, 0x5a3c24, 0.86, 0.02);
    mesh.parent = world;
    const block = {
        position: { x, y, z },
        rotation: { y: 0 },
        userData: { id: ++blockId },
        mesh,
        dispose() {
            mesh.dispose();
        }
    };
    mesh.position.set(x, y, z);
    voxelBlocks.push(block);
    syncBlockMesh();
    return block;
}

function clearBlocks() {
    blockId = 0;
    voxelBlocks.splice(0).forEach(b => b.dispose());
}

export function resetBlocks() {
    clearBlocks();
    const special = MAPS[current].special;
    if (current === 'arena')
        [
            [-8.5, 0.3, -5],
            [-7.9, 0.3, -5],
            [-8.2, 0.9, -5],
            [8.5, 0.3, 5],
            [7.9, 0.3, 5],
            [8.2, 0.9, 5]
        ].forEach(c => spawnVoxelBlock(c[0], c[1], c[2]));
    if (special?.type === 'barrels')
        for (const p of special.spots) for (const dx of [-0.32, 0.32]) spawnVoxelBlock(p.x + dx, getTerrainHeight(p.x + dx, p.z) + 0.31, p.z);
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
        world.dispose();
        clearLife();
    }
    current = next;
    emit('map', next);
    const map = MAPS[next];
    world = new (B().TransformNode)('world', scene);
    torchLights.length = 0;
    torchFlames.length = 0;
    ash = lavaMat = null;
    obstaclePillars.splice(0, obstaclePillars.length, ...map.obstacles.map(o => ({ x: o.x, y: 0, z: o.z, r: o.r })));
    scene.fog = G.quality === 0 ? null : { color: map.fog.color, density: map.fog.density };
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
    rayTraceUniforms = { uTime: { value: 0 } };
    rayPoolMat = null;
    barrelMat = crateMat = null;
    loadMap('arena');
}
