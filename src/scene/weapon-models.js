// Original weapon and shield shapes built from primitives. Grip at the origin, blade or head along +y.
import { GEO, brass, darkSteel, leather, steel } from './knight-assets.js';
import { woodTex } from './textures.js';

export let wood;
const cache = new Map();
const geo = (key, make) => cache.get(key) || cache.set(key, make()).get(key);

const flat = (key, points, depth = 0.016) =>
    geo(key, () => {
        const s = new THREE.Shape();
        points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
        s.closePath();
        return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
    });
const rod = (key, radius, from, to) => geo(key, () => new THREE.CylinderGeometry(radius, radius, to - from, 8).translate(0, (from + to) / 2, 0));

// `reach` is the far end of the swing trail; `grip` is how far below the main hand the second hand goes
export const MODELS = {
    longsword: { reach: 1.1, grip: 0.13 },
    sword: { reach: 0.88, grip: 0.13 },
    falchion: { reach: 0.9, grip: 0.13 },
    axe: { reach: 1.05, grip: 0.24 },
    spear: { reach: 1.55, grip: 0.34 },
    mace: { reach: 0.82, grip: 0.13 },
    dagger: { reach: 0.55, grip: 0.1 },
    maul: { reach: 1.05, grip: 0.26 },
    greatsword: { reach: 1.38, grip: 0.16 },
    halberd: { reach: 1.5, grip: 0.34 }
};

export function buildWeapon(id, group, bladeMat) {
    const add = (g, m, x = 0, y = 0) => {
        const mesh = new THREE.Mesh(g, m);
        mesh.position.set(x, y, 0);
        mesh.castShadow = true;
        group.add(mesh);
        return mesh;
    };
    const handle = (from, to, pommel = true) => {
        add(rod(id + 'haft', 0.024, from, to), leather);
        if (pommel) add(rod(id + 'cap', 0.034, from - 0.05, from), bladeMat);
    };
    const sword = (length, width) => {
        add(GEO.blade, bladeMat).scale.set(width, length, 1);
        add(GEO.fuller, bladeMat).scale.set(1, length, 1);
        add(GEO.guard, bladeMat).scale.set(width, 1, 1);
        add(GEO.grip, leather);
        add(GEO.pommel, bladeMat);
    };
    if (id === 'longsword') sword(1, 1);
    else if (id === 'sword') sword(0.74, 1.05);
    else if (id === 'greatsword') sword(1.26, 1.3);
    else if (id === 'dagger') sword(0.42, 0.85);
    else if (id === 'falchion') {
        add(
            flat('falchion', [
                [-0.035, 0.09],
                [0.04, 0.09],
                [0.06, 0.55],
                [0.12, 0.82],
                [0.02, 1.0],
                [-0.035, 0.7]
            ]),
            bladeMat
        );
        add(GEO.guard, brass).scale.set(0.6, 1, 1);
        add(GEO.grip, leather);
        add(GEO.pommel, brass);
    } else if (id === 'axe') {
        handle(-0.3, 1.0);
        add(
            flat(
                'axe',
                [
                    [0, 0.72],
                    [0.24, 0.62],
                    [0.3, 0.86],
                    [0.24, 1.08],
                    [0, 0.96]
                ],
                0.03
            ),
            bladeMat
        );
        add(rod('axeband', 0.038, 0.72, 0.96), darkSteel);
    } else if (id === 'mace') {
        handle(-0.2, 0.62);
        add(
            geo('macehead', () => new THREE.SphereGeometry(0.085, 10, 8)),
            darkSteel,
            0,
            0.72
        );
        const flange = flat(
            'flange',
            [
                [0, -0.11],
                [0.14, 0],
                [0, 0.11]
            ],
            0.022
        );
        for (let i = 0; i < 6; i++) add(flange, bladeMat, 0, 0.72).rotation.y = (i * Math.PI) / 3;
    } else if (id === 'maul') {
        handle(-0.34, 0.98);
        add(
            geo('maulhead', () => new THREE.BoxGeometry(0.26, 0.17, 0.15)),
            darkSteel,
            0.02,
            0.98
        );
        add(
            geo('maulspike', () => new THREE.ConeGeometry(0.055, 0.2, 8).rotateZ(Math.PI / 2)),
            bladeMat,
            -0.2,
            0.98
        );
    } else {
        // spear and halberd
        handle(-0.6, 1.28);
        add(
            flat(id === 'spear' ? 'speartip' : 'halberdtip', [
                [-0.02, 1.26],
                [-0.07, 1.36],
                [0, 1.62],
                [0.07, 1.36],
                [0.02, 1.26]
            ]),
            bladeMat
        );
        if (id === 'halberd') {
            add(
                flat(
                    'halberdblade',
                    [
                        [0, 0.98],
                        [0.22, 0.9],
                        [0.25, 1.2],
                        [0, 1.24]
                    ],
                    0.024
                ),
                bladeMat
            );
            add(
                flat('halberdhook', [
                    [0, 1.04],
                    [-0.18, 1.0],
                    [-0.06, 1.14],
                    [0, 1.18]
                ]),
                steel
            );
        }
    }
}

export function buildShield(id, cloth) {
    wood ||= new THREE.MeshStandardMaterial({ color: 0x4a3422, map: woodTex.map, normalMap: woodTex.normalMap, roughness: 0.84, metalness: 0.03 });
    const group = new THREE.Group();
    const add = (g, m, z = 0) => {
        const mesh = new THREE.Mesh(g, m);
        mesh.position.z = z;
        mesh.castShadow = true;
        group.add(mesh);
        return mesh;
    };
    if (id === 'small') {
        add(
            geo('small', () => new THREE.CylinderGeometry(0.21, 0.21, 0.045, 20).rotateX(Math.PI / 2)),
            wood
        );
        add(
            geo('smallrim', () => new THREE.TorusGeometry(0.21, 0.022, 8, 28)),
            steel
        );
        add(
            geo('boss', () => new THREE.SphereGeometry(0.06, 10, 8).scale(1, 1, 0.6)),
            brass,
            0.035
        );
    } else {
        const large = id === 'large';
        const outline = large
            ? [
                  [-0.25, -0.46],
                  [0.25, -0.46],
                  [0.27, 0.34],
                  [0, 0.4],
                  [-0.27, 0.34]
              ]
            : [
                  [0, -0.42],
                  [0.2, -0.14],
                  [0.23, 0.14],
                  [0.14, 0.3],
                  [-0.14, 0.3],
                  [-0.23, 0.14],
                  [-0.2, -0.14]
              ];
        add(flat(id + 'rim', outline, 0.03), steel);
        add(flat(id + 'face', outline, 0.03), cloth, 0.012).scale.set(0.88, 0.9, 1);
        add(
            geo('boss', () => new THREE.SphereGeometry(0.06, 10, 8).scale(1, 1, 0.6)),
            brass,
            0.035
        );
    }
    return group;
}
