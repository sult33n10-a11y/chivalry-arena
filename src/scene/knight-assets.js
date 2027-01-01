import { renderer } from './renderer.js';
import { clothTex, leatherTex, metalTex } from './textures.js';

export let hang, GEO, steel, darkSteel, canvasTex, mailTex, mail, leather, brass, slit, blobMat, cloth, TEAM, FFA_N;

export function setup1() {
    // ---------- هندسة مشتركة بين كل الفرسان ----------
    hang = (geo, len) => geo.translate(0, -len / 2, 0);
    GEO = {
        upperArm: hang(new THREE.CylinderGeometry(0.072, 0.06, 0.36, 10), 0.36),
        foreArm: hang(new THREE.CylinderGeometry(0.078, 0.05, 0.36, 10), 0.36),
        thigh: hang(new THREE.CylinderGeometry(0.1, 0.074, 0.46, 10), 0.46),
        shin: hang(new THREE.CylinderGeometry(0.086, 0.05, 0.46, 10), 0.46),
        joint: new THREE.OctahedronGeometry(0.07, 1),
        hand: new THREE.BoxGeometry(0.088, 0.1, 0.09),
        foot: new THREE.BoxGeometry(0.13, 0.09, 0.32).translate(0, 0.045, 0.07),
        // دروع متعددة الطبقات
        pauldron: new THREE.SphereGeometry(0.15, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48).scale(1.18, 0.62, 1.22),
        pauldron2: new THREE.CylinderGeometry(0.148, 0.168, 0.055, 12, 1, true).scale(1.06, 1, 1.14),
        pauldron3: new THREE.CylinderGeometry(0.158, 0.17, 0.05, 12, 1, true).scale(1.02, 1, 1.1),
        pauldron4: new THREE.CylinderGeometry(0.164, 0.172, 0.042, 12, 1, true).scale(1, 1, 1.06),
        rondel: new THREE.TorusGeometry(0.136, 0.012, 6, 18).rotateX(Math.PI / 2).scale(1.08, 1, 1.16),
        elbow: new THREE.SphereGeometry(0.078, 14, 10).scale(1, 1, 0.62),
        knee: new THREE.SphereGeometry(0.096, 14, 10).scale(1, 1, 0.64),
        // صدر مدرّج بخصر مشدود
        chest: new THREE.LatheGeometry(
            [
                [0.001, 0],
                [0.168, 0],
                [0.198, 0.04],
                [0.228, 0.14],
                [0.242, 0.26],
                [0.248, 0.36],
                [0.232, 0.44],
                [0.182, 0.5],
                [0.162, 0.55],
                [0.176, 0.6],
                [0.118, 0.64],
                [0.001, 0.65]
            ].map(p => new THREE.Vector2(p[0], p[1])),
            28
        ).scale(1, 1, 0.76),
        // صفائح الورك من الفولاذ، بلا قماش يلتف على الظهر
        fauld: new THREE.CylinderGeometry(0.2, 0.255, 0.22, 16, 1, true).scale(1, 1, 0.82),
        tasset: new THREE.BoxGeometry(0.15, 0.2, 0.045),
        belt: new THREE.TorusGeometry(0.198, 0.026, 8, 28).rotateX(Math.PI / 2).scale(1, 1, 0.8),
        // خوذة مغلقة أقرب للباسنيت: جمجمة أطول وحافة جبين
        helmet: new THREE.LatheGeometry(
            [
                [0.108, 0],
                [0.126, 0.028],
                [0.138, 0.09],
                [0.142, 0.18],
                [0.136, 0.27],
                [0.118, 0.34],
                [0.078, 0.4],
                [0.028, 0.445],
                [0.001, 0.46]
            ].map(p => new THREE.Vector2(p[0], p[1])),
            24
        ).scale(1, 1.04, 1.16),
        helmBand: new THREE.CylinderGeometry(0.146, 0.146, 0.028, 20, 1, true).scale(1, 1, 1.1),
        helmRidge: new THREE.BoxGeometry(0.018, 0.042, 0.34),
        brow: new THREE.BoxGeometry(0.25, 0.032, 0.055),
        visor: new THREE.BoxGeometry(0.2, 0.11, 0.03),
        visorSlit: new THREE.BoxGeometry(0.19, 0.014, 0.02),
        nose: new THREE.BoxGeometry(0.024, 0.17, 0.024),
        cheek: new THREE.BoxGeometry(0.04, 0.12, 0.09),
        greave: new THREE.BoxGeometry(0.09, 0.34, 0.04),
        blade: (() => {
            const s = new THREE.Shape();
            s.moveTo(-0.046, 0);
            s.lineTo(0.046, 0);
            s.lineTo(0.03, 1.0);
            s.lineTo(0, 1.13);
            s.lineTo(-0.03, 1.0);
            s.closePath();
            return new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 1 }).translate(
                0,
                0.08,
                -0.005
            );
        })(),
        guard: new THREE.BoxGeometry(0.32, 0.034, 0.042).translate(0, 0.075, 0),
        grip: new THREE.CylinderGeometry(0.02, 0.022, 0.28, 8).translate(0, -0.07, 0),
        pommel: new THREE.SphereGeometry(0.04, 12, 8).translate(0, -0.23, 0),
        gauntlet: new THREE.BoxGeometry(0.098, 0.064, 0.14).translate(0, 0, 0.028),
        bootCuff: new THREE.CylinderGeometry(0.074, 0.084, 0.13, 12).translate(0, 0.055, -0.02),
        fuller: new THREE.BoxGeometry(0.016, 0.92, 0.012).translate(0, 0.6, 0.005),
        quillon: new THREE.SphereGeometry(0.03, 12, 8),
        gorget: new THREE.CylinderGeometry(0.1, 0.128, 0.1, 16),
        feather: new THREE.ConeGeometry(0.016, 0.32, 5).translate(0, 0.16, 0),
        blob: new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2)
    };
    steel = new THREE.MeshStandardMaterial({
        color: 0x747a80,
        metalness: 0.38,
        roughness: 0.64,
        map: metalTex.map,
        roughnessMap: metalTex.roughnessMap,
        normalMap: metalTex.normalMap,
        normalScale: new THREE.Vector2(0.62, 0.62),
        envMapIntensity: 0.12
    });
    darkSteel = new THREE.MeshStandardMaterial({
        color: 0x3e4248,
        metalness: 0.7,
        roughness: 0.58,
        map: metalTex.map,
        roughnessMap: metalTex.roughnessMap,
        envMapIntensity: 0.32
    });
    canvasTex = (w, h, draw) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        draw(c.getContext('2d'), w, h);
        const t = new THREE.CanvasTexture(c);
        t.encoding = renderer.outputEncoding;
        return t;
    };
    mailTex = canvasTex(64, 64, g => {
        g.fillStyle = '#3a3e44';
        g.fillRect(0, 0, 64, 64);
        g.strokeStyle = '#8a9098';
        g.lineWidth = 1.2;
        for (let y = 0; y <= 64; y += 5)
            for (let x = 0; x <= 64; x += 6) {
                g.beginPath();
                g.arc(x + (y % 10 ? 3 : 0), y, 2.2, 0, Math.PI * 2);
                g.stroke();
            }
    });
    mailTex.wrapS = mailTex.wrapT = THREE.RepeatWrapping;
    mailTex.repeat.set(3, 2);
    mail = new THREE.MeshStandardMaterial({ map: mailTex, metalness: 0.58, roughness: 0.58 });
    leather = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, map: leatherTex.map, roughness: 0.86, metalness: 0.04, normalMap: leatherTex.normalMap });
    brass = new THREE.MeshStandardMaterial({ color: 0xb08a42, metalness: 0.72, roughness: 0.48, envMapIntensity: 0.55 });
    slit = new THREE.MeshBasicMaterial({ color: 0x070605 });
    blobMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false });
    cloth = (c, sheen) =>
        new THREE.MeshPhysicalMaterial({
            color: c,
            map: clothTex.map,
            roughness: 0.84,
            sheen: new THREE.Color(sheen),
            side: THREE.DoubleSide
        });
    // Lambert, then put the team hue back. A warm sun must darken the folds without turning blue beige.
    const shadeCloth = shader => {
        shader.fragmentShader = shader.fragmentShader.replace(
            'gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
            'vec3 lit = outgoingLight / max(diffuseColor.rgb, vec3(0.04));\nfloat lambert = clamp(max(lit.r, max(lit.g, lit.b)), 0.0, 2.4);\nfloat wrap = lambert / (1.0 + lambert);\ngl_FragColor = vec4(diffuseColor.rgb * (0.34 + 0.5 * wrap), diffuseColor.a);'
        );
    };
    const teamCloth = c => {
        const m = new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide });
        m.toneMapped = false;
        m.onBeforeCompile = shadeCloth;
        return m;
    };
    TEAM = {
        blue: { main: teamCloth(0x1d4ed8), alt: teamCloth(0x3b82f6), spark: 0xc8b48a, trail: [0.62, 0.7, 0.82], fall: '#c4a090' },
        red: { main: teamCloth(0xdc2626), alt: teamCloth(0xea580c), spark: 0xd0a070, trail: [0.82, 0.52, 0.38], fall: '#d8c090' },
        p1: { main: teamCloth(0xdc2626), alt: teamCloth(0xea580c), spark: 0xd0a070, trail: [0.82, 0.52, 0.38], fall: '#d8c090' },
        p2: { main: teamCloth(0x3a5434), alt: teamCloth(0x4e6840), spark: 0xb8c090, trail: [0.55, 0.72, 0.5], fall: '#b8c8a8' },
        p3: { main: teamCloth(0x4a3458), alt: teamCloth(0x5c4468), spark: 0xb8a0c0, trail: [0.68, 0.55, 0.78], fall: '#c8b8d0' },
        p4: { main: teamCloth(0x6a4a28), alt: teamCloth(0x7a5a30), spark: 0xd0b070, trail: [0.82, 0.68, 0.4], fall: '#d8c090' },
        p5: { main: teamCloth(0x2c5058), alt: teamCloth(0x3a646c), spark: 0xa8c4c0, trail: [0.5, 0.72, 0.74], fall: '#b0ccc8' },
        p6: { main: teamCloth(0x5c4a30), alt: teamCloth(0x6e5a38), spark: 0xc8b080, trail: [0.78, 0.7, 0.48], fall: '#d8c090' }
    };
    FFA_N = 6;
}
