import { sfx } from '../audio/sfx.js';
import { fighters } from '../combat/knight.js';
import { G } from '../core/shared.js';
import { $ } from '../core/storage.js';
import { openMenu } from '../match/match.js';
import { canvas } from '../scene/renderer.js';
import { editing } from './layout.js';
import { resume } from './menu.js';

export let input, knob, zone, canAct, joyId, swing, release, lastSlash, chooseSlash, ACTIONS, act, KEYS;

export function clearInput() {
    input.jx = input.jy = 0;
    input.keys = {};
    knob.style.transform = '';
    if (G.player) {
        G.player.holding = null;
        G.player.wantParry = false;
        G.player.endParry();
    }
    document.querySelectorAll('.combat-btn.active').forEach(b => b.classList.remove('active'));
}
export function joyMove(e) {
    const r = zone.getBoundingClientRect(),
        max = r.width * 0.36;
    const zoom = r.width / zone.offsetWidth;
    let x = e.clientX - r.left - r.width / 2,
        y = e.clientY - r.top - r.height / 2;
    const l = Math.hypot(x, y);
    if (l > max) {
        x *= max / l;
        y *= max / l;
    }
    knob.style.transform = `translate(${x / zoom}px, ${y / zoom}px)`;
    input.jx = x / max;
    input.jy = -y / max;
}

export function moveVector() {
    const k = input.keys;
    let x = input.jx + (input.gx || 0) + (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0),
        y = input.jy + (input.gy || 0) + (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
    const l = Math.hypot(x, y);
    if (l < 0.12) return [0, 0];
    if (l > 1) {
        x /= l;
        y /= l;
    }
    const s = Math.sin(G.camYaw),
        c = Math.cos(G.camYaw);
    return [s * y - c * x, c * y + s * x];
}
export function swapLock() {
    const list = fighters.filter(f => f.team !== 'blue' && f.alive);
    if (!list.length) return;
    G.player.target = list[(list.indexOf(G.player.target) + 1) % list.length];
}

export function setup1() {
    // ============================================================
    // 8. التحكم: لمس + كيبورد + فأرة
    // ============================================================
    input = { jx: 0, jy: 0, keys: {} };
    knob = $('joystick-knob');
    zone = $('joystick-zone');
    canAct = () => !G.demo && !G.paused && !editing && G.phase === 'fight' && G.player.alive;
    joyId = null;
    zone.addEventListener('pointerdown', e => {
        joyId = e.pointerId;
        zone.setPointerCapture(joyId);
        joyMove(e);
    });
    zone.addEventListener('pointermove', e => {
        if (e.pointerId === joyId) joyMove(e);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n =>
        zone.addEventListener(n, e => {
            if (e.pointerId === joyId) {
                joyId = null;
                input.jx = input.jy = 0;
                knob.style.transform = '';
            }
        })
    );
    swing = t => {
        G.player.holding = t;
        G.player.strike(t);
    };
    release = a => {
        if (!G.player) return;
        if (a === 'parry') return ACTIONS.parryUp();
        // زر «side» يخزن اتجاه الضربة (يمين/يسار) في holding وليس اسم الزر
        const h = G.player.holding;
        if (a === 'side' ? h === 'right' || h === 'left' : h === a) G.player.holding = null;
    };
    lastSlash = 'right';
    chooseSlash = () => {
        const k = input.keys;
        const rawX = input.jx + (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
        if (rawX > 0.18) return 'right';
        if (rawX < -0.18) return 'left';
        return lastSlash;
    };
    ACTIONS = {
        overhead: () => swing('overhead'),
        side: () => {
            const t = chooseSlash();
            swing(t);
            lastSlash = t;
        },
        thrust: () => swing('thrust'),
        bandage: () => G.player.bandage(),
        parry: () => {
            G.player.wantParry = true;
            G.player.parry();
        },
        parryUp: () => {
            G.player.wantParry = false;
            G.player.endParry();
        },
        dash: () => G.player.dash(...moveVector()),
        crouch: () => G.player.crouch(),
        swap: swapLock
    };
    act = a => {
        sfx.init();
        if (canAct()) ACTIONS[a]();
    };
    Object.entries({
        'btn-overhead': 'overhead',
        'btn-side-slash': 'side',
        'btn-thrust': 'thrust',
        'btn-parry': 'parry',
        'btn-dash': 'dash',
        'btn-crouch': 'crouch',
        'btn-swap-lock': 'swap',
        'btn-bandage': 'bandage'
    }).forEach(([id, a]) => {
        const b = $(id);
        b.addEventListener('pointerdown', e => {
            e.preventDefault();
            b.setPointerCapture(e.pointerId);
            b.classList.add('active');
            act(a);
        });
        ['pointerup', 'pointercancel'].forEach(n =>
            b.addEventListener(n, () => {
                b.classList.remove('active');
                release(a);
            })
        );
    });
    KEYS = {
        KeyQ: 'overhead',
        Digit1: 'overhead',
        KeyE: 'side',
        Digit2: 'side',
        KeyR: 'side',
        Digit3: 'side',
        KeyF: 'thrust',
        Digit4: 'thrust',
        KeyC: 'parry',
        ShiftLeft: 'dash',
        ShiftRight: 'dash',
        KeyX: 'crouch',
        Tab: 'swap',
        KeyH: 'bandage'
    };
    addEventListener('keydown', e => {
        if (e.target.tagName === 'INPUT') return;
        if (G.demo || G.paused) {
            if (e.code === 'Escape' && G.paused && !editing && $('settings').classList.contains('hidden')) resume();
            return;
        }
        if (e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
        if (e.repeat) return;
        if (e.code === 'Escape') return openMenu();
        input.keys[e.code] = true;
        if (KEYS[e.code]) act(KEYS[e.code]);
    });
    addEventListener('keyup', e => {
        input.keys[e.code] = false;
        if (KEYS[e.code]) release(KEYS[e.code]);
    });
    addEventListener('blur', clearInput);
    addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('pointerdown', e => {
        if (e.pointerType !== 'mouse') return;
        if (e.button === 2) act('parry');
        else if (e.button === 0) act('side');
    });
    canvas.addEventListener('pointerup', e => {
        release(e.button === 2 ? 'parry' : 'side');
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && !G.demo && !G.paused && G.phase !== 'over') openMenu();
    });
}
