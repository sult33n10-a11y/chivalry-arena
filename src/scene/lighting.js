import { renderer, scene } from './renderer.js';

export let skyMat, hemiLight, sunLight, fillLight, d, godRays;

let envRT = null;
let pmrem = null;

function paintEnv(map) {
    // One generator for the whole session. Building another compiles a blur shader, and headless
    // SwiftShader returns a null shader log the second time (three.js then throws on .trim()).
    if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const zenith = map?.sky?.zenith || [0.18, 0.2, 0.26];
    const horizon = map?.sky?.horizon || [0.55, 0.42, 0.3];
    envScene.background = new THREE.Color().setRGB(horizon[0] * 0.45, horizon[1] * 0.4, horizon[2] * 0.35);
    const sunSphere = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 16), new THREE.MeshBasicMaterial({ color: map?.sun?.color || 0xffd2a4 }));
    sunSphere.position.set(20, 14, 12);
    envScene.add(sunSphere);
    const skyDome = new THREE.Mesh(
        new THREE.SphereGeometry(40, 16, 16),
        new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...zenith), side: THREE.BackSide })
    );
    envScene.add(skyDome);
    const groundDisc = new THREE.Mesh(new THREE.CircleGeometry(38, 16), new THREE.MeshBasicMaterial({ color: map?.hemi?.ground || 0x241c14 }));
    groundDisc.rotation.x = -Math.PI / 2;
    groundDisc.position.y = -12;
    envScene.add(groundDisc);
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
}

// 18. HDRI Lighting (Procedural PMREMGenerator equirectangular environment map)
export function setupProceduralHDRI() {
    paintEnv(null);
}

export function applyMapLight(map) {
    if (!map) return;
    skyMat.uniforms.uZenith.value.setRGB(...map.sky.zenith);
    skyMat.uniforms.uHorizon.value.setRGB(...map.sky.horizon);
    sunLight.color.setHex(map.sun.color);
    sunLight.intensity = map.sun.power;
    hemiLight.color.setHex(map.hemi.sky);
    hemiLight.groundColor.setHex(map.hemi.ground);
    hemiLight.intensity = map.hemi.power;
    fillLight.color.setHex(map.fill || 0x8a97a8);
    scene.background = new THREE.Color(map.fog.color);
    paintEnv(map);
    if (godRays)
        godRays.children.forEach(m => {
            m.material.color.setHex(map.sun.color);
            m.material.opacity = map.floor === 'grass' ? 0.28 : map.floor === 'ash' ? 0.08 : 0.12;
        });
}

export function setup1() {
    setupProceduralHDRI();

    // 7. Rayleigh Scattering Sky Dome (GLSL Shader)
    skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
            uSunDir: { value: new THREE.Vector3(0.72, 0.28, 0.38).normalize() },
            uTime: { value: 0 },
            uZenith: { value: new THREE.Color(0.18, 0.22, 0.3) },
            uHorizon: { value: new THREE.Color(0.62, 0.46, 0.32) }
        },
        vertexShader: `
                varying vec3 vWorldPos;
                void main() {
                    vec4 wp = modelMatrix * vec4(position, 1.0);
                    vWorldPos = wp.xyz;
                    gl_Position = projectionMatrix * viewMatrix * wp;
                }
            `,
        fragmentShader: `
                uniform vec3 uSunDir;
                uniform vec3 uZenith;
                uniform vec3 uHorizon;
                varying vec3 vWorldPos;
                void main() {
                    vec3 dir = normalize(vWorldPos);
                    float y = max(dir.y, 0.0);
                    vec3 zenith = uZenith;
                    vec3 horizon = uHorizon;
                    vec3 rayleigh = mix(horizon, zenith, pow(y, 0.62));
                    float mu = max(dot(dir, normalize(uSunDir)), 0.0);
                    float sunDisc = smoothstep(0.9991, 0.99985, mu);
                    float mie = pow(mu, 28.0) * 0.85 + pow(mu, 5.0) * 0.28;
                    vec3 haze = mix(horizon, vec3(0.55, 0.5, 0.44), 0.35);
                    vec3 col = mix(rayleigh, haze, 0.18 + (1.0 - y) * 0.22);
                    col += vec3(1.0, 0.78, 0.48) * mie;
                    col += vec3(1.0, 0.9, 0.7) * sunDisc * 1.35;
                    gl_FragColor = vec4(col, 1.0);
                }
            `
    });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(95, 32, 20), skyMat));

    // Lighting: warm low sun, cool fill, earth bounce
    hemiLight = new THREE.HemisphereLight(0xc4b49a, 0x2a241c, 0.42);
    scene.add(hemiLight);

    sunLight = new THREE.DirectionalLight(0xffd2a4, 1.72);
    fillLight = new THREE.DirectionalLight(0x9aa6b4, 0.42);
    fillLight.position.set(-14, 9, -10);
    scene.add(fillLight);
    sunLight.position.set(22, 9.2, 14);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.bias = -0.0014;
    sunLight.shadow.normalBias = 0.14;
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 70;
    d = 16;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    scene.add(sunLight);
    // No second directional light. r128 gathers every light the camera can see and applies it to
    // every mesh, so a rim on layer 1 still washed the ground on the left of every map.

    // Cheap fake god-rays: one additive mesh, shown only on high quality.
    const rayMat = new THREE.MeshBasicMaterial({
        color: 0xffd2a4,
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
    });
    const rayGeo = new THREE.ConeGeometry(3.4, 22, 10, 1, true);
    godRays = new THREE.Group();
    const ray = new THREE.Mesh(rayGeo, rayMat);
    ray.position.set(10, 9, 6);
    ray.lookAt(0, 1.2, 0);
    ray.rotateX(Math.PI);
    godRays.add(ray);
    godRays.visible = false;
    scene.add(godRays);
}
