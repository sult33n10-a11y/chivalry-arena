// The five maps (specification 7.1). Pure data: no Three.js. Obstacles are symmetric under a 180° turn.
const pair = (x, z, o) => [
    { x, z, ...o },
    { x: -x, z: -z, ...o }
];
export const MAPS = {
    arena: {
        name: 'الساحة',
        line: 'غروب دافئ ومشاعل وجمهور',
        ground: 0x9a7450,
        bumps: 0.22,
        sky: { zenith: [0.1, 0.16, 0.32], horizon: [0.8, 0.52, 0.27] },
        fog: { color: 0x2a2018, density: 0.019 },
        sun: { color: 0xffe2b0, power: 1.12 },
        hemi: { sky: 0xffe2b6, ground: 0x403124, power: 0.44 },
        obstacles: pair(6.2, 0, { kind: 'pillar', r: 0.68 }),
        special: null,
        ambient: 'crowd'
    },
    forest: {
        name: 'الغابة',
        line: 'جدول في الوسط يبطئ الحركة',
        ground: 0x56633a,
        bumps: 0.3,
        sky: { zenith: [0.2, 0.34, 0.45], horizon: [0.6, 0.68, 0.52] },
        fog: { color: 0x7d8c6a, density: 0.022 },
        sun: { color: 0xfff1cc, power: 1.0 },
        hemi: { sky: 0xd8f0c8, ground: 0x2c3a20, power: 0.55 },
        obstacles: [...pair(5, 3.5, { kind: 'trunk', r: 0.6 }), ...pair(7.5, -4, { kind: 'trunk', r: 0.6 })],
        special: { type: 'stream', half: 0.9, speed: 0.8 },
        ambient: 'birds'
    },
    desert: {
        name: 'الصحراء',
        line: 'هبّة رمل كل 35 ثانية تحجب الرؤية',
        ground: 0xc9a266,
        bumps: 0.4,
        sky: { zenith: [0.24, 0.4, 0.66], horizon: [0.95, 0.74, 0.46] },
        fog: { color: 0xd4a86a, density: 0.009 },
        sun: { color: 0xffd9a0, power: 1.15 },
        hemi: { sky: 0xffe8c0, ground: 0x6a5030, power: 0.45 },
        obstacles: [...pair(6, 2.5, { kind: 'column', r: 0.65 }), ...pair(-4, 7, { kind: 'column', r: 0.65 })],
        special: { type: 'gust', every: 35, lasts: 4, warn: 1.5, density: 0.11 },
        ambient: 'wind'
    },
    volcano: {
        name: 'البركان',
        line: 'حافة حمم تحرق من يقف عليها',
        ground: 0x3a302c,
        bumps: 0.26,
        sky: { zenith: [0.08, 0.05, 0.08], horizon: [0.55, 0.18, 0.07] },
        fog: { color: 0x3a1a10, density: 0.014 },
        sun: { color: 0xffb080, power: 1.05 },
        hemi: { sky: 0xffa070, ground: 0x241410, power: 0.55 },
        obstacles: pair(6.5, 3, { kind: 'basalt', r: 0.8 }),
        special: { type: 'lava', inner: 10.6, dps: 4, grace: 1 },
        ambient: 'lava'
    },
    city: {
        name: 'المدينة',
        line: 'سوق قديم وبراميل تنكسر',
        ground: 0x7a6a58,
        bumps: 0.08,
        sky: { zenith: [0.07, 0.09, 0.22], horizon: [0.5, 0.32, 0.3] },
        fog: { color: 0x3c3040, density: 0.012 },
        sun: { color: 0xffc090, power: 0.95 },
        hemi: { sky: 0xc8c0ff, ground: 0x40302a, power: 0.55 },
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
