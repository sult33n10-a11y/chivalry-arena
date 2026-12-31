// Connection indicator: ping, packet loss, quality in words and colour, and whether the path goes through TURN.
import { voice } from '../audio/voice.js';
import { G } from '../core/shared.js';
import { $, store } from '../core/storage.js';
import { net } from '../net/common.js';
import { ping } from '../net/rtc.js';
import { popup } from './hud.js';

let weak = false,
    relay = false,
    fps = 0,
    frames = 0;

export function quality(ms, loss) {
    if (ms > 160 || loss > 10) return { text: 'ضعيف', color: '#f87171' };
    if (ms >= 80 || loss > 3) return { text: 'متوسط', color: '#fbbf24' };
    return { text: 'جيد', color: '#4ade80' };
}
async function viaRelay() {
    for (const pc of voice.pcs.values()) {
        const stats = await pc.getStats().catch(() => null);
        if (!stats) continue;
        for (const r of stats.values())
            if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded')
                if (stats.get(r.localCandidateId)?.candidateType === 'relay') return true;
    }
    return false;
}
async function draw() {
    const box = $('net-quality'),
        showFps = store.get('show-fps', '0') === '1';
    fps = frames;
    frames = 0;
    const others = net.live ? [...ping.rtt.keys()] : [];
    const parts = [];
    if (others.length) {
        const ms = Math.max(...others.map(id => ping.get(id))),
            loss = Math.max(...others.map(id => ping.loss(id))),
            q = quality(ms, loss);
        relay = await viaRelay();
        parts.push(`${q.text} ${ms}ms`, loss ? `فقد ${loss}%` : '', relay ? 'عبر وسيط' : 'مباشر');
        box.style.color = q.color;
        const now = q.text === 'ضعيف';
        // said once per change, in the normal popup place so it does not cover the fight
        if (now !== weak && G.phase === 'fight') popup(now ? 'الاتصال ضعيف' : 'عاد الاتصال', q.color);
        weak = now;
    } else {
        weak = false;
        box.style.color = '#e5e7eb';
    }
    if (showFps) parts.push(`${fps} FPS`);
    box.textContent = parts.filter(Boolean).join(' · ');
}
export function setup1() {
    const count = () => {
        frames++;
        requestAnimationFrame(count);
    };
    requestAnimationFrame(count);
    const label = () => ($('btn-fps').textContent = store.get('show-fps', '0') === '1' ? 'عرض FPS: يعمل' : 'عرض FPS: مغلق');
    $('btn-fps').addEventListener('click', () => {
        store.set('show-fps', store.get('show-fps', '0') === '1' ? '0' : '1');
        label();
    });
    label();
    setInterval(draw, 1000);
}
