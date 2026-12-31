// Cosmetics (specification 6.7): colours and pieces only. Nothing here changes size, reach or hit size.
import { CLOTHS, METALS, skinById } from '../data/cosmetics.js';
import { TEAM, brass, capeMat, cloth, leather, slit, steel } from './knight-assets.js';

const cloths = new Map(),
    metals = new Map(),
    extra = new Map();
const clothOf = id => {
    const c = CLOTHS.find(x => x.id === id);
    if (!c) return null;
    return cloths.get(id) || cloths.set(id, cloth(c.color, 0x111111)).get(id);
};
const metalOf = id => {
    const m = METALS.find(x => x.id === id);
    if (!m || id === 'steel') return steel;
    if (!metals.has(id)) {
        const mat = steel.clone();
        mat.color.setHex(m.color);
        metals.set(id, mat);
    }
    return metals.get(id);
};
const shape = (key, make) => extra.get(key) || extra.set(key, make()).get(key);

function helmetPiece(type, mats) {
    const g = new THREE.Group();
    const add = (geo, mat, x = 0, y = 0, z = 0) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        g.add(m);
        return m;
    };
    if (type === 'closed')
        add(
            shape('plate', () => new THREE.BoxGeometry(0.22, 0.17, 0.03)),
            mats.metal,
            0,
            0.14,
            0.155
        );
    if (type === 'turban') {
        const ring = shape('turban', () => new THREE.TorusGeometry(0.135, 0.055, 8, 20).rotateX(Math.PI / 2));
        add(ring, mats.primary, 0, 0.27);
        add(ring, mats.secondary, 0, 0.32).scale.setScalar(0.8);
    }
    if (type === 'hood')
        add(
            shape('hood', () => new THREE.SphereGeometry(0.19, 14, 8, Math.PI * 0.8, Math.PI * 1.4, 0, Math.PI * 0.65).translate(0, 0.19, 0)),
            mats.primary
        );
    if (type === 'wings')
        for (const s of [-1, 1]) {
            const wing = add(
                shape('wing', () => {
                    const f = new THREE.Shape();
                    f.moveTo(0, 0);
                    f.lineTo(0.2, 0.2);
                    f.lineTo(0.12, 0.2);
                    f.lineTo(0.16, 0.28);
                    f.lineTo(0.02, 0.14);
                    f.closePath();
                    return new THREE.ExtrudeGeometry(f, { depth: 0.012, bevelEnabled: false });
                }),
                brass,
                s * 0.13,
                0.2
            );
            wing.scale.x = s;
        }
    return g;
}

export function lookParts(k) {
    const metalMeshes = [];
    k.torso.traverse(o => o.material === steel && metalMeshes.push(o));
    k.fall.traverse(o => o.material === steel && !metalMeshes.includes(o) && metalMeshes.push(o));
    return metalMeshes;
}
// `clearTeams` shows every opponent in one colour on this screen only.
export function applyLook(k, look, { ffa = false, clearTeams = false, opponent = false } = {}) {
    const key = JSON.stringify([look, ffa, clearTeams, opponent]);
    if (key === k.lookKey) return;
    k.lookKey = key;
    const team = TEAM[clearTeams && opponent ? 'red' : k.team] || TEAM.blue,
        skin = look && skinById(look.skin),
        own = !!look && !(clearTeams && opponent),
        pieces = own ? skin.pieces : {};
    const primary = (own && clothOf(look.cloth || skin.colors.cloth)) || (k.slot === 0 ? team.main : team.alt),
        secondary = (own && clothOf(look.cloth2 || skin.colors.cloth2)) || (k.slot === 0 ? team.alt : team.main),
        metal = own ? metalOf(look.metal || skin.colors.metal) : steel,
        // outside free-for-all the cape, plume and shoulder bands always carry the team colour
        flag = ffa && own ? primary : k.slot === 0 ? team.main : team.alt;
    for (const m of k.metalMeshes) m.material = metal;
    for (const m of [k.skirt, ...k.tabards]) m.material = primary;
    for (const m of k.emblems) m.material = secondary;
    for (const m of k.bands) m.material = flag;
    k.plume.children[0].material = flag;
    k.cape.material = capeMat(flag);
    k.cape.visible = pieces.cape !== 'none';
    k.cape.scale.y = pieces.cape === 'short' ? 0.65 : 1;
    k.plume.visible = !own || pieces.plume !== 'none';
    k.plume.scale.setScalar(pieces.plume === 'tall' ? 1.35 : pieces.plume === 'short' ? 0.75 : 1);
    for (const m of k.visor) m.visible = !['open', 'turban', 'hood'].includes(pieces.helmet);
    if (k.helmetExtra) k.head.remove(k.helmetExtra);
    k.helmetExtra = helmetPiece(pieces.helmet, { primary, secondary, metal });
    k.head.add(k.helmetExtra);
    for (const a of k.arms) a.pad.scale.setScalar(pieces.armor === 'heavy' ? 1.18 : 1);
    for (const a of k.arms) a.hand.children[0].material = pieces.gloves === 'long' ? leather : metal;
    k.visorSlitMesh.material =
        pieces.armor === 'cracked' ? extra.get('glow') || extra.set('glow', new THREE.MeshBasicMaterial({ color: 0x7a2a08 })).get('glow') : slit;
    if (k.checkPlate) k.torso.remove(k.checkPlate);
    k.checkPlate = null;
    if (pieces.armor === 'checks') {
        k.checkPlate = new THREE.Mesh(
            shape('checks', () => new THREE.BoxGeometry(0.42, 0.28, 0.04)),
            secondary
        );
        k.checkPlate.position.set(0, 0.18, 0.2);
        k.torso.add(k.checkPlate);
    }
}
// High-rank reward pieces, drawn on top of the chosen skin.
export function applyRankPieces(k, rank = 0) {
    if (k.rankBits) k.torso.remove(k.rankBits);
    k.rankBits = new THREE.Group();
    k.torso.add(k.rankBits);
    if (rank >= 11) k.cape.scale.y = Math.max(k.cape.scale.y, 1.15);
    if (rank >= 12) {
        const crest = new THREE.Mesh(
            shape('colonel', () => new THREE.BoxGeometry(0.04, 0.16, 0.12)),
            brass
        );
        crest.position.set(0, 0.42, 0);
        k.rankBits.add(crest);
    }
    if (rank >= 13) {
        const flag = new THREE.Mesh(
            shape('banner', () => new THREE.PlaneGeometry(0.28, 0.18)),
            k.bands[0].material
        );
        flag.position.set(-0.28, 0.35, -0.18);
        k.rankBits.add(flag);
    }
    if (rank >= 14 && k.shield) {
        const rim = new THREE.Mesh(
            shape('brig', () => new THREE.TorusGeometry(0.28, 0.018, 6, 16)),
            brass
        );
        rim.position.copy(k.shield.position);
        k.rankBits.add(rim);
    }
}
