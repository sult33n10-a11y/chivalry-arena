// What the victim's device refuses from another player (specification 8.3). Pure, so it can be tested.
export const LIMITS = { rangeMargin: 0.6, minGap: 300, maxPower: 2.36 };

export function rejectAttempt({ distance, range, now, last }) {
    if (distance > range + LIMITS.rangeMargin) return 'range';
    if (last !== undefined && now - last < LIMITS.minGap) return 'rate';
    return null;
}
