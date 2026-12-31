
export let sandTex, stoneTex, woodTex, metalTex;


        // 13. Procedural Noise (Perlin/Value-style 2D noise helper)
        export function hash2(x, y) {
            const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
            return s - Math.floor(s);
        }
        export function noise2D(x, y) {
            const ix = Math.floor(x), iy = Math.floor(y);
            const fx = x - ix, fy = y - iy;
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

        // 14, 15, 16. Procedural Normal, Roughness & Displacement Maps
        export function createProceduralTextures(type) {
            const size = 128;
            const dispCanvas = document.createElement('canvas');
            const normCanvas = document.createElement('canvas');
            const roughCanvas = document.createElement('canvas');
            dispCanvas.width = normCanvas.width = roughCanvas.width = size;
            dispCanvas.height = normCanvas.height = roughCanvas.height = size;
            const dCtx = dispCanvas.getContext('2d');
            const nCtx = normCanvas.getContext('2d');
            const rCtx = roughCanvas.getContext('2d');

            const dImg = dCtx.createImageData(size, size);
            const nImg = nCtx.createImageData(size, size);
            const rImg = rCtx.createImageData(size, size);
            const heights = new Float32Array(size * size);

            for (let y = 0; y < size; y++) {
                for (let x = 0; x < size; x++) {
                    const u = x / size, v = y / size;
                    let h = 0.5;
                    if (type === 'sand') h = fbm(u * 10, v * 10);
                    else if (type === 'stone') h = fbm(u * 8, v * 8) * 0.75 + ((Math.floor(u * 4) + Math.floor(v * 8)) % 2) * 0.15;
                    else if (type === 'wood') h = fbm(u * 20, v * 3);
                    else if (type === 'metal') h = fbm(u * 14, v * 14) * 0.4 + 0.5;
                    heights[y * size + x] = h;
                    const idx = (y * size + x) * 4;
                    const dv = Math.floor(h * 255);
                    dImg.data[idx] = dImg.data[idx + 1] = dImg.data[idx + 2] = dv;
                    dImg.data[idx + 3] = 255;

                    const rv = type === 'metal' ? Math.floor((0.18 + h * 0.25) * 255) : Math.floor((0.65 + h * 0.3) * 255);
                    rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
                    rImg.data[idx + 3] = 255;
                }
            }
            for (let y = 0; y < size; y++) {
                for (let x = 0; x < size; x++) {
                    const xm = (x - 1 + size) % size, xp = (x + 1) % size;
                    const ym = (y - 1 + size) % size, yp = (y + 1) % size;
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
            dCtx.putImageData(dImg, 0, 0);
            nCtx.putImageData(nImg, 0, 0);
            rCtx.putImageData(rImg, 0, 0);
            const dispMap = new THREE.CanvasTexture(dispCanvas);
            const normalMap = new THREE.CanvasTexture(normCanvas);
            const roughnessMap = new THREE.CanvasTexture(roughCanvas);
            [dispMap, normalMap, roughnessMap].forEach(t => {
                t.wrapS = t.wrapT = THREE.RepeatWrapping;
            });
            return { dispMap, normalMap, roughnessMap };
        }

export function setup1() {
        sandTex = createProceduralTextures('sand');
        [sandTex.dispMap, sandTex.normalMap, sandTex.roughnessMap].forEach(t => t.repeat.set(8, 8));
        stoneTex = createProceduralTextures('stone');
        woodTex = createProceduralTextures('wood');
        metalTex = createProceduralTextures('metal');
}
