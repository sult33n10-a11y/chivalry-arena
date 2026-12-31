// The maps' special elements and ambient sound. The host's round timer drives the timed ones.
import { sfx } from '../audio/sfx.js';
import { fighters } from '../combat/knight.js';
import { G } from '../core/shared.js';
import { MAPS, gustAt } from '../data/maps.js';
import { ash, current, lavaMat } from '../scene/arena.js';
import { scene } from '../scene/renderer.js';
import { popup } from '../ui/hud.js';
import { TUNE, lightKnight } from '../data/tune.js';
import { $ } from '../core/storage.js';

const inside = (f, spot) => Math.hypot(f.pos.x - spot.x, f.pos.z - spot.z) < spot.r;
function groundHazards(dt) {
    if (G.effects === false || current !== 'forest' || G.phase !== 'fight') return;
    for (const f of fighters) {
        if (!f.local || !f.alive) continue;
        if (f.st === 'dash' && lightKnight(f.loadout) && TUNE.logs.some(l => inside(f, l)) && f.st !== 'hit') {
            f.attack = null;
            f.set('hit', TUNE.logDown);
        }
        if (TUNE.mud.some(m => inside(f, m)) && f.stuck <= 0) f.stuck = TUNE.mudStop;
    }
}
function heatAll(dt, special) {
    if (G.effects === false || current !== 'volcano' || G.phase !== 'fight' || G.demo) return;
    for (const f of fighters) {
        if (!f.local || !f.alive) continue;
        if (f.hp > TUNE.heatFloor) f.hp = Math.max(TUNE.heatFloor, f.hp - TUNE.heatDps * dt);
    }
}
let throwAt = 0;
function crowdThrows(dt) {
    if (G.effects === false || (current !== 'arena' && current !== 'city') || G.phase !== 'fight' || G.demo) return;
    const me = G.player;
    if (!me?.alive) return;
    const foe = me.target;
    if (foe && Math.hypot(me.vel.x, me.vel.z) > 1.2) {
        const away = (me.pos.x - foe.pos.x) * me.vel.x + (me.pos.z - foe.pos.z) * me.vel.z > 0;
        me.fleeT = away ? me.fleeT + dt : 0;
    } else me.fleeT = 0;
    me.blockHold = me.st === 'parry' ? me.blockHold + dt : 0;
    if (G.clock < throwAt) return;
    if (me.fleeT < TUNE.fleeTime && me.blockHold < TUNE.blockHold) return;
    throwAt = G.clock + TUNE.throwCool;
    me.fleeT = 0;
    me.blockHold = 0;
    sfx.playThrow(me.pos);
    const splat = $('splat');
    if (splat) {
        splat.classList.add('show');
        clearTimeout(crowdThrows.t);
        crowdThrows.t = setTimeout(() => splat.classList.remove('show'), 700);
    }
}

let phase = 'calm',
    nextSound = 0;

export function mapStep(dt) {
    const map = MAPS[current],
        special = G.effects !== false ? map.special : null;
    if (!G.demo && G.clock > nextSound) {
        nextSound = G.clock + 1.6 + Math.random() * 1.8;
        sfx.playAmbient(map.ambient);
    }
    if (ash) {
        const p = ash.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const y = p.getY(i) - dt * (0.25 + (i % 5) * 0.07);
            p.setY(i, y < 0 ? 8 : y);
        }
        p.needsUpdate = true;
    }
    if (lavaMat) lavaMat.opacity = 0.78 + Math.sin(G.clock * 2.6) * 0.12;
    let density = map.fog.density;
    if (special?.type === 'gust' && !G.demo && G.phase === 'fight') {
        const now = gustAt(special, 120 - G.timer);
        if (now !== phase && now === 'warn') {
            popup('هبّة رمل قادمة!', '#fcd34d');
            sfx.playAmbient('gust');
        }
        phase = now;
        if (now === 'blow') {
            density = special.density;
            if (Math.random() < dt * 4) sfx.playAmbient('wind');
        }
    }
    scene.fog.density += (density - scene.fog.density) * Math.min(1, dt * 3);
    groundHazards(dt);
    crowdThrows(dt);
    heatAll(dt, special);
    if (special?.type !== 'lava') return;
    for (const f of fighters) {
        // only the device that owns the knight hurts it
        if (!f.local) continue;
        if (!f.alive || G.phase !== 'fight' || Math.hypot(f.pos.x, f.pos.z) <= special.inner) {
            f.lavaTime = 0;
            continue;
        }
        if (!f.lavaTime && f === G.player && !G.demo) {
            popup('حمم! ابتعد', '#fb923c', f);
            sfx.playAmbient('sizzle');
        }
        f.lavaTime = (f.lavaTime || 0) + dt;
        if (f.lavaTime > special.grace && f.hp > 1) f.hp = Math.max(1, f.hp - special.dps * dt);
    }
}
