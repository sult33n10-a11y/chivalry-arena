// Offline copy, the update button, and the phone's back button.
import { G } from '../core/shared.js';
import { $ } from '../core/storage.js';
import { openMenu } from '../match/match.js';

const SHEETS = ['gear', 'profile', 'social', 'settings', 'online'];
const CLOSERS = { gear: 'gear-close', profile: 'profile-close', social: 'social-close', settings: 'settings-close', online: 'net-back' };

function back() {
    const open = SHEETS.find(id => !$(id).classList.contains('hidden'));
    if (open) return $(CLOSERS[open]).click();
    if (!G.demo && $('start-overlay').classList.contains('hidden')) openMenu();
}
export function setup1() {
    // one extra history entry catches the back button; it is put back after every use
    history.pushState({ game: true }, '');
    addEventListener('popstate', () => {
        history.pushState({ game: true }, '');
        back();
    });
    addEventListener('keydown', e => {
        if (e.key === 'Escape') back();
    });
    if (!('serviceWorker' in navigator) || location.hostname === '127.0.0.1') return;
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => had && $('btn-update').classList.remove('hidden'));
    // shown in the menu only, so a match is never interrupted
    $('btn-update').addEventListener('click', () => location.reload());
}
