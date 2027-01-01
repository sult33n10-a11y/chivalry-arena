// Phone vibration. iOS Safari has no vibrate API, so a missing API is ignored.
import { G } from './shared.js';
import { TUNE } from '../data/tune.js';

export function buzz(kind) {
    if (G.hapticsOn === false) return;
    const nav = globalThis.navigator;
    if (!nav || typeof nav.vibrate !== 'function') return;
    const pattern = TUNE.haptics[kind];
    if (!pattern) return;
    try {
        nav.vibrate(pattern);
    } catch {
        /* unsupported browsers must not throw */
    }
}
