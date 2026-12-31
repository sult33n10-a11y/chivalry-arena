import { scene } from './renderer.js';
import { fbm, hash2, sandTex, stoneTex, woodTex } from './textures.js';

export let ARENA_RADIUS, torchLights, torchFlames, sandRipples, voxelBlocks, obstaclePillars, rayTraceUniforms, rayPoolMat;


        // 27. Terrain3D Height Sampling Function
        export function getTerrainHeight(x, z) {
            const r = Math.hypot(x, z);
            const bowl = Math.max(0, (r - 8.5) * 0.08);
            const n = (fbm(x * 0.22 + 10, z * 0.22 + 10) - 0.5) * 0.22;
            return bowl + n;
        }

        export function buildArena() {
            // 27. Terrain3D displaced circular ground mesh
            const floorGeo = new THREE.PlaneGeometry((ARENA_RADIUS + 2) * 2, (ARENA_RADIUS + 2) * 2, 64, 64);
            floorGeo.rotateX(-Math.PI / 2);
            const posAttr = floorGeo.attributes.position;
            for (let i = 0; i < posAttr.count; i++) {
                const vx = posAttr.getX(i);
                const vz = posAttr.getZ(i);
                posAttr.setY(i, getTerrainHeight(vx, vz));
            }
            floorGeo.computeVertexNormals();
            const tint = new Float32Array(posAttr.count * 3);
            for (let i = 0; i < posAttr.count; i++) {
                const v = 0.42 + fbm(posAttr.getX(i) * 0.55 + 40, posAttr.getZ(i) * 0.55 + 40) * 0.38;
                tint.set([Math.min(1.0, v * 1.0), Math.min(1.0, v * 0.92), Math.min(1.0, v * 0.82)], i * 3);
            }
            floorGeo.setAttribute('color', new THREE.BufferAttribute(tint, 3));
            // 2. PBR Material + 14. Displacement + 15. Normal + 16. Roughness
            const floorMat = new THREE.MeshStandardMaterial({
                color: 0x9a7450,
                vertexColors: true,
                roughness: 0.94,
                metalness: 0.04,
                normalMap: sandTex.normalMap,
                roughnessMap: sandTex.roughnessMap,
                displacementMap: sandTex.dispMap,
                displacementScale: 0.03
            });
            const floor = new THREE.Mesh(floorGeo, floorMat);
            floor.receiveShadow = true;
            scene.add(floor);

            // 23. Recast Navigation Obstacles (Arena stone pillars to navigate around)
            const stonePillarMat = new THREE.MeshStandardMaterial({
                color: 0x6b645c,
                roughness: 0.85,
                normalMap: stoneTex.normalMap,
                roughnessMap: stoneTex.roughnessMap
            });
            obstaclePillars.forEach(p => {
                const colMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 3.2, 12), stonePillarMat);
                colMesh.position.set(p.x, 1.5, p.z);
                colMesh.castShadow = true;
                colMesh.receiveShadow = true;
                scene.add(colMesh);
            });

            // 1. Instancing: Wooden palisade stakes + spectator silhouettes + rocks
            const woodMat = new THREE.MeshStandardMaterial({ color: 0x4f3622, roughness: 0.9, normalMap: woodTex.normalMap });
            const stakeCount = 64;
            const stakeMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.45, 3.25, 0.45), woodMat, stakeCount);
            stakeMesh.castShadow = true;
            stakeMesh.receiveShadow = true;
            const dummy = new THREE.Object3D();
            for (let i = 0; i < stakeCount; i++) {
                const angle = (i / stakeCount) * Math.PI * 2;
                const r = ARENA_RADIUS + 0.45;
                dummy.position.set(Math.cos(angle) * r, 1.55 + (hash2(i, 1) * 0.25), Math.sin(angle) * r);
                dummy.rotation.set(0, -angle + Math.PI / 2, (hash2(i, 2) - 0.5) * 0.06);
                dummy.scale.set(1, 0.9 + hash2(i, 3) * 0.25, 1);
                dummy.updateMatrix();
                stakeMesh.setMatrixAt(i, dummy.matrix);
            }
            scene.add(stakeMesh);

            // Instanced Rocks
            const rockCount = 40;
            const rockMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.32, 1), stonePillarMat, rockCount);
            for (let i = 0; i < rockCount; i++) {
                const angle = (i / rockCount) * Math.PI * 2 + 0.1;
                const r = ARENA_RADIUS - 0.7 - hash2(i, 5) * 1.1;
                const rx = Math.cos(angle) * r;
                const rz = Math.sin(angle) * r;
                dummy.position.set(rx, getTerrainHeight(rx, rz) + 0.12, rz);
                dummy.rotation.set(hash2(i, 6) * 3, hash2(i, 7) * 3, 0);
                const s = 0.6 + hash2(i, 8) * 1.1;
                dummy.scale.set(s, s * 0.65, s);
                dummy.updateMatrix();
                rockMesh.setMatrixAt(i, dummy.matrix);
            }
            scene.add(rockMesh);

            // Instanced distant spectator knights
            const specCount = 24;
            const specMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.34, 1.7, 6), new THREE.MeshStandardMaterial({ color: 0x3b3530, roughness: 0.8 }), specCount);
            for (let i = 0; i < specCount; i++) {
                const angle = (i / specCount) * Math.PI * 2;
                const r = ARENA_RADIUS + 2.2;
                dummy.position.set(Math.cos(angle) * r, 3.85, Math.sin(angle) * r);
                dummy.rotation.set(0, -angle, 0);
                dummy.scale.set(1, 1, 1);
                dummy.updateMatrix();
                specMesh.setMatrixAt(i, dummy.matrix);
            }
            scene.add(specMesh);

            // 19. Subsurface Scattering style banners (cloth sheen/translucency tint)
            const blueBannerMat = new THREE.MeshPhysicalMaterial({ color: 0x1d4ed8, roughness: 0.72, sheen: new THREE.Color(0x2f5c9c), side: THREE.DoubleSide });
            const redBannerMat = new THREE.MeshPhysicalMaterial({ color: 0xb91c1c, roughness: 0.72, sheen: new THREE.Color(0x9c4040), side: THREE.DoubleSide });

            // Torches, pillars, banners & 9. Volumetric Light shafts
            const segments = 32;
            for (let i = 0; i < segments; i += 4) {
                const angle = (i / segments) * Math.PI * 2;
                const px = Math.cos(angle) * (ARENA_RADIUS + 0.55);
                const pz = Math.sin(angle) * (ARENA_RADIUS + 0.55);
                const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 5.2, 1.3), stonePillarMat);
                pillar.position.set(px, 2.6, pz);
                pillar.rotation.y = -angle;
                pillar.castShadow = true;
                scene.add(pillar);

                // 8. Emission Torch & Brazier
                const tx = Math.cos(angle) * (ARENA_RADIUS - 0.15);
                const tz = Math.sin(angle) * (ARENA_RADIUS - 0.15);
                const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.16, 0.35, 8), new THREE.MeshStandardMaterial({ color: 0x22201e, metalness: 0.85, roughness: 0.35 }));
                bowl.position.set(tx, 3.45, tz);
                scene.add(bowl);

                const flame = new THREE.Mesh(
                    new THREE.ConeGeometry(0.22, 0.58, 7),
                    new THREE.MeshBasicMaterial({ color: 0xffaa33 })
                );
                flame.position.set(tx, 3.85, tz);
                scene.add(flame);
                torchFlames.push({ mesh: flame, baseY: 3.85, phase: Math.random() * Math.PI * 2 });

                const tLight = new THREE.PointLight(0xff8c33, 1.35, 13);
                tLight.position.set(tx, 4.1, tz);
                scene.add(tLight);
                torchLights.push({ light: tLight, phase: Math.random() * Math.PI * 2 });

                const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.4, 8), woodMat);
                pole.position.set(Math.cos(angle) * (ARENA_RADIUS - 0.05), 1.9, Math.sin(angle) * (ARENA_RADIUS - 0.05));
                scene.add(pole);
                const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 2.7), (i < 16) ? blueBannerMat : redBannerMat);
                banner.position.set(Math.cos(angle) * (ARENA_RADIUS - 0.32), 1.95, Math.sin(angle) * (ARENA_RADIUS - 0.32));
                banner.rotation.y = -angle + Math.PI / 2;
                scene.add(banner);
            }

            // 24. Voxel Tools: Mini destructible/buildable wooden crate cluster
            const voxelMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.88, normalMap: woodTex.normalMap });
            const startCoords = [[-8.5, 0, -5], [-7.9, 0, -5], [-8.2, 0.6, -5]];
            startCoords.forEach(c => spawnVoxelBlock(c[0], c[1] + 0.3, c[2], voxelMat));

            // Distant castle wall (stone) + battlements
            const wallBack = new THREE.Mesh(new THREE.CylinderGeometry(28, 30, 14, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x3a332a, side: THREE.BackSide, roughness: 0.96, normalMap: stoneTex.normalMap, roughnessMap: stoneTex.roughnessMap }));
            wallBack.position.y = 5;
            wallBack.receiveShadow = true;
            scene.add(wallBack);
            const merlons = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 1.6, 1.6), stonePillarMat, 28);
            for (let i = 0; i < 28; i++) {
                const a = (i / 28) * Math.PI * 2;
                dummy.position.set(Math.cos(a) * 29, 12.7, Math.sin(a) * 29);
                dummy.rotation.set(0, -a, 0);
                dummy.updateMatrix();
                merlons.setMatrixAt(i, dummy.matrix);
            }
            scene.add(merlons);
        }

        export function spawnVoxelBlock(x, y, z, mat) {
            const box = new THREE.Mesh(
                new THREE.BoxGeometry(0.58, 0.58, 0.58),
                mat || new THREE.MeshStandardMaterial({ color: 0x9a6534, roughness: 0.85, normalMap: woodTex.normalMap })
            );
            box.position.set(x, y, z);
            box.castShadow = true;
            box.receiveShadow = true;
            scene.add(box);
            voxelBlocks.push(box);
        }

export function setup1() {
        ARENA_RADIUS = 13.5;
        torchLights = [];
        torchFlames = [];
        sandRipples = [];
        voxelBlocks = [];
        obstaclePillars = [
            new THREE.Vector3(-6.2, 0, 0),
            new THREE.Vector3(6.2, 0, 0)
        ];

        // 3. Ray Tracing (Shader-based raymarched reflective pool)
        rayTraceUniforms = {
            uTime: { value: 0 },
            uSunDir: { value: new THREE.Vector3(0.55, 0.36, 0.42).normalize() }
        };
        rayPoolMat = new THREE.ShaderMaterial({
            transparent: true,
            uniforms: rayTraceUniforms,
            vertexShader: `
                varying vec3 vWorld;
                void main() {
                    vec4 wp = modelMatrix * vec4(position, 1.0);
                    vWorld = wp.xyz;
                    gl_Position = projectionMatrix * viewMatrix * wp;
                }
            `,
            fragmentShader: `
                uniform float uTime;
                uniform vec3 uSunDir;
                varying vec3 vWorld;
                void main() {
                    vec3 ro = cameraPosition;
                    vec3 rd = normalize(vWorld - ro);
                    float wave = sin(vWorld.x * 3.5 + uTime * 2.2) * cos(vWorld.z * 3.1 - uTime * 1.8) * 0.04;
                    vec3 n = normalize(vec3(wave, 1.0, wave));
                    vec3 refl = reflect(rd, n);
                    float spec = pow(max(dot(refl, uSunDir), 0.0), 42.0);
                    float fresnel = pow(1.0 - max(dot(-rd, n), 0.0), 3.0);
                    vec3 col = mix(vec3(0.14, 0.19, 0.24), vec3(0.95, 0.78, 0.52), fresnel * 0.55) + vec3(1.0, 0.9, 0.7) * spec;
                    gl_FragColor = vec4(col, 0.55 + fresnel * 0.35);
                }
            `
        });

        buildArena();
}
