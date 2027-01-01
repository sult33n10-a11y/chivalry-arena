const live = [];

export function rememberLife(mesh, kind) {
    if (mesh) live.push({ mesh, kind, phase: live.length * 0.73 });
    return mesh;
}

export function tickLife(clock) {
    for (const item of live) {
        if (item.kind === 'banner' && item.mesh.rotation) item.mesh.rotation.y = Math.sin(clock * 1.4 + item.phase) * 0.12;
        if (item.kind === 'tree' && item.mesh.rotation) item.mesh.rotation.z = Math.sin(clock * 0.7 + item.phase) * 0.03;
    }
}

export function clearLife() {
    live.length = 0;
}
