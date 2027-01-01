import { renderer } from './renderer.js';

export let sandTex, stoneTex, woodTex, metalTex, dirtTex, grassTex, cobbleTex, ashTex, clothTex, leatherTex;

// 13. Procedural Noise (Perlin/Value-style 2D noise helper)
export function hash2(x, y) {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return s - Math.floor(s);
}
export function noise2D(x, y) {
    const ix = Math.floor(x),
        iy = Math.floor(y);
    const fx = x - ix,
        fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
export function fbm(x, y) {
    return noise2D(x, y) * 0.5 + noise2D(x * 2.1, y * 2.1) * 0.3 + noise2D(x * 4.3, y * 4.3) * 0.2;
}

const cobbleCell = (u, v) => {
    const gx = u * 6.2,
        gy = v * 6.2;
    const ix = Math.floor(gx),
        iy = Math.floor(gy);
    let best = 9,
        second = 9,
        id = 0;
    for (let oy = -1; oy <= 1; oy++)
        for (let ox = -1; ox <= 1; ox++) {
            const cx = ix + ox,
                cy = iy + oy;
            const px = cx + hash2(cx, cy),
                py = cy + hash2(cx + 17, cy + 9);
            const d = Math.hypot(gx - px, gy - py);
            if (d < best) {
                second = best;
                best = d;
                id = hash2(cx, cy + 3);
            } else if (d < second) second = d;
        }
    return { edge: second - best, id };
};

const heightAt = (type, u, v) => {
    if (type === 'sand') return fbm(u * 16, v * 16) * 0.45 + fbm(u * 38, v * 36) * 0.35 + hash2(u * 90, v * 90) * 0.2;
    if (type === 'dirt') return fbm(u * 7, v * 7) * 0.7 + fbm(u * 22, v * 22) * 0.3;
    if (type === 'grass') return fbm(u * 11, v * 11) * 0.5 + fbm(u * 26, v * 24) * 0.32 + hash2(u * 70, v * 70) * 0.18;
    if (type === 'cobble') {
        const cell = cobbleCell(u, v);
        return 0.3 + cell.id * 0.26 + fbm(u * 16, v * 16) * 0.1 + (cell.edge < 0.07 ? -0.34 : 0.1);
    }
    if (type === 'ash') return fbm(u * 13, v * 13) * 0.55 + fbm(u * 31, v * 29) * 0.25 + (fbm(u * 8, v * 8) > 0.72 ? -0.18 : 0.06);
    if (type === 'stone') {
        const bx = (u * 4) % 1,
            by = (v * 7) % 1;
        const mortar = bx < 0.07 || by < 0.09 ? -0.38 : 0.12;
        const crack = fbm(u * 18, v * 18) > 0.72 ? -0.16 : 0;
        return fbm(u * 12, v * 12) * 0.4 + mortar + crack + ((Math.floor(u * 4) + Math.floor(v * 7)) % 2) * 0.08;
    }
    if (type === 'wood') return fbm(u * 20, v * 3);
    if (type === 'cloth') return fbm(u * 18, v * 18) * 0.35 + Math.abs(Math.sin(u * 40)) * 0.12;
    if (type === 'leather') return fbm(u * 12, v * 12) * 0.55 + fbm(u * 30, v * 8) * 0.2;
    return fbm(u * 14, v * 14) * 0.4 + 0.5;
};

const albedoAt = (type, h, u, v) => {
    const n = (h - 0.5) * 0.22;
    if (type === 'sand') return [0.62 + n * 1.1, 0.5 + n, 0.32 + n * 0.7];
    if (type === 'dirt') return [0.52 + n, 0.42 + n * 0.8, 0.3 + n * 0.55];
    if (type === 'grass') {
        const dirt = fbm(u * 5, v * 5) > 0.62 ? 0.08 : 0;
        return [0.2 + n * 0.45 + dirt, 0.28 + n * 0.8, 0.12 + n * 0.28];
    }
    if (type === 'cobble') {
        const cell = cobbleCell(u, v);
        const warm = cell.id * 0.1;
        const mortar = cell.edge < 0.07 ? -0.12 : 0;
        return [0.42 + n + warm + mortar, 0.38 + n + mortar, 0.32 + n - warm * 0.3 + mortar];
    }
    if (type === 'ash') return [0.3 + n, 0.26 + n, 0.24 + n];
    if (type === 'stone') return [0.42 + n, 0.39 + n, 0.34 + n];
    if (type === 'wood') return [0.32 + n, 0.22 + n * 0.7, 0.13 + n * 0.4];
    if (type === 'cloth') return [0.55 + n, 0.52 + n, 0.48 + n];
    if (type === 'leather') return [0.28 + n, 0.18 + n * 0.7, 0.11 + n * 0.4];
    const wear = fbm(u * 6, v * 6) * 0.12;
    return [0.62 + n - wear, 0.64 + n - wear, 0.66 + n - wear];
};

// 14, 15, 16. Procedural colour, normal, roughness and displacement maps
export function createProceduralTextures(type) {
    const size = 256;
    const colorCanvas = document.createElement('canvas');
    const dispCanvas = document.createElement('canvas');
    const normCanvas = document.createElement('canvas');
    const roughCanvas = document.createElement('canvas');
    colorCanvas.width = dispCanvas.width = normCanvas.width = roughCanvas.width = size;
    colorCanvas.height = dispCanvas.height = normCanvas.height = roughCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d');
    const dCtx = dispCanvas.getContext('2d');
    const nCtx = normCanvas.getContext('2d');
    const rCtx = roughCanvas.getContext('2d');

    const cImg = cCtx.createImageData(size, size);
    const dImg = dCtx.createImageData(size, size);
    const nImg = nCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);
    const heights = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const u = x / size,
                v = y / size;
            const h = heightAt(type, u, v);
            heights[y * size + x] = h;
            const idx = (y * size + x) * 4;
            const dv = Math.floor(h * 255);
            dImg.data[idx] = dImg.data[idx + 1] = dImg.data[idx + 2] = dv;
            dImg.data[idx + 3] = 255;
            const [r, g, b] = albedoAt(type, h, u, v);
            cImg.data[idx] = Math.floor(Math.min(1, Math.max(0, r)) * 255);
            cImg.data[idx + 1] = Math.floor(Math.min(1, Math.max(0, g)) * 255);
            cImg.data[idx + 2] = Math.floor(Math.min(1, Math.max(0, b)) * 255);
            cImg.data[idx + 3] = 255;
            const rv = type === 'metal' ? Math.floor((0.28 + h * 0.32) * 255) : Math.floor((0.62 + h * 0.32) * 255);
            rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
            rImg.data[idx + 3] = 255;
        }
    }
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const xm = (x - 1 + size) % size,
                xp = (x + 1) % size;
            const ym = (y - 1 + size) % size,
                yp = (y + 1) % size;
            const dx = (heights[y * size + xp] - heights[y * size + xm]) * 2.2;
            const dy = (heights[yp * size + x] - heights[ym * size + x]) * 2.2;
            const len = Math.hypot(dx, dy, 1);
            const idx = (y * size + x) * 4;
            nImg.data[idx] = Math.floor(((-dx / len) * 0.5 + 0.5) * 255);
            nImg.data[idx + 1] = Math.floor(((-dy / len) * 0.5 + 0.5) * 255);
            nImg.data[idx + 2] = Math.floor(((1 / len) * 0.5 + 0.5) * 255);
            nImg.data[idx + 3] = 255;
        }
    }
    cCtx.putImageData(cImg, 0, 0);
    dCtx.putImageData(dImg, 0, 0);
    nCtx.putImageData(nImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
    const map = new THREE.CanvasTexture(colorCanvas);
    const dispMap = new THREE.CanvasTexture(dispCanvas);
    const normalMap = new THREE.CanvasTexture(normCanvas);
    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    map.encoding = renderer.outputEncoding;
    [map, dispMap, normalMap, roughnessMap].forEach(t => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
    });
    return { map, dispMap, normalMap, roughnessMap };
}

const tiled = (tex, n) => {
    [tex.map, tex.dispMap, tex.normalMap, tex.roughnessMap].forEach(t => t.repeat.set(n, n));
    return tex;
};

export function setup1() {
    sandTex = tiled(createProceduralTextures('sand'), 22);
    dirtTex = tiled(createProceduralTextures('dirt'), 7);
    grassTex = tiled(createProceduralTextures('grass'), 16);
    cobbleTex = tiled(createProceduralTextures('cobble'), 22);
    ashTex = tiled(createProceduralTextures('ash'), 18);
    stoneTex = tiled(createProceduralTextures('stone'), 4);
    woodTex = tiled(createProceduralTextures('wood'), 2);
    metalTex = tiled(createProceduralTextures('metal'), 2);
    clothTex = tiled(createProceduralTextures('cloth'), 3);
    leatherTex = tiled(createProceduralTextures('leather'), 2);
}

export const floorTex = kind => ({ sand: sandTex, dirt: dirtTex, grass: grassTex, cobble: cobbleTex, ash: ashTex })[kind] || dirtTex;
