import { renderer } from './renderer.js';
import { clothTex, leatherTex, metalTex } from './textures.js';

export let hang, GEO, steel, darkSteel, canvasTex, mailTex, mail, capeMats, capeMat, leather, brass, slit, blobMat, cloth, TEAM, FFA_N;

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
        pauldron: new THREE.SphereGeometry(0.128, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(1.08, 0.7, 1.16),
        pauldron2: new THREE.CylinderGeometry(0.136, 0.154, 0.05, 12, 1, true).scale(1.04, 1, 1.12),
        pauldron3: new THREE.CylinderGeometry(0.146, 0.152, 0.046, 12, 1, true).scale(1, 1, 1.08),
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
        skirt: new THREE.CylinderGeometry(0.2, 0.32, 0.44, 22, 1, true).scale(1, 1, 0.8),
        belt: new THREE.TorusGeometry(0.198, 0.026, 8, 28).rotateX(Math.PI / 2).scale(1, 1, 0.8),
        // خوذة باشنيت مدببة
        helmet: new THREE.LatheGeometry(
            [
                [0.122, 0],
                [0.136, 0.03],
                [0.142, 0.2],
                [0.134, 0.3],
                [0.106, 0.338],
                [0.001, 0.352]
            ].map(p => new THREE.Vector2(p[0], p[1])),
            16
        ).scale(1, 1, 1.06),
        helmBand: new THREE.CylinderGeometry(0.147, 0.147, 0.028, 16, 1, true).scale(1, 1, 1.06),
        helmRidge: new THREE.BoxGeometry(0.022, 0.042, 0.28),
        visor: new THREE.BoxGeometry(0.19, 0.04, 0.028),
        visorSlit: new THREE.BoxGeometry(0.19, 0.022, 0.018),
        nose: new THREE.BoxGeometry(0.026, 0.22, 0.02),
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
        gorget: new THREE.CylinderGeometry(0.086, 0.102, 0.074, 14),
        feather: new THREE.ConeGeometry(0.016, 0.32, 5).translate(0, 0.16, 0),
        blob: new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2)
    };
    steel = new THREE.MeshStandardMaterial({
        color: 0x8e949c,
        metalness: 0.84,
        roughness: 0.46,
        map: metalTex.map,
        roughnessMap: metalTex.roughnessMap,
        normalMap: metalTex.normalMap,
        normalScale: new THREE.Vector2(0.38, 0.38),
        envMapIntensity: 1.15
    });
    darkSteel = new THREE.MeshStandardMaterial({
        color: 0x4a4e54,
        metalness: 0.8,
        roughness: 0.5,
        map: metalTex.map,
        roughnessMap: metalTex.roughnessMap,
        envMapIntensity: 1.05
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
        g.fillStyle = '#2c2e32';
        g.fillRect(0, 0, 64, 64);
        g.strokeStyle = '#7a8088';
        g.lineWidth = 2;
        for (let y = 0; y <= 64; y += 8)
            for (let x = 0; x <= 64; x += 10) {
                g.beginPath();
                g.arc(x + (y % 16 ? 5 : 0), y, 4.2, 0, Math.PI * 2);
                g.stroke();
            }
    });
    mailTex.wrapS = mailTex.wrapT = THREE.RepeatWrapping;
    mailTex.repeat.set(3, 2);
    mail = new THREE.MeshStandardMaterial({ map: mailTex, metalness: 0.58, roughness: 0.58 });
    capeMats = new Map();
    capeMat = col => {
        let m = capeMats.get(col);
        if (m) return m;
        const tex = canvasTex(256, 512, (g, w, h) => {
            g.fillStyle = '#' + col.color.getHexString();
            g.fillRect(0, 0, w, h);
            for (let x = 0; x < w; x += 4) {
                const v = Math.sin((x / w) * Math.PI * 7);
                g.fillStyle = v > 0 ? `rgba(255,255,255,${v * 0.06})` : `rgba(0,0,0,${-v * 0.22})`;
                g.fillRect(x, 0, 4, h);
            }
            g.strokeStyle = '#a88848';
            g.lineWidth = 12;
            g.strokeRect(10, 6, w - 20, h - 18);
            g.fillStyle = '#b89858';
            g.beginPath();
            g.moveTo(64, 120);
            g.lineTo(192, 120);
            g.lineTo(192, 200);
            g.quadraticCurveTo(186, 280, 128, 318);
            g.quadraticCurveTo(70, 280, 64, 200);
            g.closePath();
            g.fill();
            g.fillStyle = '#' + col.color.getHexString();
            g.fillRect(116, 136, 24, 156);
            g.fillRect(80, 176, 96, 24);
        });
        m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide });
        capeMats.set(col, m);
        return m;
    };
    leather = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, map: leatherTex.map, roughness: 0.86, metalness: 0.04, normalMap: leatherTex.normalMap });
    brass = new THREE.MeshStandardMaterial({ color: 0xb08a42, metalness: 0.86, roughness: 0.38, envMapIntensity: 1.25 });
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
    TEAM = {
        blue: { main: cloth(0x2a4060, 0x1a2838), alt: cloth(0x3a5870, 0x1c303c), spark: 0xc8b48a, trail: [0.62, 0.7, 0.82], fall: '#c4a090' },
        red: { main: cloth(0x6a3030, 0x3a1818), alt: cloth(0x7a4a28, 0x3a2414), spark: 0xd0a070, trail: [0.82, 0.52, 0.38], fall: '#d8c090' },
        p1: { main: cloth(0x6a3030, 0x3a1818), alt: cloth(0x7a4a28, 0x3a2414), spark: 0xd0a070, trail: [0.82, 0.52, 0.38], fall: '#d8c090' },
        p2: { main: cloth(0x3a5434, 0x1c2a18), alt: cloth(0x4e6840, 0x243420), spark: 0xb8c090, trail: [0.55, 0.72, 0.5], fall: '#b8c8a8' },
        p3: { main: cloth(0x4a3458, 0x241828), alt: cloth(0x5c4468, 0x2c2034), spark: 0xb8a0c0, trail: [0.68, 0.55, 0.78], fall: '#c8b8d0' },
        p4: { main: cloth(0x6a4a28, 0x342410), alt: cloth(0x7a5a30, 0x3a2a14), spark: 0xd0b070, trail: [0.82, 0.68, 0.4], fall: '#d8c090' },
        p5: { main: cloth(0x2c5058, 0x14282c), alt: cloth(0x3a646c, 0x1c3438), spark: 0xa8c4c0, trail: [0.5, 0.72, 0.74], fall: '#b0ccc8' },
        p6: { main: cloth(0x5c4a30, 0x2c2414), alt: cloth(0x6e5a38, 0x342818), spark: 0xc8b080, trail: [0.78, 0.7, 0.48], fall: '#d8c090' }
    };
    FFA_N = 6;
}
