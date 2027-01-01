// Gear and looks (specification 6.6, 6.7) with a small rotating preview.
import { Knight, fighters } from '../combat/knight.js';
import { G } from '../core/shared.js';
import { $, store } from '../core/storage.js';
import { CLOTHS, METALS, SKINS, owns, priceOf } from '../data/cosmetics.js';
import { mastery } from '../data/progression.js';
import { RANKS, rankNeeding, unlockedShields, unlockedWeapons } from '../data/ranks.js';
import { SHIELDS, WEAPONS, guardOf, rawDamage, strikeStats } from '../data/weapons.js';
import { announce, mine } from '../match/loadout.js';
import { chooseLoadout, chooseLook, localProfile, purchase, saveSet } from '../net/profile.js';
import { api, enabled, hasAccount } from '../net/server/client.js';
import { applyLook } from '../scene/looks.js';
import { scene } from '../scene/renderer.js';

let view = null,
    trial = null; // a look being tried before buying

function chip(text, { pressed, locked, run }) {
    const b = document.createElement('button');
    b.textContent = text;
    b.setAttribute('aria-pressed', !!pressed);
    if (locked) b.classList.add('locked');
    b.addEventListener('click', run);
    return b;
}
const say = t => ($('gear-msg').textContent = t || '');
function lockText(kind, id) {
    const rank = rankNeeding(kind, id);
    return `يُفتح برتبة «${RANKS[rank - 1]?.name}» (أنت «${RANKS[localProfile().rank - 1].name}»)`;
}
function bars(loadout) {
    const s = strikeStats(loadout, 'right'),
        g = guardOf(loadout);
    const rows = [
        ['الضرر', rawDamage(loadout, 'right') / 50],
        ['المدى', s.range / 3.6],
        ['السرعة', 0.3 / s.wind],
        ['الصد', g.block],
        ['اللياقة', 1 - s.stam / 30],
        ['الحركة', (g.speed - 0.7) / 0.34]
    ];
    $('gear-bars').replaceChildren(
        ...rows.map(([name, v]) => {
            const d = document.createElement('div');
            d.className = 'bar';
            d.textContent = name;
            const i = document.createElement('i');
            i.style.setProperty('--v', Math.max(0.06, Math.min(1, v)));
            d.append(i);
            return d;
        })
    );
}
function sync() {
    announce();
    if (enabled() && hasAccount()) api('PATCH', '/v1/me', { loadout: localProfile().loadout }).catch(() => {});
}
function lockedCondition(skin) {
    const u = skin.unlock;
    if (u.price) return `${u.price} ذهب`;
    if (u.rank) return 'رتبة «لواء»';
    return 'مقفل';
}
function tryOrBuy(kind, id, key) {
    const p = localProfile();
    if (owns(p, kind, id)) {
        trial = null;
        chooseLook(key === 'skin' ? { skin: id, cloth: null } : { ...p.look, [key]: id });
        sync();
        return draw();
    }
    trial = { ...(trial || p.look), [key]: id };
    draw();
    const price = priceOf(kind, id);
    if (!price) return say(kind === 'skin' ? 'مقفل: ' + lockedCondition(SKINS.find(s => s.id === id)) : 'مقفل: مكافأة رتبة «لواء»');
    say(`معاينة. السعر ${price} ذهب، ورصيدك ${p.gold}.`);
    if (p.gold >= price && window.confirm(`شراء بـ ${price} ذهب؟`) && purchase(kind, id)) tryOrBuy(kind, id, key);
}
function draw() {
    const p = localProfile(),
        now = p.loadout,
        look = trial || p.look;
    say('');
    $('gear-gold').textContent = `الذهب: ${p.gold}`;
    $('gear-weapons').replaceChildren(
        ...Object.entries(WEAPONS).map(([id, w]) => {
            const locked = !unlockedWeapons().includes(id);
            return chip(`${w.name}${locked ? ' 🔒' : ' · ' + mastery(p, id)}`, {
                pressed: now.weapon === id,
                locked,
                run: () => (locked ? say(lockText('weapons', id)) : (chooseLoadout({ ...now, weapon: id }), sync(), draw()))
            });
        })
    );
    const twoHands = WEAPONS[now.weapon].hands === 2;
    $('gear-shields').replaceChildren(
        ...['none', ...Object.keys(SHIELDS)].map(id => {
            const locked = id !== 'none' && !unlockedShields().includes(id);
            const b = chip((id === 'none' ? 'بلا درع' : SHIELDS[id].name) + (locked ? ' 🔒' : ''), {
                pressed: now.shield === id,
                locked,
                run: () => (locked ? say(lockText('shields', id)) : (chooseLoadout({ ...now, shield: id }), sync(), draw()))
            });
            b.disabled = twoHands && id !== 'none';
            return b;
        })
    );
    $('gear-two').classList.toggle('hidden', !twoHands);
    bars(now);
    $('gear-trait').textContent = WEAPONS[now.weapon].trait || '';
    $('gear-skins').replaceChildren(
        ...SKINS.map(s =>
            chip(s.name + (owns(p, 'skin', s.id) ? '' : ' 🔒'), {
                pressed: look.skin === s.id,
                locked: !owns(p, 'skin', s.id),
                run: () => tryOrBuy('skin', s.id, 'skin')
            })
        )
    );
    for (const [box, key, list, kind] of [
        ['gear-cloth', 'cloth', CLOTHS, 'cloth'],
        ['gear-cloth2', 'cloth2', CLOTHS, 'cloth'],
        ['gear-metal', 'metal', METALS, 'metal']
    ])
        $(box).replaceChildren(
            ...list.map(c => {
                const b = chip(owns(p, kind, c.id) ? '' : '🔒', { pressed: look[key] === c.id, run: () => tryOrBuy(kind, c.id, key) });
                b.className = 'swatch';
                b.style.background = '#' + c.color.toString(16).padStart(6, '0');
                b.setAttribute('aria-label', c.name);
                return b;
            })
        );
    $('gear-sets').replaceChildren(
        ...[0, 1, 2].flatMap(i => {
            const set = p.sets[i];
            return [
                chip(set ? `طقم ${i + 1}: ${WEAPONS[set.loadout.weapon].name}` : `طقم ${i + 1}: فارغ`, {
                    run: () => {
                        if (!set) return say('احفظ الطقم أولاً');
                        chooseLoadout(set.loadout);
                        chooseLook(set.look);
                        trial = null;
                        sync();
                        draw();
                    }
                }),
                chip(`حفظ ${i + 1}`, {
                    run: () => {
                        saveSet(i, { loadout: now, look: p.look });
                        draw();
                    }
                })
            ];
        })
    );
    if (view) {
        view.knight.setLoadout(now);
        applyLook(view.knight, look, {});
    }
}
function randomize() {
    const p = localProfile(),
        any = list => list[Math.floor(Math.random() * list.length)];
    chooseLoadout({ weapon: any(unlockedWeapons()), shield: any(unlockedShields()) });
    chooseLook({
        skin: any(SKINS.filter(s => owns(p, 'skin', s.id))).id,
        cloth: any(CLOTHS.filter(c => owns(p, 'cloth', c.id))).id,
        cloth2: any(CLOTHS.filter(c => owns(p, 'cloth', c.id))).id,
        metal: any(METALS.filter(c => owns(p, 'metal', c.id))).id
    });
    trial = null;
    sync();
    draw();
}
// Drawn by the game's own renderer (a second WebGL context can take the first one down on phones).
function openPreview() {
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 20),
        knight = new Knight('blue', 0, ''),
        area = $('gear-preview');
    const hidden = [];
    for (const child of scene.children) {
        if (child === knight.root || child.intensity !== undefined || !child.visible) continue;
        child.visible = false;
        hidden.push(child);
    }
    for (const f of fighters) {
        if (f.root && f.root.visible) {
            f.root.visible = false;
            hidden.push(f.root);
        }
        if (f.trail?.visible) {
            f.trail.visible = false;
            hidden.push(f.trail);
        }
    }
    const background = scene.background;
    const fog = scene.fog;
    const hud = $('hud');
    const hudHidden = hud.classList.contains('hidden');
    hud.classList.add('hidden');
    scene.background = new THREE.Color(0x14100b);
    scene.fog = null;
    let angle = 0.3,
        last = null;
    area.onpointerdown = e => (last = e.clientX);
    area.onpointermove = e => {
        if (last === null) return;
        angle += (e.clientX - last) / 60;
        last = e.clientX;
    };
    area.onpointerup = area.onpointercancel = () => (last = null);
    view = { knight, hidden, background, fog, hudHidden };
    G.preview = {
        scene,
        camera,
        tick() {
            knight.reset(0, 0, angle);
            knight.pos.y = 0;
            knight.animate(0.016);
            // the knight stands in the middle of the free area beside (or above) the panel
            const r = area.getBoundingClientRect();
            camera.aspect = innerWidth / innerHeight;
            // far enough for the whole knight (2.4 m tall, 1.6 m wide) to fit in the free area
            const tan = Math.tan((camera.fov * Math.PI) / 360);
            const distance = Math.max((2.4 * innerHeight) / r.height, (1.6 * innerHeight) / r.width) / (2 * tan);
            camera.position.set(0, 1.1 + distance * 0.08, distance);
            camera.lookAt(0, 1.1, 0);
            camera.setViewOffset(
                innerWidth,
                innerHeight,
                innerWidth / 2 - (r.left + r.width / 2),
                innerHeight / 2 - (r.top + r.height / 2),
                innerWidth,
                innerHeight
            );
        }
    };
    draw();
}
function closePreview() {
    if (!view) return;
    G.preview = null;
    view.knight.dispose();
    for (const child of view.hidden) child.visible = true;
    scene.background = view.background;
    scene.fog = view.fog;
    $('hud').classList.toggle('hidden', view.hudHidden);
    view = null;
}
export function openGear() {
    trial = null;
    $('gear').classList.remove('hidden');
    $('start-overlay').style.visibility = 'hidden';
    draw();
    openPreview();
}
// quick switch between rounds, from the three saved sets
export function roundChips() {
    const sets = localProfile().sets,
        show = !G.demo && G.mode === 1 && G.round > 1 && sets.some(Boolean) && (G.phase === 'intro' || G.phase === 'end');
    const box = $('set-chips');
    if (box.classList.contains('hidden') === !show) return;
    box.classList.toggle('hidden', !show);
    if (!show) return;
    box.replaceChildren(
        ...sets.flatMap((set, i) =>
            set
                ? [
                      chip(`طقم ${i + 1}: ${WEAPONS[set.loadout.weapon].name}`, {
                          pressed: set.loadout.weapon === mine().weapon && set.loadout.shield === mine().shield,
                          run: () => {
                              chooseLoadout(set.loadout);
                              chooseLook(set.look);
                              sync();
                              box.classList.add('hidden');
                          }
                      })
                  ]
                : []
        )
    );
}
export function setup1() {
    $('btn-gear').addEventListener('click', openGear);
    document.addEventListener('open-loadout', openGear);
    $('gear-close').addEventListener('click', () => {
        closePreview();
        $('gear').classList.add('hidden');
        $('start-overlay').style.visibility = '';
    });
    $('gear-random').addEventListener('click', randomize);
    const toggle = (id, key) => {
        $(id).checked = store.get(key, '0') === '1';
        $(id).addEventListener('change', () => {
            store.set(key, $(id).checked ? '1' : '0');
            announce();
        });
    };
    toggle('gear-teams', 'clear-teams');
    toggle('net-equal', 'equal');
    setInterval(roundChips, 300);
}
