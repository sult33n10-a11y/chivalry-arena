// Disconnect hold (specification 5.7): freeze, wait, then a bot takes the seat.
export const DROP_DETECT_MS = 6000;
export const DROP_HOLD_MS = 20000;

export const isBotId = id => typeof id === 'string' && id.startsWith('bot:');
export const botId = slot => 'bot:' + slot;

// A seat is gone only after the hold. During the hold the knight stays in the match, frozen.
export function dropState(seenAt, now, live) {
    if (!live) return now - seenAt > 3000 ? 'gone' : 'here';
    const age = now - seenAt;
    if (age <= DROP_DETECT_MS) return 'here';
    if (age <= DROP_HOLD_MS) return 'hold';
    return 'replace';
}
