import { fighters } from '../combat/knight.js';
import { tmpV2 } from '../combat/outcome.js';
import { clamp } from '../core/math.js';
import { G } from '../core/shared.js';
import { $ } from '../core/storage.js';
import { isFFA } from '../match/state.js';
import { net } from '../net/common.js';
import { ping } from '../net/rtc.js';
import { TEAM } from '../scene/knight-assets.js';
import { camera } from '../scene/renderer.js';

export let lastHud, netPing;

        export function flash(color) {
            const f = $('screen-flash'); f.style.background = `radial-gradient(circle at center, transparent 35%, ${color} 100%)`; f.style.opacity = 1;
            clearTimeout(G.flashTimer); G.flashTimer = setTimeout(() => { f.style.opacity = 0; }, 110);
        }
        export function popup(text, color, who, big = false) {
            if (G.demo) return;
            const el = document.createElement('div');
            el.className = 'combat-popup'; el.textContent = text; el.style.color = color; el.style.fontSize = big ? '30px' : '20px';
            if (who) {
                tmpV2.copy(who.pos).setY(who.pos.y + 1.9).project(camera);
                el.style.left = clamp((tmpV2.x * 0.5 + 0.5) * 100, 12, 88) + '%'; el.style.top = clamp((-tmpV2.y * 0.5 + 0.5) * 100, 22, 62) + '%';
            }
            $('popup-container').appendChild(el); setTimeout(() => el.remove(), 950);
        }
        export function banner(text, sub) {
            const el = $('banner'); el.firstElementChild.textContent = text; el.lastElementChild.textContent = sub || '';
            el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
        }
        export function hud(id, v, text) {
            v = Math.round(v); if (lastHud[id] === v) return; lastHud[id] = v;
            $(id + '-bar').style.width = v + '%'; if (text) $(id + '-text').textContent = v;
        }
        export function put(id, v) { if (lastHud[id] !== v) { lastHud[id] = v; $(id).textContent = v; } }
        export function buildFFAScoreboard() {
            const box = $('ffa-scoreboard'); box.replaceChildren();
            fighters.forEach(f => {
                const row = document.createElement('div'); row.className = 'ffa-row' + (f === G.player ? ' me' : '');
                const dot = document.createElement('span'); dot.className = 'ffa-dot';
                const t = TEAM[f.team] || TEAM.blue; dot.style.background = '#' + t.spark.toString(16).padStart(6, '0'); dot.style.color = dot.style.background;
                const nm = document.createElement('span'); nm.className = 'ffa-name';
                const hp = document.createElement('span'); hp.className = 'ffa-hp'; const fill = document.createElement('i'); hp.appendChild(fill);
                const w = document.createElement('span'); w.className = 'ffa-wins';
                row.append(dot, nm, hp, w); box.appendChild(row);
                f._sb = { row, nm, fill, w };
            });
        }
        export function updateFFAScoreboard() {
            for (const f of fighters) {
                const b = f._sb; if (!b) continue;
                b.nm.textContent = f.name + netPing(f);
                b.fill.style.width = clamp(f.hp, 0, 100) + '%';
                b.w.textContent = f.alive ? '' : '💀';
                b.row.style.opacity = f.alive ? '1' : '0.45';
            }
        }
        export function updateHud() {
            if (isFFA()) {
                hud('p-hp', G.player.hp, true); hud('p-stam', G.player.stam);
                $('btn-bandage').classList.toggle('spent', !G.player.bandages);
                const s = Math.max(0, Math.ceil(G.timer));
                put('round-timer', String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'));
                updateFFAScoreboard(); return;
            }
            const reds = fighters.filter(f => f.team === 'red'), e1 = reds[0], e2 = reds[1];
            hud('p-hp', G.player.hp, true); hud('p-stam', G.player.stam);
            if (e1) { hud('e1-hp', e1.hp, true); hud('e1-stam', e1.stam); }
            if (G.ally) hud('ally-hp', G.ally.hp, true);
            if (e2) hud('e2-hp', e2.hp, true);
            if (net.live) { $('n-e1').textContent = e1 ? e1.name + netPing(e1) : ''; $('n-e2').textContent = e2 ? e2.name + netPing(e2) : ''; $('n-ally').textContent = G.ally ? G.ally.name + netPing(G.ally) : ''; }
            put('score-blue', G.scoreBlue); put('score-red', G.scoreRed);
            $('btn-bandage').classList.toggle('spent', !G.player.bandages);
            const s = Math.max(0, Math.ceil(G.timer));
            put('round-timer', String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'));
        }

export function setup1() {
        lastHud = {};
        netPing = f => { if (!net.live || f.local) return ''; const id = net.roster && net.roster.slots[f.id]; const r = id ? ping.get(id) : 0; return r ? ` (${r}ms)` : ''; };
}
