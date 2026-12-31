import { sfx } from '../audio/sfx.js';
import { fighters } from './knight.js';
import { clamp } from '../core/math.js';
import { G } from '../core/shared.js';
import { FIGHT_RADIUS } from '../data/combat.js';
import { net } from '../net/common.js';
import { getTerrainHeight, obstaclePillars, spawnVoxelBlock, voxelBlocks } from '../scene/arena.js';
import { spawnSparks } from '../scene/particles.js';
import { scene } from '../scene/renderer.js';
import { popup } from '../ui/hud.js';


        // ============================================================
        // 5. التصادم والمتاريس الخشبية
        // ============================================================
        export function pushOut(k, x, z, r) {
            const dx = k.pos.x - x, dz = k.pos.z - z, d = Math.hypot(dx, dz) || 0.001;
            if (d < r) { k.pos.x = x + dx / d * r; k.pos.z = z + dz / d * r; }
        }
        export function collide(k) {
            obstaclePillars.forEach(p => pushOut(k, p.x, p.z, 1.18));
            voxelBlocks.forEach(b => { if (b.position.y < k.pos.y + 1.6) pushOut(k, b.position.x, b.position.z, 0.72); });
            if (k.alive) for (const o of fighters) {
                if (o === k || !o.alive) continue;
                const dx = k.pos.x - o.pos.x, dz = k.pos.z - o.pos.z, d = Math.hypot(dx, dz) || 0.001;
                if (d < 1.05) { const q = (1.05 - d) / 2; k.pos.x += dx / d * q; k.pos.z += dz / d * q; o.pos.x -= dx / d * q; o.pos.z -= dz / d * q; }
            }
            const r = Math.hypot(k.pos.x, k.pos.z);
            if (r > FIGHT_RADIUS) { k.pos.x *= FIGHT_RADIUS / r; k.pos.z *= FIGHT_RADIUS / r; }
        }
        export function pillarBetween(a, b) {
            const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
            return obstaclePillars.some(p => {
                const u = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / l2, 0, 1);
                return Math.hypot(a.x + dx * u - p.x, a.z + dz * u - p.z) < 0.7;
            });
        }
        export function breakVoxel(b) {
            voxelBlocks.splice(voxelBlocks.indexOf(b), 1); scene.remove(b);
            spawnSparks(b.position, 0xb07840, 12 * G.fxScale, 5); sfx.playHitThud(false, b.position);
            voxelBlocks.forEach(o => { if (Math.hypot(o.position.x - b.position.x, o.position.z - b.position.z) < 0.4 && o.position.y > b.position.y) o.position.y -= 0.6; });
        }
        export function useVoxelTool() {
            if (G.demo || net.live || G.phase !== 'fight' || !G.player.alive) return;
            const x = G.player.pos.x + Math.sin(G.player.yaw) * 1.35, z = G.player.pos.z + Math.cos(G.player.yaw) * 1.35;
            const stack = voxelBlocks.filter(b => Math.hypot(b.position.x - x, b.position.z - z) < 0.62).sort((a, b) => b.position.y - a.position.y);
            if (stack.length >= 2) return breakVoxel(stack[0]);
            if (voxelBlocks.length >= 24) return popup('اكتملت المتاريس', '#fcd34d', G.player);
            const bx = stack[0] ? stack[0].position.x : x, bz = stack[0] ? stack[0].position.z : z;
            if (Math.hypot(bx, bz) > FIGHT_RADIUS || fighters.some(f => f !== G.player && f.alive && Math.hypot(f.pos.x - bx, f.pos.z - bz) < 0.9)) return;
            spawnVoxelBlock(bx, getTerrainHeight(bx, bz) + 0.3 + stack.length * 0.6, bz);
            voxelBlocks[voxelBlocks.length - 1].rotation.y = G.player.yaw; sfx.playKick();
        }
