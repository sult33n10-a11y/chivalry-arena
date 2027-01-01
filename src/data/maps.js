// The five maps (specification 7.1). Pure data: no Three.js. Obstacles are symmetric under a 180° turn.
const pair = (x, z, o) => [
    { x, z, ...o },
    { x: -x, z: -z, ...o }
];
export const MAPS = {
    arena: {
        name: 'الساحة',
        line: 'كولوسيوم مهدّم وغروب ومشاعل وجمهور',
        ground: 0x6a5640,
        floor: 'dirt',
        bumps: 0.22,
        sky: { zenith: [0.16, 0.2, 0.28], horizon: [0.58, 0.42, 0.28] },
        fog: { color: 0x4a3e32, density: 0.016 },
        sun: { color: 0xffd0a0, power: 1.72 },
        hemi: { sky: 0xd4c4aa, ground: 0x3a3024, power: 0.58 },
        fill: 0x7e8b9a,
        obstacles: pair(6.2, 0, { kind: 'pillar', r: 0.68 }),
        special: null,
        ambient: 'crowd'
    },
    forest: {
        name: 'الغابة',
        line: 'جدول في الوسط يبطئ الحركة',
        ground: 0x3e4a32,
        floor: 'grass',
        bumps: 0.3,
        sky: { zenith: [0.22, 0.28, 0.32], horizon: [0.42, 0.48, 0.38] },
        fog: { color: 0x5a6650, density: 0.018 },
        sun: { color: 0xe8dcc0, power: 1.38 },
        hemi: { sky: 0xc8d0c0, ground: 0x2c3824, power: 0.62 },
        fill: 0x7a8a78,
        obstacles: [...pair(5, 3.5, { kind: 'trunk', r: 0.6 }), ...pair(7.5, -4, { kind: 'trunk', r: 0.6 })],
        special: { type: 'stream', half: 0.9, speed: 0.8 },
        ambient: 'birds'
    },
    desert: {
        name: 'الصحراء',
        line: 'هبّة رمل كل 35 ثانية تحجب الرؤية',
        ground: 0xa88858,
        floor: 'sand',
        bumps: 0.4,
        sky: { zenith: [0.28, 0.38, 0.52], horizon: [0.72, 0.58, 0.4] },
        fog: { color: 0xc4a878, density: 0.009 },
        sun: { color: 0xffd4a0, power: 1.62 },
        hemi: { sky: 0xe4d4b4, ground: 0x6a5438, power: 0.55 },
        fill: 0x9aa4b0,
        obstacles: [...pair(6, 2.5, { kind: 'column', r: 0.65 }), ...pair(-4, 7, { kind: 'column', r: 0.65 })],
        special: { type: 'gust', every: 35, lasts: 4, warn: 1.5, density: 0.11 },
        ambient: 'wind'
    },
    volcano: {
        name: 'البركان',
        line: 'حافة حمم تحرق من يقف عليها',
        ground: 0x2c2624,
        floor: 'ash',
        bumps: 0.26,
        sky: { zenith: [0.08, 0.06, 0.07], horizon: [0.38, 0.16, 0.1] },
        fog: { color: 0x3a221c, density: 0.013 },
        sun: { color: 0xe0a080, power: 1.22 },
        hemi: { sky: 0xd09070, ground: 0x2a1c18, power: 0.55 },
        fill: 0x6a5048,
        obstacles: pair(6.5, 3, { kind: 'basalt', r: 0.8 }),
        special: { type: 'lava', inner: 10.6, dps: 4, grace: 1 },
        ambient: 'lava'
    },
    city: {
        name: 'المدينة',
        line: 'سوق قديم وبراميل تنكسر',
        ground: 0x5c5348,
        floor: 'cobble',
        bumps: 0.08,
        sky: { zenith: [0.1, 0.12, 0.2], horizon: [0.42, 0.3, 0.26] },
        fog: { color: 0x3e3638, density: 0.011 },
        sun: { color: 0xe8b888, power: 1.38 },
        hemi: { sky: 0xc4bcc8, ground: 0x3a322c, power: 0.58 },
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
