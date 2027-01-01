// Who the end scene should show. Team and free-for-all matches do not use the round score.
import { fighters } from '../combat/knight.js';
import { G } from '../core/shared.js';
import { net } from '../net/common.js';
import { WINS, isFFA } from './state.js';

export function sceneVerdict() {
    if (G.demo || (G.phase !== 'end' && G.phase !== 'over')) return null;
    const duel = G.mode === 1 && (G.phase === 'over' || G.scoreBlue >= WINS || G.scoreRed >= WINS);
    const elim = G.mode !== 1 && G.phase === 'over';
    if (!duel && !elim) return null;
    // A 1v1 still in the last round uses the score. Everything else, including online, uses net.win.
    const useNet = G.mode !== 1 || (net.live && G.phase === 'over');
    if (useNet) {
        if (isFFA() || typeof net.win === 'number') {
            if (!(typeof net.win === 'number' && net.win >= 0)) return { draw: true };
            const knight = fighters[net.win];
            return knight ? { knight } : { draw: true };
        }
        if (net.win === 'blue' || net.win === 'red') return { team: net.win };
        return { draw: true };
    }
    if (G.scoreBlue === G.scoreRed) return { draw: true };
    return { team: G.scoreBlue > G.scoreRed ? 'blue' : 'red' };
}

export function sceneWinner(v) {
    if (!v || v.draw) return null;
    if (v.knight) return v.knight;
    return fighters.find(f => f.team === v.team && f.alive) || fighters.find(f => f.team === v.team) || null;
}
