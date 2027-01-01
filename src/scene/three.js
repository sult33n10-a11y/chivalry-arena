// Three-style scene graph on Babylon.js 9.40. Combat never imports this file.
import { Color, Euler, Matrix4, Quaternion, Vector2, Vector3 } from '../core/vec.js';

const B = () => globalThis.BABYLON;
let nextId = 1;
let activeEngine = null;
let shadowGen = null;

const hexColor = v => {
    const c = v instanceof Color ? v : new Color(v ?? 0xffffff);
    return new (B().Color3)(c.r, c.g, c.b);
};

class BufferAttribute {
    constructor(array, itemSize) {
        this.array = array instanceof Float32Array || array instanceof Uint16Array || array instanceof Uint32Array ? array : Float32Array.from(array);
        this.itemSize = itemSize;
        this.count = this.array.length / itemSize;
        this.needsUpdate = false;
    }
    getX(i) {
        return this.array[i * this.itemSize];
    }
    getY(i) {
        return this.array[i * this.itemSize + 1];
    }
    getZ(i) {
        return this.array[i * this.itemSize + 2];
    }
    setX(i, v) {
        this.array[i * this.itemSize] = v;
        this.needsUpdate = true;
    }
    setY(i, v) {
        this.array[i * this.itemSize + 1] = v;
        this.needsUpdate = true;
    }
    setZ(i, v) {
        this.array[i * this.itemSize + 2] = v;
        this.needsUpdate = true;
    }
    setXYZ(i, x, y, z) {
        const o = i * this.itemSize;
        this.array[o] = x;
        this.array[o + 1] = y;
        this.array[o + 2] = z;
        this.needsUpdate = true;
    }
}

class BufferGeometry {
    constructor() {
        this.attributes = {};
        this.index = null;
        this.uuid = 'g' + nextId++;
    }
    setAttribute(name, attr) {
        this.attributes[name] = attr instanceof BufferAttribute ? attr : new BufferAttribute(attr.array || attr, attr.itemSize || 3);
        return this;
    }
    setIndex(index) {
        this.index = Array.isArray(index) ? index : Array.from(index);
        this.index.count = this.index.length;
        return this;
    }
    translate(x, y, z) {
        const p = this.attributes.position;
        if (!p) return this;
        for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z);
        return this;
    }
    scale(x, y, z) {
        const p = this.attributes.position;
        if (!p) return this;
        for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * x, p.getY(i) * y, p.getZ(i) * z);
        const n = this.attributes.normal;
        if (n) this.computeVertexNormals();
        return this;
    }
    rotateX(a) {
        const p = this.attributes.position,
            n = this.attributes.normal,
            c = Math.cos(a),
            s = Math.sin(a);
        if (p)
            for (let i = 0; i < p.count; i++) {
                const y = p.getY(i),
                    z = p.getZ(i);
                p.setY(i, y * c - z * s);
                p.setZ(i, y * s + z * c);
            }
        if (n)
            for (let i = 0; i < n.count; i++) {
                const y = n.getY(i),
                    z = n.getZ(i);
                n.setY(i, y * c - z * s);
                n.setZ(i, y * s + z * c);
            }
        return this;
    }
    rotateY(a) {
        const p = this.attributes.position,
            n = this.attributes.normal,
            c = Math.cos(a),
            s = Math.sin(a);
        if (p)
            for (let i = 0; i < p.count; i++) {
                const x = p.getX(i),
                    z = p.getZ(i);
                p.setX(i, x * c + z * s);
                p.setZ(i, -x * s + z * c);
            }
        if (n)
            for (let i = 0; i < n.count; i++) {
                const x = n.getX(i),
                    z = n.getZ(i);
                n.setX(i, x * c + z * s);
                n.setZ(i, -x * s + z * c);
            }
        return this;
    }
    rotateZ(a) {
        const p = this.attributes.position,
            n = this.attributes.normal,
            c = Math.cos(a),
            s = Math.sin(a);
        if (p)
            for (let i = 0; i < p.count; i++) {
                const x = p.getX(i),
                    y = p.getY(i);
                p.setX(i, x * c - y * s);
                p.setY(i, x * s + y * c);
            }
        if (n)
            for (let i = 0; i < n.count; i++) {
                const x = n.getX(i),
                    y = n.getY(i);
                n.setX(i, x * c - y * s);
                n.setY(i, x * s + y * c);
            }
        return this;
    }
    applyMatrix4(m) {
        const p = this.attributes.position,
            n = this.attributes.normal,
            e = m.elements;
        if (p)
            for (let i = 0; i < p.count; i++) {
                const x = p.getX(i),
                    y = p.getY(i),
                    z = p.getZ(i);
                p.setXYZ(i, e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
            }
        if (n)
            for (let i = 0; i < n.count; i++) {
                const x = n.getX(i),
                    y = n.getY(i),
                    z = n.getZ(i);
                const nx = e[0] * x + e[4] * y + e[8] * z,
                    ny = e[1] * x + e[5] * y + e[9] * z,
                    nz = e[2] * x + e[6] * y + e[10] * z;
                const l = Math.hypot(nx, ny, nz) || 1;
                n.setXYZ(i, nx / l, ny / l, nz / l);
            }
        return this;
    }
    computeVertexNormals() {
        const p = this.attributes.position;
        if (!p) return this;
        const normals = new Float32Array(p.count * 3);
        const idx = this.index;
        const tri = idx ? idx.length / 3 : p.count / 3;
        for (let t = 0; t < tri; t++) {
            const ia = idx ? idx[t * 3] : t * 3,
                ib = idx ? idx[t * 3 + 1] : t * 3 + 1,
                ic = idx ? idx[t * 3 + 2] : t * 3 + 2;
            const ax = p.getX(ia),
                ay = p.getY(ia),
                az = p.getZ(ia);
            const bx = p.getX(ib) - ax,
                by = p.getY(ib) - ay,
                bz = p.getZ(ib) - az;
            const cx = p.getX(ic) - ax,
                cy = p.getY(ic) - ay,
                cz = p.getZ(ic) - az;
            const nx = by * cz - bz * cy,
                ny = bz * cx - bx * cz,
                nz = bx * cy - by * cx;
            for (const i of [ia, ib, ic]) {
                normals[i * 3] += nx;
                normals[i * 3 + 1] += ny;
                normals[i * 3 + 2] += nz;
            }
        }
        for (let i = 0; i < p.count; i++) {
            const l = Math.hypot(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]) || 1;
            normals[i * 3] /= l;
            normals[i * 3 + 1] /= l;
            normals[i * 3 + 2] /= l;
        }
        this.attributes.normal = new BufferAttribute(normals, 3);
        return this;
    }
    clone() {
        const g = new BufferGeometry();
        for (const [k, a] of Object.entries(this.attributes)) g.setAttribute(k, new BufferAttribute(a.array.slice(), a.itemSize));
        if (this.index) g.setIndex(this.index.slice());
        return g;
    }
    toNonIndexed() {
        if (!this.index) return this.clone();
        const g = new BufferGeometry();
        for (const [k, a] of Object.entries(this.attributes)) {
            const out = new Float32Array(this.index.length * a.itemSize);
            for (let i = 0; i < this.index.length; i++) {
                const src = this.index[i] * a.itemSize;
                for (let j = 0; j < a.itemSize; j++) out[i * a.itemSize + j] = a.array[src + j];
            }
            g.setAttribute(k, new BufferAttribute(out, a.itemSize));
        }
        return g;
    }
    dispose() {}
}

function fromVertexData(vd) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(Float32Array.from(vd.positions), 3));
    if (vd.normals) g.setAttribute('normal', new BufferAttribute(Float32Array.from(vd.normals), 3));
    if (vd.uvs) g.setAttribute('uv', new BufferAttribute(Float32Array.from(vd.uvs), 2));
    if (vd.indices) g.setIndex(Array.from(vd.indices));
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
}

class BoxGeometry extends BufferGeometry {
    constructor(w = 1, h = 1, d = 1) {
        super();
        const g = fromVertexData(B().VertexData.CreateBox({ width: w, height: h, depth: d }));
        this.attributes = g.attributes;
        this.index = g.index;
    }
}
class CylinderGeometry extends BufferGeometry {
    constructor(rt = 1, rb = 1, h = 1, seg = 8, _hs = 1, open = false) {
        super();
        const g = fromVertexData(
            B().VertexData.CreateCylinder({
                height: h,
                diameterTop: rt * 2,
                diameterBottom: rb * 2,
                tessellation: seg,
                cap: open ? B().Mesh.NO_CAP : B().Mesh.CAP_ALL
            })
        );
        this.attributes = g.attributes;
        this.index = g.index;
    }
}
class SphereGeometry extends BufferGeometry {
    constructor(r = 1, w = 12, h = 8, phiStart = 0, phiLength = Math.PI * 2, thetaStart = 0, thetaLength = Math.PI) {
        super();
        const g = fromVertexData(
            B().VertexData.CreateSphere({
                diameter: r * 2,
                segments: Math.max(w, h),
                slice: thetaLength / Math.PI,
                sideOrientation: B().Mesh.FRONTSIDE
            })
        );
        this.attributes = g.attributes;
        this.index = g.index;
        void phiStart;
        void phiLength;
        void thetaStart;
    }
}
class PlaneGeometry extends BufferGeometry {
    constructor(w = 1, h = 1, ws = 1, hs = 1) {
        super();
        const positions = [],
            normals = [],
            uvs = [],
            indices = [];
        for (let iy = 0; iy <= hs; iy++)
            for (let ix = 0; ix <= ws; ix++) {
                const u = ix / ws,
                    v = iy / hs;
                positions.push((u - 0.5) * w, (0.5 - v) * h, 0);
                normals.push(0, 0, 1);
                uvs.push(u, 1 - v);
            }
        for (let iy = 0; iy < hs; iy++)
            for (let ix = 0; ix < ws; ix++) {
                const a = iy * (ws + 1) + ix,
                    b = a + 1,
                    c = a + ws + 1,
                    d = c + 1;
                indices.push(a, c, b, b, c, d);
            }
        this.attributes = {
            position: new BufferAttribute(Float32Array.from(positions), 3),
            normal: new BufferAttribute(Float32Array.from(normals), 3),
            uv: new BufferAttribute(Float32Array.from(uvs), 2)
        };
        this.index = indices;
    }
}
class ConeGeometry extends CylinderGeometry {
    constructor(r = 1, h = 1, seg = 8, _hs = 1, open = false) {
        super(0.0001, r, h, seg, 1, open);
        this.translate(0, 0, 0);
    }
}
class CircleGeometry extends BufferGeometry {
    constructor(r = 1, seg = 12, thetaStart = 0, thetaLength = Math.PI * 2) {
        super();
        const positions = [0, 0, 0],
            normals = [0, 0, 1],
            uvs = [0.5, 0.5],
            indices = [];
        for (let i = 0; i <= seg; i++) {
            const a = thetaStart + (i / seg) * thetaLength;
            positions.push(Math.cos(a) * r, Math.sin(a) * r, 0);
            normals.push(0, 0, 1);
            uvs.push(Math.cos(a) * 0.5 + 0.5, Math.sin(a) * 0.5 + 0.5);
            if (i) indices.push(0, i, i + 1);
        }
        this.attributes = {
            position: new BufferAttribute(Float32Array.from(positions), 3),
            normal: new BufferAttribute(Float32Array.from(normals), 3),
            uv: new BufferAttribute(Float32Array.from(uvs), 2)
        };
        this.index = indices;
    }
}
class RingGeometry extends BufferGeometry {
    constructor(inner = 0.2, outer = 0.5, thetaSeg = 16) {
        super();
        const positions = [],
            normals = [],
            uvs = [],
            indices = [];
        for (let i = 0; i <= thetaSeg; i++) {
            const a = (i / thetaSeg) * Math.PI * 2,
                c = Math.cos(a),
                s = Math.sin(a);
            positions.push(c * inner, s * inner, 0, c * outer, s * outer, 0);
            normals.push(0, 0, 1, 0, 0, 1);
            uvs.push(0, i / thetaSeg, 1, i / thetaSeg);
            if (i) {
                const b = i * 2;
                indices.push(b - 2, b - 1, b, b - 1, b + 1, b);
            }
        }
        this.attributes = {
            position: new BufferAttribute(Float32Array.from(positions), 3),
            normal: new BufferAttribute(Float32Array.from(normals), 3),
            uv: new BufferAttribute(Float32Array.from(uvs), 2)
        };
        this.index = indices;
    }
}
class TorusGeometry extends BufferGeometry {
    constructor(R = 0.5, r = 0.1, rad = 8, tub = 16, arc = Math.PI * 2) {
        super();
        const g = fromVertexData(B().VertexData.CreateTorus({ diameter: R * 2, thickness: r * 2, tessellation: tub, arc: arc / (Math.PI * 2) }));
        this.attributes = g.attributes;
        this.index = g.index;
        void rad;
    }
}
class LatheGeometry extends BufferGeometry {
    constructor(points, seg = 12) {
        super();
        const positions = [],
            normals = [],
            uvs = [],
            indices = [];
        const rows = points.length;
        for (let i = 0; i <= seg; i++) {
            const a = (i / seg) * Math.PI * 2,
                c = Math.cos(a),
                s = Math.sin(a);
            for (let j = 0; j < rows; j++) {
                const r = points[j].x,
                    y = points[j].y;
                positions.push(r * c, y, r * s);
                normals.push(c, 0, s);
                uvs.push(i / seg, j / Math.max(1, rows - 1));
            }
        }
        for (let i = 0; i < seg; i++)
            for (let j = 0; j < rows - 1; j++) {
                const a = i * rows + j,
                    b = (i + 1) * rows + j;
                indices.push(a, b, a + 1, b, b + 1, a + 1);
            }
        this.attributes = {
            position: new BufferAttribute(Float32Array.from(positions), 3),
            normal: new BufferAttribute(Float32Array.from(normals), 3),
            uv: new BufferAttribute(Float32Array.from(uvs), 2)
        };
        this.index = indices;
        this.computeVertexNormals();
    }
}
class PolyhedronGeometry extends BufferGeometry {
    constructor(vertices, indices, radius = 1) {
        super();
        const positions = [],
            normals = [],
            idx = [];
        for (let i = 0; i < indices.length; i += 3) {
            const a = indices[i] * 3,
                b = indices[i + 1] * 3,
                c = indices[i + 2] * 3;
            const ax = vertices[a] * radius,
                ay = vertices[a + 1] * radius,
                az = vertices[a + 2] * radius;
            const bx = vertices[b] * radius,
                by = vertices[b + 1] * radius,
                bz = vertices[b + 2] * radius;
            const cx = vertices[c] * radius,
                cy = vertices[c + 1] * radius,
                cz = vertices[c + 2] * radius;
            const nx = (ay - by) * (az + bz) + (by - cy) * (bz + cz) + (cy - ay) * (cz + az);
            const ny = (az - bz) * (ax + bx) + (bz - cz) * (bx + cx) + (cz - az) * (cx + ax);
            const nz = (ax - bx) * (ay + by) + (bx - cx) * (by + cy) + (cx - ax) * (cy + ay);
            const l = Math.hypot(nx, ny, nz) || 1;
            const base = positions.length / 3;
            positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
            normals.push(nx / l, ny / l, nz / l, nx / l, ny / l, nz / l, nx / l, ny / l, nz / l);
            idx.push(base, base + 1, base + 2);
        }
        this.attributes = { position: new BufferAttribute(Float32Array.from(positions), 3), normal: new BufferAttribute(Float32Array.from(normals), 3) };
        this.index = idx;
    }
}
const OCT_V = [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1];
const OCT_I = [0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5];
class OctahedronGeometry extends PolyhedronGeometry {
    constructor(r = 1) {
        super(OCT_V, OCT_I, r);
    }
}
class IcosahedronGeometry extends BufferGeometry {
    constructor(r = 1, detail = 0) {
        super();
        const mesh = B().MeshBuilder.CreatePolyhedron('ico', { type: 2, size: r }, activeEngine?.bootScene || B().EngineStore.LastCreatedScene);
        const g = fromVertexData({
            positions: mesh.getVerticesData(B().VertexBuffer.PositionKind),
            normals: mesh.getVerticesData(B().VertexBuffer.NormalKind),
            uvs: mesh.getVerticesData(B().VertexBuffer.UVKind),
            indices: mesh.getIndices()
        });
        mesh.dispose();
        this.attributes = g.attributes;
        this.index = g.index;
        if (detail > 0) this.scale(1, 1, 1);
    }
}
class DodecahedronGeometry extends BufferGeometry {
    constructor(r = 1) {
        super();
        const mesh = B().MeshBuilder.CreatePolyhedron('dod', { type: 3, size: r }, activeEngine?.bootScene || B().EngineStore.LastCreatedScene);
        const g = fromVertexData({
            positions: mesh.getVerticesData(B().VertexBuffer.PositionKind),
            normals: mesh.getVerticesData(B().VertexBuffer.NormalKind),
            uvs: mesh.getVerticesData(B().VertexBuffer.UVKind),
            indices: mesh.getIndices()
        });
        mesh.dispose();
        this.attributes = g.attributes;
        this.index = g.index;
    }
}

class Shape {
    constructor() {
        this.pts = [];
    }
    moveTo(x, y) {
        this.pts.push([x, y]);
        return this;
    }
    lineTo(x, y) {
        this.pts.push([x, y]);
        return this;
    }
    closePath() {
        return this;
    }
}
function triangulate(pts) {
    const flat = [];
    for (const [x, y] of pts) flat.push(x, y);
    if (B().Earcut) return B().Earcut.Triangulate(flat, null, 2);
    const idx = [];
    for (let i = 1; i < pts.length - 1; i++) idx.push(0, i, i + 1);
    return idx;
}
class ShapeGeometry extends BufferGeometry {
    constructor(shape) {
        super();
        const pts = shape.pts || [];
        const positions = [],
            normals = [],
            uvs = [];
        for (const [x, y] of pts) {
            positions.push(x, y, 0);
            normals.push(0, 0, 1);
            uvs.push(x, y);
        }
        this.attributes = {
            position: new BufferAttribute(Float32Array.from(positions), 3),
            normal: new BufferAttribute(Float32Array.from(normals), 3),
            uv: new BufferAttribute(Float32Array.from(uvs), 2)
        };
        this.index = triangulate(pts);
    }
}
class ExtrudeGeometry extends BufferGeometry {
    constructor(shape, { depth = 1 } = {}) {
        super();
        const pts = shape.pts || [];
        const positions = [],
            normals = [],
            indices = [];
        const n = pts.length;
        for (const z of [0, depth])
            for (const [x, y] of pts) {
                positions.push(x, y, z);
                normals.push(0, 0, z ? 1 : -1);
            }
        const front = triangulate(pts);
        for (let i = 0; i < front.length; i += 3) indices.push(front[i], front[i + 2], front[i + 1]);
        for (let i = 0; i < front.length; i += 3) indices.push(n + front[i], n + front[i + 1], n + front[i + 2]);
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            indices.push(i, j, n + i, j, n + j, n + i);
        }
        this.attributes = { position: new BufferAttribute(Float32Array.from(positions), 3), normal: new BufferAttribute(Float32Array.from(normals), 3) };
        this.index = indices;
        this.computeVertexNormals();
    }
}

class CanvasTexture {
    constructor(canvas) {
        this.image = canvas;
        this.wrapS = this.wrapT = 1000;
        this.repeat = new Vector2(1, 1);
        this.offset = new Vector2(0, 0);
        this.encoding = 3001;
        this.needsUpdate = true;
        this._tex = null;
    }
    _babylon() {
        if (this._tex && !this.needsUpdate) {
            this._tex.uScale = this.repeat.x;
            this._tex.vScale = this.repeat.y;
            this._tex.uOffset = this.offset.x;
            this._tex.vOffset = this.offset.y;
            return this._tex;
        }
        const tex = B().RawTexture.CreateRGBATexture(
            this.image.getContext('2d').getImageData(0, 0, this.image.width, this.image.height).data,
            this.image.width,
            this.image.height,
            activeEngine?.scene || B().EngineStore.LastCreatedScene,
            false,
            false,
            B().Texture.BILINEAR_SAMPLINGMODE
        );
        tex.wrapU = tex.wrapV = B().Texture.WRAP_ADDRESSMODE;
        tex.uScale = this.repeat.x;
        tex.vScale = this.repeat.y;
        tex.gammaSpace = true;
        this._tex = tex;
        this.needsUpdate = false;
        return tex;
    }
    dispose() {
        this._tex?.dispose();
    }
}

class Material {
    constructor(params = {}) {
        this.uuid = 'm' + nextId++;
        this.params = { ...params };
        this.color = new Color(params.color ?? 0xffffff);
        this.emissive = new Color(params.emissive ?? 0x000000);
        this.emissiveIntensity = params.emissiveIntensity ?? 1;
        this.opacity = params.opacity ?? 1;
        this.transparent = !!params.transparent;
        this.side = params.side ?? 0;
        this.depthWrite = params.depthWrite !== false;
        this.toneMapped = params.toneMapped !== false;
        this.vertexColors = !!params.vertexColors;
        this.map = params.map || null;
        this.normalMap = params.normalMap || null;
        this.roughnessMap = params.roughnessMap || null;
        this.roughness = params.roughness ?? 1;
        this.metalness = params.metalness ?? 0;
        this.envMapIntensity = params.envMapIntensity ?? 1;
        this.normalScale = params.normalScale || new Vector2(1, 1);
        this.blending = params.blending || 1;
        this.onBeforeCompile = null;
        this._mat = null;
        this.userData = {};
    }
    clone() {
        const Ctor = this.constructor;
        const m = new Ctor({ ...this.params, color: this.color.getHex(), map: this.map, normalMap: this.normalMap, roughnessMap: this.roughnessMap });
        m.side = this.side;
        m.transparent = this.transparent;
        m.opacity = this.opacity;
        m.toneMapped = this.toneMapped;
        return m;
    }
    dispose() {
        this._mat?.dispose(false, false);
        this._mat = null;
    }
    _babylon(scene) {
        if (this._mat) return this._mat;
        const mat = this._make(scene);
        this._mat = mat;
        return mat;
    }
}
class MeshStandardMaterial extends Material {
    _make(scene) {
        const m = new (B().StandardMaterial)('std' + this.uuid, scene);
        m.diffuseColor = hexColor(this.color);
        m.specularColor = new (B().Color3)(0.04 + this.metalness * 0.2, 0.04 + this.metalness * 0.2, 0.04 + this.metalness * 0.2);
        m.specularPower = 8 + (1 - this.roughness) * 24;
        if (this.map) m.diffuseTexture = this.map._babylon();
        if (this.normalMap) {
            m.bumpTexture = this.normalMap._babylon();
            m.bumpTexture.level = this.normalScale.x;
        }
        if (this.emissive) m.emissiveColor = hexColor(this.emissive).scale(this.emissiveIntensity);
        m.backFaceCulling = this.side !== 2;
        if (this.transparent) m.alpha = this.opacity;
        if (this.vertexColors) m.useVertexColors = true;
        return m;
    }
}
class MeshPhysicalMaterial extends MeshStandardMaterial {}
class MeshLambertMaterial extends MeshStandardMaterial {
    _make(scene) {
        const m = super._make(scene);
        m.metallic = 0;
        m.roughness = 0.9;
        return m;
    }
}
class MeshBasicMaterial extends Material {
    _make(scene) {
        const m = new (B().StandardMaterial)('basic' + this.uuid, scene);
        m.disableLighting = true;
        m.emissiveColor = hexColor(this.color);
        m.diffuseColor = hexColor(this.color);
        if (this.map) m.emissiveTexture = this.map._babylon();
        m.backFaceCulling = this.side !== 2;
        m.alpha = this.transparent ? this.opacity : 1;
        if (this.blending === 2) m.alphaMode = B().Engine.ALPHA_ADD;
        if (!this.depthWrite) m.disableDepthWrite = true;
        if (this.vertexColors) m.useVertexColors = true;
        return m;
    }
}
class ShaderMaterial extends Material {
    constructor(params = {}) {
        super(params);
        this.uniforms = params.uniforms || {};
        this.vertexShader = params.vertexShader;
        this.fragmentShader = params.fragmentShader;
        this.transparent = !!params.transparent;
        this.side = params.side ?? 0;
        this.depthWrite = params.depthWrite !== false;
    }
    _make(scene) {
        const name = 'sh' + this.uuid;
        B().Effect.ShadersStore[name + 'VertexShader'] = `
            precision highp float;
            attribute vec3 position;
            uniform mat4 worldViewProjection;
            varying vec3 vWorldPos;
            varying vec3 vWorld;
            void main() {
                vWorldPos = position;
                vWorld = position;
                gl_Position = worldViewProjection * vec4(position, 1.0);
            }`;
        const frag = (this.fragmentShader || '').replace(/varying vec3 vWorldPos;/g, 'varying vec3 vWorldPos;').replace(/gl_FragColor/g, 'gl_FragColor');
        B().Effect.ShadersStore[name + 'FragmentShader'] = `
            precision highp float;
            varying vec3 vWorldPos;
            varying vec3 vWorld;
            uniform vec3 uSunDir;
            uniform vec3 uZenith;
            uniform vec3 uHorizon;
            uniform float uTime;
            ${frag
                .replace(/void main\(\) \{/, 'void main() {')
                .replace(/uniform vec3 uSunDir;/, '')
                .replace(/uniform vec3 uZenith;/, '')
                .replace(/uniform vec3 uHorizon;/, '')
                .replace(/uniform float uTime;/, '')
                .replace(/varying vec3 vWorldPos;/, '')
                .replace(/varying vec3 vWorld;/, '')}
        `;
        const m = new (B().ShaderMaterial)(name, scene, name, {
            attributes: ['position'],
            uniforms: ['worldViewProjection', 'uSunDir', 'uZenith', 'uHorizon', 'uTime']
        });
        m.backFaceCulling = this.side !== 1 && this.side !== 2 ? true : false;
        if (this.side === 1) m.backFaceCulling = false;
        this._shader = m;
        return m;
    }
    _sync() {
        if (!this._shader) return;
        for (const [k, u] of Object.entries(this.uniforms)) {
            const v = u.value;
            if (v instanceof Vector3) this._shader.setVector3(k, new (B().Vector3)(v.x, v.y, v.z));
            else if (v instanceof Color) this._shader.setColor3(k, hexColor(v));
            else if (typeof v === 'number') this._shader.setFloat(k, v);
        }
    }
}
class PointsMaterial extends MeshBasicMaterial {
    constructor(params = {}) {
        super(params);
        this.size = params.size ?? 1;
    }
}

function applyGeometry(mesh, geo) {
    const p = geo.attributes.position;
    if (!p) return;
    const positions = Array.from(p.array);
    const normals = geo.attributes.normal ? Array.from(geo.attributes.normal.array) : null;
    const uvs = geo.attributes.uv ? Array.from(geo.attributes.uv.array) : null;
    const colors = geo.attributes.color ? Array.from(geo.attributes.color.array) : null;
    let indices = geo.index;
    if (!indices) {
        indices = [];
        for (let i = 0; i < p.count; i++) indices.push(i);
    }
    const vd = new (B().VertexData)();
    vd.positions = positions;
    vd.indices = indices;
    if (normals) vd.normals = normals;
    else {
        const n = [];
        B().VertexData.ComputeNormals(positions, indices, n);
        vd.normals = n;
    }
    if (uvs) vd.uvs = uvs;
    if (colors) {
        const c4 = [];
        for (let i = 0; i < p.count; i++) c4.push(colors[i * 3] ?? 1, colors[i * 3 + 1] ?? 1, colors[i * 3 + 2] ?? 1, 1);
        vd.colors = c4;
    }
    vd.applyToMesh(mesh, true);
}

class Object3D {
    constructor() {
        this.uuid = 'o' + nextId++;
        this.position = new Vector3();
        this.scale = new Vector3(1, 1, 1);
        this.quaternion = new Quaternion();
        this.rotation = new Euler();
        this.up = new Vector3(0, 1, 0);
        this.children = [];
        this.parent = null;
        this.visible = true;
        this.castShadow = false;
        this.receiveShadow = false;
        this.frustumCulled = true;
        this.userData = {};
        this.matrix = new Matrix4();
        this.matrixWorld = new Matrix4();
        this.matrixWorldInverse = new Matrix4();
        this.isMesh = false;
        this.isInstancedMesh = false;
        this.isGroup = false;
        this._node = null;
        const syncQ = () => this.quaternion.setFromEuler(this.rotation);
        this.rotation._onChange = syncQ;
        this.quaternion._onChange = () => {};
    }
    add(...objs) {
        for (const o of objs) {
            if (!o) continue;
            o.parent?.remove(o);
            o.parent = this;
            this.children.push(o);
            if (this._scene) o._attach(this._scene, this._node);
        }
        return this;
    }
    remove(o) {
        const i = this.children.indexOf(o);
        if (i >= 0) this.children.splice(i, 1);
        if (o) {
            o.parent = null;
            o._detach();
        }
        return this;
    }
    clear() {
        for (const c of [...this.children]) this.remove(c);
        return this;
    }
    traverse(fn) {
        fn(this);
        for (const c of this.children) c.traverse(fn);
    }
    traverseVisible(fn) {
        if (!this.visible) return;
        fn(this);
        for (const c of this.children) c.traverseVisible(fn);
    }
    updateMatrix() {
        this.matrix.compose(this.position, this.quaternion, this.scale);
    }
    updateMatrixWorld(force) {
        this.updateMatrix();
        if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
        else this.matrixWorld.copy(this.matrix);
        this.matrixWorldInverse.copy(this.matrixWorld).invert();
        this._syncNode();
        for (const c of this.children) c.updateMatrixWorld(force);
    }
    updateWorldMatrix(parents, children) {
        if (parents && this.parent) this.parent.updateWorldMatrix(true, false);
        this.updateMatrixWorld(false);
        if (children) for (const c of this.children) c.updateWorldMatrix(false, true);
    }
    localToWorld(v) {
        this.updateWorldMatrix(true, false);
        return v.applyMatrix4(this.matrixWorld);
    }
    lookAt(x, y, z) {
        const t = x instanceof Vector3 ? x : new Vector3(x, y, z);
        const m = new Matrix4().lookAt(this.position, t, this.up);
        this.quaternion.setFromRotationMatrix(m);
    }
    rotateX(a) {
        this.rotation.x += a;
        return this;
    }
    rotateY(a) {
        this.rotation.y += a;
        return this;
    }
    rotateZ(a) {
        this.rotation.z += a;
        return this;
    }
    _attach(scene, parentNode) {
        this._scene = scene;
        if (!this._node) this._node = new (B().TransformNode)(this.uuid, scene._babylon);
        if (parentNode) this._node.parent = parentNode;
        this._syncNode();
        for (const c of this.children) c._attach(scene, this._node);
    }
    _detach() {
        if (this._node) this._node.parent = null;
        this._scene = null;
        for (const c of this.children) c._detach();
    }
    _disposeNode() {
        for (const c of this.children) c._disposeNode();
        this._node?.dispose?.();
        this._node = null;
        this._mesh = null;
        this._scene = null;
    }
    _syncNode() {
        if (!this._node) return;
        this._node.position?.set(this.position.x, this.position.y, this.position.z);
        this._node.scaling?.set(this.scale.x, this.scale.y, this.scale.z);
        if ('rotationQuaternion' in this._node)
            this._node.rotationQuaternion = new (B().Quaternion)(this.quaternion.x, this.quaternion.y, this.quaternion.z, this.quaternion.w);
        this._node.setEnabled?.(this.visible);
    }
}

class Group extends Object3D {
    constructor() {
        super();
        this.isGroup = true;
    }
}

class Mesh extends Object3D {
    constructor(geometry = new BufferGeometry(), material = new MeshBasicMaterial()) {
        super();
        this.isMesh = true;
        this.geometry = geometry;
        this.material = material;
        this._mesh = null;
    }
    _attach(scene, parentNode) {
        this._scene = scene;
        if (!this._mesh) {
            this._mesh = new (B().Mesh)(this.uuid, scene._babylon);
            applyGeometry(this._mesh, this.geometry);
        }
        this._node = this._mesh;
        if (parentNode) this._mesh.parent = parentNode;
        this._mesh.material = this.material._babylon(scene._babylon);
        this._mesh.receiveShadows = this.receiveShadow;
        // Small trim pieces stay out of the shadow map so six knights stay inside the draw budget.
        if (this.castShadow && shadowGen && (this.isInstancedMesh || this.geometry.attributes.position?.count >= 200)) shadowGen.addShadowCaster(this._mesh);
        this._syncNode();
        if (this.material._sync) this.material._sync();
        for (const c of this.children) c._attach(scene, this._node);
    }
    _syncNode() {
        super._syncNode();
        if (!this._mesh) return;
        if (this.geometry.attributes.position?.needsUpdate || this.geometry.attributes.color?.needsUpdate) {
            applyGeometry(this._mesh, this.geometry);
            this.geometry.attributes.position.needsUpdate = false;
            if (this.geometry.attributes.color) this.geometry.attributes.color.needsUpdate = false;
        }
        if (this.material) {
            const mat = this.material._babylon(this._scene._babylon);
            this._mesh.material = mat;
            if (mat.diffuseColor && this.material.color) mat.diffuseColor = hexColor(this.material.color);
            if (mat.emissiveColor && this.material.emissive && !mat.disableLighting)
                mat.emissiveColor = hexColor(this.material.emissive).scale(this.material.emissiveIntensity ?? 1);
            if (mat.disableLighting && this.material.color) {
                mat.emissiveColor = hexColor(this.material.color);
                mat.diffuseColor = hexColor(this.material.color);
            }
            if (this.material.transparent) mat.alpha = this.material.opacity;
        }
        if (this.material._sync) this.material._sync();
        this._mesh.visibility = this.visible ? 1 : 0;
    }
}

class InstancedMesh extends Mesh {
    constructor(geometry, material, count) {
        super(geometry, material);
        this.isInstancedMesh = true;
        this.count = count;
        this._matrices = new Float32Array(count * 16);
        this._colors = new Float32Array(count * 4);
        for (let i = 0; i < count; i++) {
            this._matrices.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], i * 16);
            this._colors.set([1, 1, 1, 1], i * 4);
        }
        this.instanceMatrix = { needsUpdate: true };
        this.instanceColor = { needsUpdate: false };
    }
    setMatrixAt(i, m) {
        this._matrices.set(m.elements, i * 16);
        this.instanceMatrix.needsUpdate = true;
    }
    getMatrixAt(i, m) {
        m.elements.set(this._matrices.subarray(i * 16, i * 16 + 16));
    }
    setColorAt(i, c) {
        this._colors.set([c.r, c.g, c.b, 1], i * 4);
        this.instanceColor.needsUpdate = true;
    }
    _attach(scene, parentNode) {
        super._attach(scene, parentNode);
        this._pushInstances();
    }
    _syncNode() {
        super._syncNode();
        if (this.instanceMatrix.needsUpdate || this.instanceColor.needsUpdate) this._pushInstances();
    }
    _pushInstances() {
        if (!this._mesh) return;
        const n = this.count;
        this._mesh.thinInstanceSetBuffer('matrix', this._matrices.subarray(0, n * 16), 16, false);
        this._mesh.thinInstanceCount = n;
        if (this.instanceColor.needsUpdate) this._mesh.thinInstanceSetBuffer('color', this._colors.subarray(0, n * 4), 4, false);
        this.instanceMatrix.needsUpdate = false;
        this.instanceColor.needsUpdate = false;
    }
}

class Points extends Mesh {
    constructor(geometry, material) {
        super(geometry, material);
        this.isPoints = true;
    }
    _applyPoints() {
        if (!this._mesh?.material) return;
        this._mesh.material.pointsCloud = true;
        this._mesh.material.pointSize = Math.max(2, (this.material.size || 0.09) * 42);
        this._mesh.material.disableDepthWrite = this.material.depthWrite === false;
    }
    _attach(scene, parentNode) {
        super._attach(scene, parentNode);
        this._applyPoints();
    }
    _syncNode() {
        super._syncNode();
        this._applyPoints();
    }
}

class Light extends Object3D {
    constructor(color, intensity) {
        super();
        this.color = new Color(color);
        this.intensity = intensity;
        this.groundColor = new Color(0x000000);
    }
}
class HemisphereLight extends Light {
    constructor(sky, ground, intensity = 1) {
        super(sky, intensity);
        this.groundColor = new Color(ground);
    }
    _attach(scene, parentNode) {
        this._scene = scene;
        this._light = new (B().HemisphericLight)(this.uuid, new (B().Vector3)(0, 1, 0), scene._babylon);
        this._node = this._light;
        this._syncNode();
        void parentNode;
    }
    _syncNode() {
        if (!this._light) return;
        this._light.diffuse = hexColor(this.color);
        this._light.groundColor = hexColor(this.groundColor);
        this._light.intensity = this.intensity * 1.35;
        this._light.setEnabled(this.visible);
    }
}
class DirectionalLight extends Light {
    constructor(color, intensity = 1) {
        super(color, intensity);
        this.shadow = {
            mapSize: {
                width: 1024,
                height: 1024,
                set(w, h) {
                    this.width = w;
                    this.height = h;
                }
            },
            bias: -0.001,
            normalBias: 0.02,
            camera: { near: 1, far: 50, left: -10, right: 10, top: 10, bottom: -10 },
            map: null
        };
    }
    _attach(scene) {
        this._scene = scene;
        const dir = new (B().Vector3)(-this.position.x, -this.position.y, -this.position.z).normalize();
        this._light = new (B().DirectionalLight)(this.uuid, dir, scene._babylon);
        this._node = this._light;
        this._syncNode();
        if (this.castShadow) {
            shadowGen = new (B().ShadowGenerator)(this.shadow.mapSize.width, this._light);
            shadowGen.useBlurExponentialShadowMap = true;
            shadowGen.bias = 0.01;
            shadowGen.darkness = 0.35;
        }
    }
    _syncNode() {
        if (!this._light) return;
        this._light.position.set(this.position.x, this.position.y, this.position.z);
        this._light.direction.set(-this.position.x, -this.position.y, -this.position.z);
        this._light.diffuse = hexColor(this.color);
        this._light.intensity = this.intensity * 1.25;
        this._light.setEnabled(this.visible);
        this._light.shadowEnabled = this.castShadow;
    }
}
class PointLight extends Light {
    constructor(color, intensity = 1, distance = 0) {
        super(color, intensity);
        this.distance = distance;
    }
    _attach(scene) {
        this._scene = scene;
        this._light = new (B().PointLight)(this.uuid, B().Vector3.Zero(), scene._babylon);
        this._node = this._light;
        this._syncNode();
    }
    _syncNode() {
        if (!this._light) return;
        this._light.position.set(this.position.x, this.position.y, this.position.z);
        this._light.diffuse = hexColor(this.color);
        this._light.intensity = this.intensity;
        this._light.range = this.distance || 20;
        this._light.setEnabled(this.visible);
    }
}

class FogExp2 {
    constructor(color, density) {
        this.color = new Color(color);
        this.density = density;
    }
}

class PerspectiveCamera extends Object3D {
    constructor(fov = 50, aspect = 1, near = 0.1, far = 200) {
        super();
        this.fov = fov;
        this.aspect = aspect;
        this.near = near;
        this.far = far;
        this.projectionMatrix = new Matrix4();
        this._viewOffset = null;
        this.updateProjectionMatrix();
    }
    updateProjectionMatrix() {
        if (this._viewOffset) {
            const { fullW, fullH, x, y, w, h } = this._viewOffset;
            const top0 = this.near * Math.tan((Math.PI / 180) * 0.5 * this.fov);
            const height0 = 2 * top0,
                width0 = this.aspect * height0;
            let left = -0.5 * width0,
                top = top0,
                width = width0,
                height = height0;
            left += (x * width) / w;
            top -= (y * height) / h;
            width *= fullW / w;
            height *= fullH / h;
            this.projectionMatrix.makePerspectiveOffCenter(left, left + width, top, top - height, this.near, this.far);
        } else this.projectionMatrix.makePerspective(this.fov, this.aspect, this.near, this.far);
        if (this._cam) {
            this._cam.fov = (this.fov * Math.PI) / 180;
            this._cam.minZ = this.near;
            this._cam.maxZ = this.far;
            if (this._viewOffset) this._cam.freezeProjectionMatrix(B().Matrix.FromArray(Array.from(this.projectionMatrix.elements)));
            else this._cam.unfreezeProjectionMatrix?.();
        }
    }
    setViewOffset(fullW, fullH, x, y, w, h) {
        this._viewOffset = { fullW, fullH, x, y, w, h };
        this.updateProjectionMatrix();
    }
    clearViewOffset() {
        this._viewOffset = null;
        this.updateProjectionMatrix();
    }
    lookAt(x, y, z) {
        super.lookAt(x, y, z);
        this.updateMatrixWorld();
        if (this._cam) {
            const t = x instanceof Vector3 ? x : new Vector3(x, y, z);
            this._cam.position.set(this.position.x, this.position.y, this.position.z);
            this._cam.setTarget(new (B().Vector3)(t.x, t.y, t.z));
        }
    }
    updateMatrixWorld(force) {
        this.updateProjectionMatrix();
        super.updateMatrixWorld(force);
    }
    _attach(scene) {
        this._scene = scene;
        this._cam = new (B().FreeCamera)(this.uuid, new (B().Vector3)(0, 2, 6), scene._babylon, false);
        this._cam.minZ = this.near;
        this._cam.maxZ = this.far;
        this._node = this._cam;
        scene._babylon.activeCamera = this._cam;
    }
    _syncNode() {
        super._syncNode();
        if (!this._cam) return;
        this._cam.position.set(this.position.x, this.position.y, this.position.z);
        this._cam.fov = (this.fov * Math.PI) / 180;
    }
}

class Scene extends Object3D {
    constructor() {
        super();
        this.background = new Color(0x000000);
        this.fog = null;
        this.environment = null;
        this._babylon = null;
    }
    _bind(engine) {
        this._babylon = new (B().Scene)(engine);
        this._babylon.useRightHandedSystem = true;
        this._babylon.skipPointerMovePicking = true;
        this._scene = this;
        for (const c of this.children) c._attach(this, null);
    }
    add(...objs) {
        super.add(...objs);
        if (this._babylon) for (const o of objs) o._attach(this, null);
        return this;
    }
    remove(o) {
        super.remove(o);
        o._disposeNode?.();
        return this;
    }
    _sync() {
        if (!this._babylon) return;
        const bg = this.background instanceof Color ? this.background : new Color(this.background);
        this._babylon.clearColor = new (B().Color4)(bg.r, bg.g, bg.b, 1);
        if (this.fog) {
            this._babylon.fogMode = B().Scene.FOGMODE_EXP2;
            this._babylon.fogDensity = this.fog.density;
            this._babylon.fogColor = hexColor(this.fog.color);
        } else this._babylon.fogMode = B().Scene.FOGMODE_NONE;
        this.updateMatrixWorld(true);
        this.traverse(o => o._syncNode?.());
    }
}

class WebGLRenderer {
    constructor({ canvas, antialias = true } = {}) {
        this.domElement = canvas;
        this.shadowMap = { enabled: true, type: 2 };
        this.toneMapping = 4;
        this.toneMappingExposure = 1;
        this.outputEncoding = 3001;
        this._pixelRatio = 1;
        const readPads = navigator.getGamepads?.bind(navigator);
        let hidePads = true;
        if (readPads) {
            navigator.getGamepads = () => {
                if (hidePads) return [];
                return Array.from(readPads() || [])
                    .filter(Boolean)
                    .map(pad => (typeof pad.id === 'string' ? pad : new Proxy(pad, { get: (t, k) => (k === 'id' ? 'Generic Pad' : t[k]) })));
            };
        }
        try {
            this._engine = new (B().Engine)(canvas, antialias, { preserveDrawingBuffer: true, stencil: true, powerPreference: 'high-performance' });
        } catch (e) {
            throw e;
        }
        activeEngine = this;
        this.bootScene = new (B().Scene)(this._engine);
        hidePads = false;
        this.bootScene.useRightHandedSystem = true;
        this.scene = null;
    }
    setPixelRatio(v) {
        this._pixelRatio = v;
        this._engine.setHardwareScalingLevel(1 / v);
    }
    setSize(w, h) {
        this.domElement.style.width = w + 'px';
        this.domElement.style.height = h + 'px';
        this._engine.setSize(w * this._pixelRatio, h * this._pixelRatio);
    }
    render(scene, camera) {
        if (!scene._babylon) scene._bind(this._engine);
        this.scene = scene._babylon;
        activeEngine.scene = scene._babylon;
        if (!camera._cam) camera._attach(scene);
        scene._babylon.activeCamera = camera._cam;
        camera._syncNode();
        scene._sync();
        scene._babylon.imageProcessingConfiguration.toneMappingEnabled = true;
        scene._babylon.imageProcessingConfiguration.toneMappingType = B().ImageProcessingConfiguration.TONEMAPPING_ACES;
        scene._babylon.imageProcessingConfiguration.exposure = this.toneMappingExposure;
        scene._babylon.imageProcessingConfiguration.contrast = 1.05;
        scene._babylon.render();
    }
    get info() {
        return {
            render: { calls: this._engine?._drawCalls?.current ?? this._engine?.drawCalls ?? 0 },
            memory: { geometries: this.scene?.meshes?.length ?? 0 }
        };
    }
    getContext() {
        return this._engine._gl;
    }
}

class PMREMGenerator {
    constructor() {}
    fromScene() {
        return { texture: { dispose() {} }, dispose() {} };
    }
    dispose() {}
}

export function installThree() {
    const THREE = {
        Scene,
        WebGLRenderer,
        PerspectiveCamera,
        Mesh,
        Group,
        Object3D,
        InstancedMesh,
        Points,
        BufferGeometry,
        BufferAttribute,
        BoxGeometry,
        CylinderGeometry,
        SphereGeometry,
        PlaneGeometry,
        ConeGeometry,
        CircleGeometry,
        RingGeometry,
        TorusGeometry,
        LatheGeometry,
        OctahedronGeometry,
        IcosahedronGeometry,
        DodecahedronGeometry,
        Shape,
        ShapeGeometry,
        ExtrudeGeometry,
        MeshStandardMaterial,
        MeshPhysicalMaterial,
        MeshLambertMaterial,
        MeshBasicMaterial,
        ShaderMaterial,
        PointsMaterial,
        CanvasTexture,
        HemisphereLight,
        DirectionalLight,
        PointLight,
        FogExp2,
        Vector2,
        Vector3,
        Quaternion,
        Euler,
        Matrix4,
        Color,
        PMREMGenerator,
        DoubleSide: 2,
        FrontSide: 0,
        BackSide: 1,
        AdditiveBlending: 2,
        RepeatWrapping: 1000,
        PCFSoftShadowMap: 2,
        ACESFilmicToneMapping: 4,
        sRGBEncoding: 3001
    };
    globalThis.THREE = THREE;
    return THREE;
}

installThree();
