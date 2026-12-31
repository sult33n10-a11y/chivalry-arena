import { renderer, scene } from './renderer.js';

export let skyMat, hemiLight, sunLight, d;


        // 18. HDRI Lighting (Procedural PMREMGenerator equirectangular environment map)
        export function setupProceduralHDRI() {
            const pmrem = new THREE.PMREMGenerator(renderer);
            const envScene = new THREE.Scene();
            envScene.background = new THREE.Color(0x332920);
            const sunSphere = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 16), new THREE.MeshBasicMaterial({ color: 0xffe6a8 }));
            sunSphere.position.set(20, 18, 12);
            envScene.add(sunSphere);
            const skyDome = new THREE.Mesh(new THREE.SphereGeometry(40, 16, 16), new THREE.MeshBasicMaterial({ color: 0x6b4f33, side: THREE.BackSide }));
            envScene.add(skyDome);
            const groundDisc = new THREE.Mesh(new THREE.CircleGeometry(38, 16), new THREE.MeshBasicMaterial({ color: 0x241a10 }));
            groundDisc.rotation.x = -Math.PI / 2; groundDisc.position.y = -12;
            envScene.add(groundDisc);
            const envRT = pmrem.fromScene(envScene, 0.04);
            scene.environment = envRT.texture;
            pmrem.dispose();
        }

export function setup1() {
        setupProceduralHDRI();

        // 7. Rayleigh Scattering Sky Dome (GLSL Shader)
        skyMat = new THREE.ShaderMaterial({
            side: THREE.BackSide,
            depthWrite: false,
            uniforms: {
                uSunDir: { value: new THREE.Vector3(0.55, 0.36, 0.42).normalize() },
                uTime: { value: 0 }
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
                varying vec3 vWorldPos;
                void main() {
                    vec3 dir = normalize(vWorldPos);
                    float y = max(dir.y, 0.0);
                    vec3 zenith = vec3(0.10, 0.16, 0.32);
                    vec3 horizon = vec3(0.80, 0.52, 0.27);
                    vec3 rayleigh = mix(horizon, zenith, pow(y, 0.50));
                    float mu = max(dot(dir, normalize(uSunDir)), 0.0);
                    float sunDisc = smoothstep(0.9993, 0.9999, mu);
                    float mie = pow(mu, 42.0) * 1.25 + pow(mu, 6.0) * 0.24;
                    vec3 col = rayleigh + vec3(1.0, 0.82, 0.50) * mie;
                    col += vec3(1.0, 0.92, 0.72) * sunDisc * 1.7;
                    gl_FragColor = vec4(col, 1.0);
                }
            `
        });
        scene.add(new THREE.Mesh(new THREE.SphereGeometry(95, 32, 20), skyMat));

        // Lighting
        hemiLight = new THREE.HemisphereLight(0xffe2b6, 0x403124, 0.44);
        scene.add(hemiLight);

        sunLight = new THREE.DirectionalLight(0xffe2b0, 1.12);
        sunLight.position.set(16, 26, 12);
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.width = 2048;
        sunLight.shadow.mapSize.height = 2048;
        sunLight.shadow.bias = -0.0005;
        sunLight.shadow.camera.near = 2;
        sunLight.shadow.camera.far = 65;
        d = 15;
        sunLight.shadow.camera.left = -d;
        sunLight.shadow.camera.right = d;
        sunLight.shadow.camera.top = d;
        sunLight.shadow.camera.bottom = -d;
        scene.add(sunLight);
}
