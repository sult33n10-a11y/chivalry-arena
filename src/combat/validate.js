// What the victim's device refuses from another player (specification 8.3). Pure, so it can be tested.
// Walk is 3.7 m/s, a dodge peaks at 9.5. The 1.3 factor and the extra metres leave room for latency.
export const LIMITS = { rangeMargin: 0.6, minGap: 300, maxPower: 2.36, maxSpeed: 9.5, speedFactor: 1.3, speedSlack: 1.2 };

export function rejectAttempt({ distance, range, now, last }) {
    if (distance > range + LIMITS.rangeMargin) return 'range';
    if (last !== undefined && now - last < LIMITS.minGap) return 'rate';
    return null;
}

// `dt` is seconds since the last accepted position. A jump faster than a dodge, with margin, is refused.
export function rejectSpeed({ dist, dt }) {
    if (!(dt > 0) || !Number.isFinite(dist)) return null;
    const allowed = LIMITS.maxSpeed * LIMITS.speedFactor + LIMITS.speedSlack / Math.max(dt, 0.04);
    return dist / dt > allowed ? 'speed' : null;
}
