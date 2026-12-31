import { DIFF } from '../ai/ai.js';
import { G } from '../core/shared.js';
import { store } from '../core/storage.js';
import { FFA_N } from '../scene/knight-assets.js';

export let isFFA, capOf, WINS, shake;

export function setup1() {
        isFFA = () => G.mode === 3;
        capOf = m => m === 3 ? FFA_N : m * 2;
}

export function setup2() {
        G.player = null;
        G.ally = null;
        G.demo = true;
        G.mode = 1;
        G.phase = 'fight';
        G.phaseT = 0;
        G.paused = false;
        G.difficulty = DIFF[store.get('difficulty', '')] ? store.get('difficulty', '') : 'normal';
        G.round = 1;
        G.scoreBlue = 0;
        G.scoreRed = 0;
        G.scores = [0, 0, 0, 0, 0];
        G.timer = 120;
        G.clock = 0;
        G.hitStop = 0;
        G.slowMo = 0;
        G.shakeAmt = 0;
        G.blurKick = 0;
        G.fxScale = 1;
        WINS = 2;
        shake = n => { G.shakeAmt = Math.max(G.shakeAmt, n); };

        G.flashTimer = 0;
}
