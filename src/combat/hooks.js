// Combat talks to the rest of the game only through these hooks.
const listeners = new Map();
export function on(type, fn) {
    const list = listeners.get(type) || [];
    list.push(fn);
    listeners.set(type, list);
}
export function emit(type, data) {
    for (const fn of listeners.get(type) || []) fn(data);
}
export const world = {
    height: () => 0,
    pillars: [],
    blocks: [],
    map: 'arena',
    inStream: () => false,
    streamSpeed: 1
};
