import { renderer } from './renderer.js';
import { metalTex } from './textures.js';

export let hang, GEO, steel, darkSteel, canvasTex, mailTex, mail, capeMats, capeMat, leather, brass, slit, blobMat, cloth, TEAM, FFA_N;

export function setup1() {
    // ---------- هندسة مشتركة بين كل الفرسان ----------
    hang = (geo, len) => geo.translate(0, -len / 2, 0);
    GEO = {
        upperArm: hang(new THREE.CylinderGeometry(0.078, 0.064, 0.36, 8), 0.36),
        foreArm: hang(new THREE.CylinderGeometry(0.086, 0.052, 0.36, 8), 0.36),
        thigh: hang(new THREE.CylinderGeometry(0.112, 0.078, 0.46, 8), 0.46),
        shin: hang(new THREE.CylinderGeometry(0.094, 0.052, 0.46, 8), 0.46),
        joint: new THREE.OctahedronGeometry(0.075, 1),
        hand: new THREE.BoxGeometry(0.095, 0.11, 0.095),
        foot: new THREE.BoxGeometry(0.15, 0.11, 0.36).translate(0, 0.055, 0.08),
        // دروع متعددة الطبقات
        pauldron: new THREE.SphereGeometry(0.135, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1.1, 0.72, 1.2),
        pauldron2: new THREE.CylinderGeometry(0.142, 0.162, 0.055, 10, 1, true).scale(1.05, 1, 1.15),
        pauldron3: new THREE.CylinderGeometry(0.152, 0.158, 0.05, 10, 1, true).scale(1, 1, 1.1),
        rondel: new THREE.TorusGeometry(0.142, 0.014, 6, 16).rotateX(Math.PI / 2).scale(1.1, 1, 1.2),
        elbow: new THREE.SphereGeometry(0.085, 14, 10).scale(1, 1, 0.62),
        knee: new THREE.SphereGeometry(0.105, 14, 10).scale(1, 1, 0.64),
        // صدر مدرّج بخصر مشدود
        chest: new THREE.LatheGeometry(
            [
                [0.001, 0],
                [0.185, 0],
                [0.215, 0.04],
                [0.245, 0.14],
                [0.26, 0.26],
                [0.268, 0.36],
                [0.25, 0.44],
                [0.195, 0.5],
                [0.175, 0.55],
                [0.19, 0.6],
                [0.125, 0.64],
                [0.001, 0.65]
            ].map(p => new THREE.Vector2(p[0], p[1])),
            32
        ).scale(1, 1, 0.78),
        skirt: new THREE.CylinderGeometry(0.22, 0.345, 0.44, 24, 1, true).scale(1, 1, 0.82),
        belt: new THREE.TorusGeometry(0.205, 0.03, 8, 32).rotateX(Math.PI / 2).scale(1, 1, 0.82),
        // خوذة باشنيت مدببة
        helmet: new THREE.LatheGeometry(
            [
                [0.128, 0],
                [0.142, 0.03],
                [0.148, 0.2],
                [0.14, 0.3],
                [0.112, 0.338],
                [0.001, 0.352]
            ].map(p => new THREE.Vector2(p[0], p[1])),
            10
        ).scale(1, 1, 1.08),
        helmBand: new THREE.CylinderGeometry(0.153, 0.153, 0.032, 10, 1, true).scale(1, 1, 1.08),
        helmRidge: new THREE.BoxGeometry(0.026, 0.05, 0.3),
        visor: new THREE.BoxGeometry(0.2, 0.045, 0.03),
        visorSlit: new THREE.BoxGeometry(0.2, 0.026, 0.02),
        nose: new THREE.BoxGeometry(0.03, 0.24, 0.022),
        blade: (() => {
            const s = new THREE.Shape();
            s.moveTo(-0.05, 0);
            s.lineTo(0.05, 0);
            s.lineTo(0.034, 1.0);
            s.lineTo(0, 1.13);
            s.lineTo(-0.034, 1.0);
            s.closePath();
            return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 1 }).translate(
                0,
                0.08,
                -0.006
            );
        })(),
        guard: new THREE.BoxGeometry(0.34, 0.04, 0.05).translate(0, 0.075, 0),
        grip: new THREE.CylinderGeometry(0.022, 0.024, 0.28, 8).translate(0, -0.07, 0),
        pommel: new THREE.SphereGeometry(0.046, 12, 8).translate(0, -0.23, 0),
        gauntlet: new THREE.BoxGeometry(0.105, 0.07, 0.15).translate(0, 0, 0.03),
        bootCuff: new THREE.CylinderGeometry(0.08, 0.09, 0.14, 12).translate(0, 0.06, -0.02),
        fuller: new THREE.BoxGeometry(0.02, 0.92, 0.016).translate(0, 0.6, 0.006),
        quillon: new THREE.SphereGeometry(0.035, 12, 8),
        gorget: new THREE.CylinderGeometry(0.09, 0.108, 0.08, 14),
        feather: new THREE.ConeGeometry(0.018, 0.34, 5).translate(0, 0.17, 0),
        blob: new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2)
    };
    steel = new THREE.MeshStandardMaterial({
        color: 0xa9b4c4,
        metalness: 0.9,
        roughness: 0.4,
        roughnessMap: metalTex.roughnessMap,
        normalMap: metalTex.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        envMapIntensity: 1.5,
        flatShading: true
    });
    darkSteel = new THREE.MeshStandardMaterial({ color: 0x4d5562, metalness: 0.85, roughness: 0.45, envMapIntensity: 1.3, flatShading: true });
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
        g.fillStyle = '#2a2d33';
        g.fillRect(0, 0, 64, 64);
        g.strokeStyle = '#8d949f';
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
    mail = new THREE.MeshStandardMaterial({ map: mailTex, metalness: 0.55, roughness: 0.62 });
    // عباءة بحاشية ذهبية وشعار تظهر بوضوح من كاميرا اللعب
    capeMats = new Map();
    capeMat = col => {
        let m = capeMats.get(col);
        if (m) return m;
        const tex = canvasTex(256, 512, (g, w, h) => {
            g.fillStyle = '#' + col.color.getHexString();
            g.fillRect(0, 0, w, h);
            for (let x = 0; x < w; x += 4) {
                const v = Math.sin((x / w) * Math.PI * 7);
                g.fillStyle = v > 0 ? `rgba(255,255,255,${v * 0.09})` : `rgba(0,0,0,${-v * 0.28})`;
                g.fillRect(x, 0, 4, h);
            }
            g.strokeStyle = '#d9a93f';
            g.lineWidth = 16;
            g.strokeRect(10, 6, w - 20, h - 18);
            g.fillStyle = '#e8c15a';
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
        m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide });
        capeMats.set(col, m);
        return m;
    };
    leather = new THREE.MeshStandardMaterial({ color: 0x3a2517, roughness: 0.85 });
    brass = new THREE.MeshStandardMaterial({ color: 0xe3b14a, metalness: 0.92, roughness: 0.28, envMapIntensity: 1.8 });
    slit = new THREE.MeshBasicMaterial({ color: 0x050505 });
    blobMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false });
    cloth = (c, sheen) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.78, sheen: new THREE.Color(sheen), side: THREE.DoubleSide });
    TEAM = {
        blue: { main: cloth(0x0f2f9c, 0x0c1a33), alt: cloth(0x1f6fae, 0x14283a), spark: 0x7cc4ff, trail: [0.55, 0.78, 1], fall: '#f87171' },
        red: { main: cloth(0x9c1010, 0x300c0c), alt: cloth(0xb4531a, 0x2e1a0c), spark: 0xff7a5c, trail: [1, 0.42, 0.25], fall: '#fde68a' },
        // ألوان نمط حر للجميع (كل مقاتل لون مستقل)
        p1: { main: cloth(0x9c1010, 0x300c0c), alt: cloth(0xb4531a, 0x2e1a0c), spark: 0xff7a5c, trail: [1, 0.42, 0.25], fall: '#fde68a' },
        p2: { main: cloth(0x2e7d32, 0x0f2a10), alt: cloth(0x66a04c, 0x1a3312), spark: 0x9be67a, trail: [0.55, 0.95, 0.6], fall: '#a7f3d0' },
        p3: { main: cloth(0x6a1b9a, 0x1f0b2e), alt: cloth(0x9c4dcc, 0x2a1338), spark: 0xd08bff, trail: [0.8, 0.55, 1], fall: '#e9d5ff' },
        p4: { main: cloth(0xb45309, 0x331400), alt: cloth(0xe08a2e, 0x3a1e05), spark: 0xffc46a, trail: [1, 0.72, 0.35], fall: '#fde68a' },
        p5: { main: cloth(0x0e7490, 0x06222b), alt: cloth(0x22b8cf, 0x0b2e38), spark: 0x7defff, trail: [0.5, 0.9, 1], fall: '#a5f3fc' },
        p6: { main: cloth(0x8a5a1a, 0x2a1a06), alt: cloth(0xc98a2e, 0x33200a), spark: 0xffd28a, trail: [1, 0.85, 0.4], fall: '#fde68a' }
    };
    FFA_N = 6;
}
