export let canvas, glMessage, renderer, scene, camera;

export function setup1() {
    // ============================================================
    // 2. THREE.JS SCENE, LIGHTING & MEDIEVAL ARENA (27 FEATURES)
    // ============================================================
    canvas = document.getElementById('game-canvas');
    glMessage = text => {
        document.getElementById('gl-error-text').textContent = text;
        document.getElementById('gl-error').classList.remove('hidden');
    };
    renderer = undefined;
    try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch (e) {
        glMessage('تعذر تشغيل الرسومات ثلاثية الأبعاد (WebGL). حدّث المتصفح أو فعّل تسريع الرسومات أو جرّب متصفحاً آخر.');
        return false;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // 17. Soft Shadows (PCFSoftShadowMap)
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // 12. ACES Tone Mapping + sRGB output (r128)
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputEncoding = THREE.sRGBEncoding;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x2a241c);
    // 21. Volumetric Fog base layer
    scene.fog = new THREE.FogExp2(0x3a3228, 0.02);

    camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.1, 160);
}
