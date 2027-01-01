import { G } from '../core/shared.js';
import { $, store } from '../core/storage.js';
import { openMenu } from '../match/match.js';
import { torchLights } from './arena.js';
import { blobMat } from './knight-assets.js';
import { godRays, sunLight } from './lighting.js';
import { camera, canvas, glMessage, renderer, scene } from './renderer.js';
import { MAPS } from '../data/maps.js';
import { current } from './arena.js';
import { applyLayout, editing, layout, loadLayout, pick } from '../ui/layout.js';

export let touch, QUALITY, autoQuality, FEATURES, glTimer;

export function applyQuality() {
    const q = QUALITY[G.quality];
    G.fxScale = q.fx;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pr));
    resize();
    sunLight.castShadow = q.shadow > 0;
    if (q.shadow && sunLight.shadow.mapSize.width !== q.shadow) {
        sunLight.shadow.mapSize.set(q.shadow, q.shadow);
        if (sunLight.shadow.map) {
            sunLight.shadow.map.dispose();
            sunLight.shadow.map = null;
        }
    }
    torchLights.forEach((t, i) => {
        t.light.visible = q.torches > 0 && i % (8 / q.torches) === 0;
    });
    blobMat.opacity = q.shadow ? 0.16 : 0.4;
    if (godRays) godRays.visible = G.quality >= 2;
    const map = MAPS[current || 'arena'];
    if (!q.fog) scene.fog = null;
    else scene.fog = new THREE.FogExp2(map.fog.color, map.fog.density);
    $('btn-quality').textContent = 'الجودة: ' + q.name;
}
export function resize() {
    // Fixed canvas covers the camera cutout. Size the buffer from that box.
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
}

export function setup1() {
    // ============================================================
    // 9. الجودة ولوحة الميزات
    // ============================================================
    touch = matchMedia('(pointer: coarse)').matches;
    QUALITY = [
        { name: 'خفيفة', pr: 1, shadow: 0, torches: 0, fx: 0.5, fog: false },
        { name: 'متوسطة', pr: 1.4, shadow: 1024, torches: 2, fx: 0.8, fog: true },
        { name: 'فائقة', pr: 2, shadow: 2048, torches: 4, fx: 1, fog: true }
    ];
    G.quality = +store.get('quality', touch ? 1 : 2);
    if (!QUALITY[G.quality]) G.quality = 1;
    autoQuality = store.get('quality', '') === '';
    FEATURES = [
        'تكرار مجسمات Instancing',
        'خامات PBR',
        'بركة عاكسة Fresnel',
        'دروع ناعمة التقسيم',
        'ريش متمايل',
        'أقدام وأذرع IK',
        'سماء Rayleigh',
        'توهج Emission',
        ['أشعة شمس', 'fog'],
        'أثر سرعة النصل',
        'دوران Quaternion',
        'ألوان ACES',
        'ضوضاء إجرائية',
        'إزاحة السطح',
        'خرائط Normal',
        'خرائط خشونة',
        ['ظلال ناعمة', 'shadow'],
        'إضاءة بيئية PMREM',
        'لمعة القماش',
        'جسيمات الشرار',
        ['ضباب أرضي', 'fog'],
        ['آثار رملية', 'steps'],
        'تجنب العوائق',
        'متاريس فوكسل',
        'ارتداد الضربات',
        'حلقات الصدمة',
        'تضاريس متموجة'
    ];
    $('btn-quality').addEventListener('click', () => {
        G.quality = (G.quality + 2) % 3;
        autoQuality = false;
        store.set('quality', String(G.quality));
        applyQuality();
    });
    addEventListener('resize', resize);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
    // فقدان سياق الرسومات: نطلب استعادته، وإن لم يعد خلال ثوانٍ نطلب إعادة التحميل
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
}
