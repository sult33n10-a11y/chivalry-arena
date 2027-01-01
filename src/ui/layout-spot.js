// Places the crouch button for a save that predates it. Sizes match src/ui/styles.css.
export const CONTROL_DANGER = { x0: 0.3, x1: 0.7, y0: 0.25, y1: 0.66 };

export function buttonHalf(id, screenW) {
    const w = screenW || 0;
    if (id === 'joystick-zone') {
        if (w <= 380) return 42;
        if (w >= 900) return 75;
        if (w <= 720) return 48;
        return 61;
    }
    if (w <= 380) return 26;
    if (w <= 480) return 27;
    if (w >= 900) return 41;
    const sm = w >= 640;
    const px = {
        'btn-swap-lock': sm ? 64 : 56,
        'btn-bandage': sm ? 68 : 58,
        'btn-overhead': sm ? 68 : 58,
        'btn-side-slash': sm ? 72 : 62,
        'btn-thrust': sm ? 72 : 62,
        'btn-parry': sm ? 70 : 60,
        'btn-dash': sm ? 64 : 56,
        'btn-crouch': sm ? 64 : 56
    };
    return (px[id] || 60) / 2;
}

// Nearest free centre to dodge. `half` is the unscaled pixel radius of each button.
export function crouchSpot(spots, half, screen) {
    const w = screen.w,
        h = screen.h,
        dash = spots['btn-dash'];
    const scale = dash?.s || 1;
    const me = (half['btn-crouch'] ?? buttonHalf('btn-crouch', w)) * scale;
    const others = [];
    for (const [id, q] of Object.entries(spots)) {
        if (id === 'btn-crouch' || !q || !Number.isFinite(q.x) || !Number.isFinite(q.y)) continue;
        others.push({ x: q.x * w, y: q.y * h, r: (half[id] ?? buttonHalf(id, w)) * (q.s || 1) });
    }
    const blocked = (x, y) => {
        if (x < me || y < me || x > w - me || y > h - me) return true;
        const nx = x / w,
            ny = y / h,
            d = CONTROL_DANGER;
        const nearestX = Math.min(Math.max(nx, d.x0), d.x1),
            nearestY = Math.min(Math.max(ny, d.y0), d.y1);
        if (Math.hypot((nx - nearestX) * w, (ny - nearestY) * h) < me - 1) return true;
        for (const c of others) if (Math.hypot(x - c.x, y - c.y) < me + c.r - 1) return true;
        return false;
    };
    const cx = (dash ? dash.x : 0.8) * w,
        cy = (dash ? dash.y : 0.86) * h;
    const dashR = dash ? (half['btn-dash'] ?? buttonHalf('btn-dash', w)) * (dash.s || 1) : me;
    const steps = 32;
    for (let rad = Math.max(4, me + dashR - 1), guard = 0; rad <= Math.max(w, h) && guard < 400; rad += 3, guard++) {
        let pick = null;
        for (let i = 0; i < steps; i++) {
            const a = (i / steps) * Math.PI * 2,
                x = cx + Math.cos(a) * rad,
                y = cy + Math.sin(a) * rad;
            if (blocked(x, y)) continue;
            const prefer = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
            if (!pick || prefer < pick.prefer) pick = { x, y, prefer };
        }
        if (pick) return { x: pick.x / w, y: pick.y / h, s: scale };
    }
    return { x: dash ? dash.x : 0.9, y: Math.min(0.94, (dash ? dash.y : 0.86) + 0.12), s: scale };
}
