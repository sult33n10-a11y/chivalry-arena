import { sfx } from '../audio/sfx.js';
import { G } from '../core/shared.js';
import { $, store } from '../core/storage.js';
import { net } from '../net/common.js';
import { clearInput } from './controls.js';
import { loadLayout, startEdit } from './layout.js';
import { resume } from './menu.js';

export let setOpacity;

export function openSettings(from) {
    G.reopen = from;
    if (from === 'game') {
        clearInput();
        if (!net.live) {
            G.paused = true;
            sfx.setLive(false);
        }
    }
    $('start-overlay').classList.add('hidden');
    $('settings').classList.remove('hidden');
}
export function closeSettings() {
    $('settings').classList.add('hidden');
    if (G.reopen === 'game') resume();
    else $('start-overlay').classList.remove('hidden');
}

export function setup1() {
    $('btn-menu-settings').addEventListener('click', () => openSettings('menu'));
    $('settings-close').addEventListener('click', closeSettings);
    $('btn-edit').addEventListener('click', startEdit);
    setOpacity = v => {
        document.documentElement.style.setProperty('--ctl', v / 100);
    };
    $('opacity').value = store.get('opacity2', '70');
    setOpacity($('opacity').value);
    $('opacity').addEventListener('input', e => {
        setOpacity(e.target.value);
        store.set('opacity2', e.target.value);
    });
    loadLayout();
    const showShake = () => {
        $('btn-shake').textContent = G.shakeOn ? 'اهتزاز الشاشة: يعمل' : 'اهتزاز الشاشة: مغلق';
    };
    showShake();
    $('btn-shake').addEventListener('click', () => {
        G.shakeOn = !G.shakeOn;
        store.set('shake', G.shakeOn ? '1' : '0');
        showShake();
    });
    G.bloodOn = store.get('blood', '1') !== '0';
    const showBlood = () => {
        $('btn-blood').textContent = G.bloodOn ? 'الدم: يعمل' : 'الدم: مغلق';
    };
    showBlood();
    $('btn-blood').addEventListener('click', () => {
        G.bloodOn = !G.bloodOn;
        store.set('blood', G.bloodOn ? '1' : '0');
        showBlood();
    });
}
