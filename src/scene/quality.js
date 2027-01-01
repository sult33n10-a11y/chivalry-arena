import { G } from '../core/shared.js';
import { $, store } from '../core/storage.js';
import { openMenu } from '../match/match.js';
import { torchLights } from './arena.js';
import { glow, shadowGen, sunLight } from './lighting.js';
import { camera, canvas, glMessage, renderer, scene } from './renderer.js';
import { MAPS } from '../data/maps.js';
import { current } from './arena.js';
import { applyLayout, editing, layout, loadLayout, pick } from '../ui/layout.js';

export let touch, QUALITY, autoQuality, FEATURES, glTimer, deviceTier;

let dyn = 1;
let dynAcc = 0;
let dynFrames = 0;

export function detectTier() {
    const mem = navigator.deviceMemory || 4;
    const cores = navigator.hardwareConcurrency || 4;
    const coarse = matchMedia('(pointer: coarse)').matches;
    const shortSide = Math.min(screen.width || innerWidth, screen.height || innerHeight);
    if (mem <= 2 || cores <= 2) return 0;
    if (coarse && shortSide < 500) return 1;
    if (coarse || mem <= 3) return 1;
    return 2;
}

export function applyQuality() {
    const q = QUALITY[G.quality];
    G.fxScale = q.fx;
    dyn = 1;
    renderer.setDynamicScale(1);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pr));
    resize();
    sunLight.shadowEnabled = q.shadow > 0;
    if (shadowGen && q.shadow) {
        shadowGen.getShadowMap().refreshRate = 1;
        const size = q.shadow;
        if (shadowGen.mapSize !== size) shadowGen.mapSize = size;
    }
    torchLights.forEach((t, i) => t.light.setEnabled(q.torches > 0 && i % Math.max(1, Math.floor(8 / Math.max(1, q.torches))) === 0));
    if (glow) glow.intensity = G.quality >= 2 ? 0.5 : G.quality === 1 ? 0.22 : 0;
    const map = MAPS[current || 'arena'];
    if (!q.fog) scene.fog = null;
    else scene.fog = { color: map.fog.color, density: map.fog.density };
    $('btn-quality').textContent = 'الجودة: ' + q.name;
}

export function tickResolution(dt) {
    if (document.hidden || !renderer?._engine) return;
    dynAcc += dt;
    dynFrames++;
    if (dynAcc < 0.45) return;
    const fps = dynFrames / dynAcc;
    dynAcc = 0;
    dynFrames = 0;
    const floor = G.quality === 0 ? 1.55 : G.quality === 1 ? 1.35 : 1.2;
    if (fps < 48) dyn = Math.min(floor, dyn + 0.06);
    else if (fps > 57) dyn = Math.max(1, dyn - 0.03);
    renderer.setDynamicScale(dyn);
}

function guardPortrait() {
    const el = document.getElementById('rotate-guard');
    if (!el) return;
    const phonePortrait = touch && innerHeight > innerWidth && Math.min(innerWidth, innerHeight) < 700;
    el.classList.toggle('hidden', !phonePortrait);
}

export function resize() {
    const box = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(box.width));
    const h = Math.max(1, Math.round(box.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 74 : 54;
    camera.updateProjectionMatrix();
    if (editing && G.drag) G.drag = null;
    loadLayout();
    applyLayout();
    if (editing) {
        G.backup = JSON.stringify(layout);
        pick(null);
    }
    guardPortrait();
}

export function setup1() {
    touch = matchMedia('(pointer: coarse)').matches;
    deviceTier = detectTier();
    QUALITY = [
        { name: 'خفيفة', pr: 1, shadow: 0, torches: 0, fx: 0.45, fog: false },
        { name: 'متوسطة', pr: 1.25, shadow: 1024, torches: 2, fx: 0.8, fog: true },
        { name: 'فائقة', pr: 1.75, shadow: 2048, torches: 4, fx: 1, fog: true }
    ];
    const saved = store.get('quality', '');
    G.quality = saved === '' ? deviceTier : +saved;
    if (!QUALITY[G.quality]) G.quality = deviceTier;
    autoQuality = saved === '';
    FEATURES = ['Babylon.js', 'خامات PBR', 'إضاءة بيئية', 'ظلال ناعمة', 'فرسان بهيكل عظمي', 'جودة تتكيّف مع الجهاز'];
    $('btn-quality').addEventListener('click', () => {
        G.quality = (G.quality + 2) % 3;
        autoQuality = false;
        store.set('quality', String(G.quality));
        applyQuality();
    });
    addEventListener('resize', resize);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
    glTimer = 0;
    canvas.addEventListener('webglcontextlost', e => {
        e.preventDefault();
        if (!G.demo && !G.paused && G.phase !== 'over') openMenu();
        glMessage('انقطع عرض الرسومات. جارٍ استعادته...');
        clearTimeout(glTimer);
        glTimer = setTimeout(() => glMessage('تعذرت استعادة الرسومات. أعد تحميل الصفحة.'), 5000);
    });
    canvas.addEventListener('webglcontextrestored', () => {
        clearTimeout(glTimer);
        $('gl-error').classList.add('hidden');
    });
    guardPortrait();
}
