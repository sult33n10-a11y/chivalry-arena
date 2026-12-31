// Specification 6.7. Visual only: nothing here changes health, damage, range or hit size.
export const CLOTHS = [
    ['blue', 'أزرق ملكي', 0x12348c],
    ['crimson', 'قرمزي', 0x9c1010],
    ['olive', 'زيتوني', 0x4b5a1e],
    ['gold', 'ذهبي', 0xb8862b],
    ['violet', 'بنفسجي', 0x4a2470],
    ['orange', 'برتقالي', 0xb4521a],
    ['teal', 'فيروزي', 0x14706e],
    ['ivory', 'عاجي', 0xd8cbb0],
    ['brown', 'بني', 0x4a2f1c],
    ['grey', 'رمادي', 0x5b6068],
    ['black', 'أسود', 0x17181b],
    ['rose', 'وردي داكن', 0x8e2f52]
].map(([id, name, color], i) => ({ id, name, color, price: i < 6 ? 0 : 100 }));
export const METALS = [
    ['steel', 'فولاذ', 0xb9c0c8, 0],
    ['iron', 'حديد داكن', 0x4d5258, 0],
    ['copper', 'نحاس', 0xb0643c, 200],
    ['bronze', 'برونز', 0x8c6a32, 200],
    ['goldm', 'ذهب', 0xd4af37, null] // لرتبة «لواء» فقط
].map(([id, name, color, price]) => ({ id, name, color, price }));

export const PIECES = ['helmet', 'plume', 'armor', 'cape', 'gloves', 'shieldFace', 'weaponLook', 'emblem'];

const S = (id, name, cloth, cloth2, metal, pieces, unlock) => ({ id, name, colors: { cloth, cloth2, metal }, pieces, unlock });
export const SKINS = [
    S('recruit', 'المجند', 'brown', 'ivory', 'steel', { helmet: 'open', plume: 'none', cape: 'none' }, {}),
    S('guard', 'الحارس الأزرق', 'blue', 'grey', 'steel', { helmet: 'great', plume: 'short', cape: 'short' }, {}),
    S('arena', 'فارس الساحة', 'crimson', 'gold', 'steel', { helmet: 'great', plume: 'tall', cape: 'long' }, { price: 300 }),
    S('desert', 'حارس الصحراء', 'ivory', 'brown', 'bronze', { helmet: 'turban', plume: 'none', cape: 'long' }, { price: 500 }),
    S('forest', 'صياد الغابة', 'olive', 'brown', 'iron', { helmet: 'hood', plume: 'none', cape: 'leaf' }, { price: 500 }),
    S('lava', 'ابن الحمم', 'black', 'orange', 'iron', { helmet: 'great', plume: 'none', cape: 'none', armor: 'cracked' }, { price: 600 }),
    S('city', 'حارس المدينة', 'grey', 'ivory', 'copper', { helmet: 'open', plume: 'short', cape: 'short', armor: 'checks' }, { price: 500 }),
    S('falcon', 'الصقر', 'ivory', 'gold', 'steel', { helmet: 'wings', plume: 'none', cape: 'long' }, { price: 800 }),
    S('night', 'فارس الليل', 'black', 'violet', 'iron', { helmet: 'closed', plume: 'short', cape: 'long' }, { price: 800 }),
    S('iron', 'الدرع الحديدي', 'grey', 'black', 'iron', { helmet: 'closed', plume: 'none', cape: 'none', armor: 'heavy' }, { price: 700 }),
    S('duelist', 'المبارز', 'teal', 'black', 'steel', { helmet: 'open', plume: 'tall', cape: 'none', gloves: 'long' }, { price: 700 }),
    S('general', 'اللواء', 'gold', 'crimson', 'goldm', { helmet: 'wings', plume: 'tall', cape: 'long', emblem: 'banner' }, { rank: 15 })
];
export const skinById = id => SKINS.find(s => s.id === id) || SKINS[1];
// Rank reward pieces. Cosmetic only, shown once the rank is reached.
export const RANK_PIECES = [
    { id: 'cape-major', rank: 11, name: 'عباءة الرائد' },
    { id: 'helmet-colonel', rank: 12, name: 'خوذة المقدم' },
    { id: 'banner', rank: 13, name: 'راية العقيد' },
    { id: 'shield-brigadier', rank: 14, name: 'ترس العميد' }
];

// Does the profile own this item? Prices are checked against what was bought.
export function owns(profile, kind, id) {
    if (kind === 'skin') {
        const s = SKINS.find(x => x.id === id);
        if (!s) return false;
        const u = s.unlock;
        if (u.rank) return profile.rank >= u.rank;
        if (u.price) return profile.bought.includes('skin:' + id) || (profile.kept || []).includes(id);
        return true;
    }
    const item = (kind === 'cloth' ? CLOTHS : METALS).find(x => x.id === id);
    if (!item) return false;
    if (item.price === null) return profile.rank >= 15;
    return !item.price || profile.bought.includes(kind + ':' + id);
}
// Incoming online look. Unknown ids and rank-locked items the claimed rank cannot hold are dropped.
export function cleanLookPacket(a) {
    if (!Array.isArray(a)) return null;
    const weapon = typeof a[0] === 'string' ? a[0] : 'longsword';
    const shield = typeof a[1] === 'string' ? a[1] : 'none';
    const rank = Number.isInteger(a[6]) ? Math.min(15, Math.max(1, a[6])) : 1;
    let skin = SKINS.some(s => s.id === a[2]) ? a[2] : 'guard';
    const need = SKINS.find(s => s.id === skin)?.unlock.rank;
    if (need && rank < need) skin = 'guard';
    const cloth = CLOTHS.some(c => c.id === a[3]) ? a[3] : null;
    const cloth2 = CLOTHS.some(c => c.id === a[4]) ? a[4] : null;
    let metal = METALS.some(m => m.id === a[5]) ? a[5] : null;
    if (metal === 'goldm' && rank < 15) metal = null;
    return { weapon, shield, skin, cloth, cloth2, metal, rank };
}
export const priceOf = (kind, id) =>
    (kind === 'skin' ? SKINS.find(s => s.id === id)?.unlock.price : (kind === 'cloth' ? CLOTHS : METALS).find(x => x.id === id)?.price) || 0;
