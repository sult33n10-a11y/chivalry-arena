// Every number the owner may retune lives here.
export const TUNE = {
    parryPass: 0.1,
    maulHeavyPass: 0.2,
    riposte: 1.15,
    lowHp: 10,
    lowHpDamage: 1.2,
    desertWalk: 0.86,
    desertShield: { none: 1, small: 0.97, medium: 0.93, large: 0.88 },
    desertHands: { 1: 1, 2: 0.94 },
    logDown: 0.8,
    mudStop: 0.7,
    heatDps: 1.2,
    heatFloor: 25,
    fleeTime: 2.2,
    blockHold: 2.4,
    throwCool: 4,
    logs: [
        { x: 2.4, z: 1.6, r: 0.7 },
        { x: -2.4, z: -1.6, r: 0.7 }
    ],
    mud: [
        { x: -3.2, z: 2.2, r: 1.1 },
        { x: 3.2, z: -2.2, r: 1.1 }
    ]
};

export const lightKnight = loadout => (loadout.shield === 'none' || loadout.shield === 'small') && loadout.weapon !== 'maul' && loadout.weapon !== 'greatsword';
