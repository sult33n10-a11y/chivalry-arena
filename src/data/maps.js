// The five maps (specification 7.1). Pure data: no Three.js. Obstacles are symmetric under a 180° turn.
const pair = (x, z, o) => [
    { x, z, ...o },
    { x: -x, z: -z, ...o }
];
export const MAPS = {
    arena: {
        name: 'الساحة',
        line: 'حلبة مبارزة داخل حصن ملكي، أعلام ومشاعل ومدرجات',
        ground: 0xc4b08e,
        floor: 'sand',
        bumps: 0.22,
        sky: { zenith: [0.16, 0.18, 0.28], horizon: [0.78, 0.5, 0.26] },
        fog: { color: 0x6a5340, density: 0.028 },
        sun: { color: 0xffc078, power: 1.78 },
        hemi: { sky: 0xd0c0a4, ground: 0x3a3024, power: 0.52 },
        fill: 0x7e8b9a,
        obstacles: pair(6.2, 0, { kind: 'pillar', r: 0.68 }),
        special: null,
        ambient: 'crowd'
    },
    forest: {
        name: 'الغابة',
        line: 'أشجار كثيفة وأطلال قديمة وضوء بين الأغصان',
        ground: 0x5c6848,
        floor: 'grass',
        bumps: 0.34,
        sky: { zenith: [0.1, 0.16, 0.18], horizon: [0.42, 0.4, 0.24] },
        fog: { color: 0x334032, density: 0.022 },
        sun: { color: 0xf2d8a0, power: 1.82 },
        hemi: { sky: 0xb8c4a8, ground: 0x1c2816, power: 0.42 },
        fill: 0x7a8a78,
        obstacles: [...pair(5, 3.5, { kind: 'trunk', r: 0.6 }), ...pair(7.5, -4, { kind: 'trunk', r: 0.6 })],
        special: { type: 'stream', half: 0.9, speed: 0.8 },
        ambient: 'birds'
    },
    desert: {
        name: 'الصحراء',
        line: 'كثبان وصخور وحصون بعيدة وغبار تحركه الرياح',
        ground: 0xe0c8a0,
        floor: 'sand',
        bumps: 0.46,
        sky: { zenith: [0.24, 0.34, 0.48], horizon: [0.7, 0.5, 0.28] },
        fog: { color: 0x9a7a52, density: 0.014 },
        sun: { color: 0xffd090, power: 1.58 },
        hemi: { sky: 0xdcc8a4, ground: 0x5a442c, power: 0.5 },
        fill: 0x9aa4b0,
        obstacles: [...pair(6, 2.5, { kind: 'column', r: 0.65 }), ...pair(-4, 7, { kind: 'column', r: 0.65 })],
        special: { type: 'gust', every: 35, lasts: 4, warn: 1.5, density: 0.11 },
        ambient: 'wind'
    },
    volcano: {
        name: 'البركان',
        line: 'صخور داكنة وحمم متوهجة ودخان وإضاءة نارية',
        ground: 0x5a4a46,
        floor: 'ash',
        bumps: 0.26,
        sky: { zenith: [0.1, 0.06, 0.06], horizon: [0.48, 0.18, 0.08] },
        fog: { color: 0x321814, density: 0.018 },
        sun: { color: 0xff8a48, power: 1.48 },
        hemi: { sky: 0xd09068, ground: 0x241410, power: 0.5 },
        fill: 0x6a5048,
        obstacles: pair(6.5, 3, { kind: 'basalt', r: 0.8 }),
        special: { type: 'lava', inner: 10.6, dps: 4, grace: 1 },
        ambient: 'lava'
    },
    city: {
        name: 'المدينة',
        line: 'مدينة حجرية من العصور الوسطى، مبانٍ وأبراج ورايات',
        ground: 0xb0a89c,
        floor: 'cobble',
        bumps: 0.1,
        sky: { zenith: [0.1, 0.12, 0.18], horizon: [0.42, 0.28, 0.2] },
        fog: { color: 0x3a3230, density: 0.016 },
        sun: { color: 0xe8b888, power: 1.68 },
        hemi: { sky: 0xd0c8c4, ground: 0x3a322c, power: 0.66 },
        fill: 0x808898,
        obstacles: pair(6.5, 2, { kind: 'cart', r: 0.85 }),
        special: { type: 'barrels', spots: pair(3.2, -0.4, {}).concat(pair(8, -5, {})) },
        ambient: 'market'
    }
};
export const MAP_IDS = Object.keys(MAPS);
export const mapId = id => (Object.hasOwn(MAPS, id) ? id : 'arena');

export const inStream = (id, z) => MAPS[id].special?.type === 'stream' && Math.abs(z) < MAPS[id].special.half;
// Time since the round began -> the gust's phase. It follows the host's round timer, so all devices agree.
export function gustAt(special, t) {
    const at = t % special.every,
        start = special.every - special.lasts;
    if (t < start) return at >= start - special.warn && at < start ? 'warn' : 'calm';
    return at >= start ? 'blow' : at >= start - special.warn ? 'warn' : 'calm';
}
// Free-for-all starts on a circle, turned so that nobody starts on top of an obstacle.
export function ffaSpawns(id, count) {
    let best = null,
        room = -1;
    for (const radius of [6.5, 5, 8.2])
        for (let step = 0; step < 90; step++) {
            const points = Array.from({ length: count }, (_, i) => {
                const a = (i / count) * Math.PI * 2 + (step / 90) * Math.PI * 2;
                return { x: Math.cos(a) * radius, z: Math.sin(a) * radius };
            });
            const free = Math.min(...points.flatMap(p => MAPS[id].obstacles.map(o => Math.hypot(p.x - o.x, p.z - o.z) - o.r)));
            if (free >= 1.3) return points;
            if (free > room) [room, best] = [free, points];
        }
    return best;
}
