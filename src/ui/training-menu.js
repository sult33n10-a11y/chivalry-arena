import { $, store } from '../core/storage.js';
import { startTraining, stopTraining } from '../match/training.js';
import { leaveRoom } from '../net/lobby.js';
import { net } from '../net/common.js';
import { leaveToMain } from '../net/sync.js';

export function setup1() {
    const go = () => {
        if (net.room) leaveRoom();
        startTraining();
    };
    $('btn-training').addEventListener('click', go);
    $('train-yes').addEventListener('click', go);
    $('train-skip').addEventListener('click', () => {
        store.set('training-offered', '1');
        $('train-offer').classList.add('hidden');
    });
    $('train-exit').addEventListener('click', () => {
        stopTraining();
        leaveToMain();
    });
    $('train-ok').addEventListener('click', () => $('train-done').classList.add('hidden'));
    // تُعرض مرة واحدة على من لم يلعب من قبل (لا إعدادات محفوظة)
    let seen = true;
    try {
        seen = Object.keys(localStorage).some(k => k.startsWith('arena-'));
    } catch {
        seen = true;
    }
    if (!seen) $('train-offer').classList.remove('hidden');
}
