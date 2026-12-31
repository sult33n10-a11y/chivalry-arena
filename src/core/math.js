
export let clamp, lerp, rand, easeOut, angDiff;

export function setup1() {
        clamp = (v, a, b) => Math.max(a, Math.min(b, v));
        lerp = (a, b, k) => a + (b - a) * k;
        rand = (a, b) => a + Math.random() * (b - a);
        easeOut = k => 1 - (1 - k) * (1 - k);
        angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
}
