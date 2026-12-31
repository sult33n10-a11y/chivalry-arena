import { clamp, lerp } from '../core/math.js';

export let UP, DOWN, pose, mirror, rightSwing, POSES, ikDir, ikPole, ikMid, ikEnd, ikTmp;

        export function blendPose(out, a, b, k) {
            out.p.lerpVectors(a.p, b.p, k);
            out.d.lerpVectors(a.d, b.d, k);
            if (out.d.lengthSq() < 1e-4) out.d.set(0, 1, 0);
            out.d.normalize();
            out.tw = lerp(a.tw, b.tw, k);
            out.ln = lerp(a.ln, b.ln, k);
        }
        export function solveLimb(upper, lower, from, target, l1, l2, pole) {
            ikDir.subVectors(target, from);
            const dist = clamp(ikDir.length(), 0.08, l1 + l2 - 0.004);
            ikDir.normalize();
            const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
            const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
            ikPole.copy(pole).addScaledVector(ikDir, -pole.dot(ikDir)).normalize();
            ikMid.copy(from).addScaledVector(ikDir, along).addScaledVector(ikPole, h);
            ikEnd.copy(from).addScaledVector(ikDir, dist);
            upper.position.copy(from);
            upper.quaternion.setFromUnitVectors(DOWN, ikTmp.subVectors(ikMid, from).normalize());
            lower.position.copy(ikMid);
            lower.quaternion.setFromUnitVectors(DOWN, ikTmp.subVectors(ikEnd, ikMid).normalize());
        }

export function setup1() {
        UP = new THREE.Vector3(0, 1, 0);
        DOWN = new THREE.Vector3(0, -1, 0);

        // وضعيات السيف في فضاء الجذع: p موضع القبضة، d اتجاه النصل، tw لفّ الجذع، ln ميله
        pose = (p, d, tw = 0, ln = 0) => ({ p: new THREE.Vector3(...p), d: new THREE.Vector3(...d).normalize(), tw, ln });
        mirror = a => pose([-a.p.x, a.p.y, a.p.z], [-a.d.x, a.d.y, a.d.z], -a.tw, a.ln);
        rightSwing = {
            wind: pose([-0.40, 0.52, 0.12], [-0.80, 0.48, -0.36], -0.62, 0.02),
            mid:  pose([0.02, 0.36, 0.62],  [0.05, 0.06, 1.0], 0.05, 0.12),
            end:  pose([0.40, 0.20, 0.34],  [0.95, -0.18, 0.25], 0.62, 0.10)
        };
        POSES = {
            guard: pose([-0.14, 0.16, 0.42], [0.16, 0.86, 0.48], -0.22, 0.05),
            parry: pose([-0.16, 0.38, 0.52], [0.90, 0.42, 0.10], 0, -0.03),
            hit:   pose([-0.36, 0.08, 0.26], [-0.62, 0.15, 0.70], 0.35, -0.22),
            stun:  pose([-0.38, -0.08, 0.22], [-0.45, -0.72, 0.50], 0.20, 0.34),
            heal:  pose([-0.10, 0.02, 0.34], [-0.50, -0.60, 0.62], 0.10, 0.26),
            right: rightSwing,
            left: { wind: mirror(rightSwing.wind), mid: mirror(rightSwing.mid), end: mirror(rightSwing.end) },
            overhead: {
                wind: pose([-0.08, 0.92, 0.06], [0.02, 0.55, -0.83], -0.12, -0.16),
                mid:  pose([-0.04, 0.72, 0.50], [0, 0.55, 0.83], 0, 0.12),
                end:  pose([0.0, 0.05, 0.56],   [0, -0.42, 0.90], 0.08, 0.36)
            },
            thrust: {
                wind: pose([-0.36, 0.36, 0.06], [0.12, 0.05, 1.0], -0.55, 0),
                mid:  pose([-0.10, 0.42, 0.50], [0.04, 0.02, 1.0], 0, 0.14),
                end:  pose([0.0, 0.44, 0.66],   [0, 0, 1.0], 0.32, 0.24)
            }
        };

        // عظمة ثنائية بحل IK تحليلي (تُستخدم للذراعين والساقين)
        ikDir = new THREE.Vector3();
        ikPole = new THREE.Vector3();
        ikMid = new THREE.Vector3();
        ikEnd = new THREE.Vector3();
        ikTmp = new THREE.Vector3();
}
