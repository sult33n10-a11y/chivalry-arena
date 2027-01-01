const B = () => globalThis.BABYLON;

export let sandTex, stoneTex, woodTex, metalTex, dirtTex, grassTex, cobbleTex, ashTex, clothTex, leatherTex;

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

function fileTex(url, scene, repeat = 8) {
    const tex = new (B().Texture)(url, scene, false, true, B().Texture.TRILINEAR_SAMPLINGMODE);
    tex.uScale = repeat;
    tex.vScale = repeat;
    tex.wrapU = tex.wrapV = B().Texture.WRAP_ADDRESSMODE;
    return tex;
}

export function setup1() {
    const scene = globalThis.BABYLON.EngineStore.LastCreatedScene;
    sandTex = { map: fileTex('assets/tex/sand_diff.jpg', scene, 18), normalMap: fileTex('assets/tex/sand_nor.jpg', scene, 18) };
    grassTex = { map: fileTex('assets/tex/grass_diff.jpg', scene, 16), normalMap: null };
    cobbleTex = { map: fileTex('assets/tex/cobble_diff.jpg', scene, 14), normalMap: null };
    ashTex = { map: fileTex('assets/tex/rock_diff.jpg', scene, 12), normalMap: null };
    dirtTex = { map: fileTex('assets/tex/sand_diff.jpg', scene, 10), normalMap: sandTex.normalMap };
    stoneTex = { map: fileTex('assets/tex/rock_diff.jpg', scene, 3), normalMap: null };
    woodTex = { map: fileTex('assets/tex/rock_diff.jpg', scene, 2), normalMap: null };
    metalTex = { map: null, normalMap: null };
    clothTex = { map: null };
    leatherTex = { map: null };
}

export const floorTex = kind => ({ sand: sandTex, dirt: dirtTex, grass: grassTex, cobble: cobbleTex, ash: ashTex })[kind] || dirtTex;
