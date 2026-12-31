// Eight-knight single elimination. The player fights; the other bouts are decided at once.
import { fighters } from '../combat/knight.js';
import { G } from '../core/shared.js';
import { $, store } from '../core/storage.js';
import { WEAPONS } from '../data/weapons.js';
import { localProfile } from '../net/profile.js';
import { crowdReact } from './crowd.js';
import { launch } from './match.js';

const NAMES = ['سالم', 'فهد', 'ناصر', 'راكان', 'بدر', 'ماجد', 'تركي'];
const ARMS = Object.keys(WEAPONS);
const ROUND = ['ربع النهائي', 'نصف النهائي', 'النهائي'];
const LEVEL = ['easy', 'normal', 'hard'];
const PRIZE = 400;

export function startTournament() {
    const arms = ARMS.slice();
    const knights = [{ name: store.get('name', '') || 'أنت', weapon: localProfile().loadout.weapon, you: true }];
    for (let i = 0; i < 7; i++) knights.push({ name: NAMES[i], weapon: arms[(i + 1) % arms.length], you: false });
    G.tourney = { knights, round: 0, alive: knights.map((_, i) => i), prize: 0 };
    showBracket();
}

function showBracket() {
    const t = G.tourney;
    if (!t) return;
    resolveAi(t);
    const box = $('tourney');
    box.classList.remove('hidden');
    $('tourney-round').textContent = ROUND[t.round];
    $('tourney-list').replaceChildren(
        ...pairs(t.alive).map(([a, b]) => {
            const p = document.createElement('p');
            p.textContent = `${label(t.knights[a])}  ×  ${label(t.knights[b])}`;
            return p;
        })
    );
    $('start-overlay').classList.add('hidden');
}

const label = k => `${k.name} · ${WEAPONS[k.weapon].name}`;
const pairs = ids => {
    const out = [];
    for (let i = 0; i < ids.length; i += 2) out.push([ids[i], ids[i + 1]]);
    return out;
};

function resolveAi(t) {
    const next = [];
    for (const [a, b] of pairs(t.alive)) {
        if (t.knights[a].you || t.knights[b].you) next.push(a, b);
        else next.push(Math.random() < 0.5 ? a : b);
    }
    // keep the player's pair in place; AI winners wait until the player's bout ends
    t.pending = next;
}

export function beginBout() {
    const t = G.tourney;
    if (!t) return;
    $('tourney').classList.add('hidden');
    const pair = pairs(t.alive).find(([a, b]) => t.knights[a].you || t.knights[b].you);
    const foe = t.knights[pair[0]].you ? pair[1] : pair[0];
    G.difficulty = LEVEL[t.round];
    G.tourneyFoe = t.knights[foe];
    store.set('map', 'arena');
    launch(1);
    const enemy = fighters.find(f => f !== G.player);
    if (enemy) {
        enemy.name = enemy.baseName = t.knights[foe].name;
        enemy.setLoadout({ weapon: t.knights[foe].weapon, shield: 'none' });
        enemy.name = t.knights[foe].name;
    }
    G.player.setLoadout(localProfile().loadout);
    fighters.forEach(f => {
        f.hp = 100;
        f.stam = 100;
    });
}

// Called when a 1v1 match ends. Returns true if the tournament handled the result.
export function tourneyOver(playerWon, draw) {
    const t = G.tourney;
    if (!t) return false;
    if (draw) {
        $('tourney').classList.remove('hidden');
        $('tourney-round').textContent = 'تعادل — إعادة المباراة';
        return true;
    }
    if (!playerWon) {
        G.tourney = null;
        return false;
    }
    const you = t.alive.find(i => t.knights[i].you);
    const winners = [];
    for (const [a, b] of pairs(t.alive)) {
        if (a === you || b === you) winners.push(you);
        else winners.push(t.pending.includes(a) ? a : b);
    }
    t.alive = winners;
    t.round++;
    if (t.round >= 3) {
        const p = localProfile();
        p.titles = (p.titles || 0) + 1;
        p.gold = (p.gold || 0) + PRIZE;
        store.set('profile', JSON.stringify(p));
        t.prize = PRIZE;
        crowdReact('title');
        G.tourney = null;
        return false;
    }
    showBracket();
    return true;
}

export function setupTourney() {
    $('btn-tourney').addEventListener('click', startTournament);
    $('tourney-go').addEventListener('click', beginBout);
    $('tourney-leave').addEventListener('click', () => {
        G.tourney = null;
        $('tourney').classList.add('hidden');
        $('start-overlay').classList.remove('hidden');
    });
}
