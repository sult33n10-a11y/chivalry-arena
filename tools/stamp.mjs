// Writes hashed copies of the game files and an index that loads them.
// The source tree stays unbuilt; run `node tools/stamp.mjs` before publishing.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'dist');
const hash = buf => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
const skip = /^(dist|tests|server|tools|docs|node_modules|\.git)\//;

fs.rmSync(out, { recursive: true, force: true });

const files = [];
const walk = dir => {
    for (const name of fs.readdirSync(dir)) {
        if (name.startsWith('.')) continue;
        const full = path.join(dir, name);
        const rel = path.relative(root, full).split(path.sep).join('/');
        if (skip.test(rel + (fs.statSync(full).isDirectory() ? '/' : ''))) continue;
        if (fs.statSync(full).isDirectory()) walk(full);
        else if (rel !== 'index.html' && rel !== 'sw.js') files.push(rel);
    }
};
walk(root);

const map = new Map();
for (const rel of files) {
    const buf = fs.readFileSync(path.join(root, rel));
    const ext = path.extname(rel);
    map.set(rel, ext ? rel.slice(0, -ext.length) + '.' + hash(buf) + ext : rel + '.' + hash(buf));
}

const hashedOf = (fromRel, spec) => {
    if (!spec.startsWith('.')) return spec;
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), spec));
    const hashed = map.get(resolved);
    if (!hashed) return spec;
    let rel = path.posix.relative(path.posix.dirname(map.get(fromRel) || fromRel), hashed);
    if (!rel.startsWith('.')) rel = './' + rel;
    return rel;
};

for (const rel of files) {
    const destRel = map.get(rel);
    const dest = path.join(out, destRel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (!rel.endsWith('.js') && !rel.endsWith('.css')) {
        fs.copyFileSync(path.join(root, rel), dest);
        continue;
    }
    let text = fs.readFileSync(path.join(root, rel), 'utf8');
    text = text.replace(/(from\s+|import\s*\(\s*)(['"])(\.[^'"]+)\2/g, (_, a, q, spec) => a + q + hashedOf(rel, spec) + q);
    text = text.replace(/url\((['"]?)([^'")]+)\1\)/g, (all, q, spec) => (spec.startsWith('.') ? `url(${q}${hashedOf(rel, spec)}${q})` : all));
    fs.writeFileSync(dest, text);
}

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace(/(href|src)="([^"]+)"/g, (all, attr, spec) => (map.has(spec) ? `${attr}="${map.get(spec)}"` : all));
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), html);

const manifest = { files: ['index.html', ...map.values()] };
fs.writeFileSync(path.join(out, 'asset-manifest.json'), JSON.stringify(manifest));
let sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
sw = sw.replace("const CACHE = 'fursan-v7';", `const CACHE = 'fursan-${hash(JSON.stringify(manifest))}';`);
sw = sw.replace('const PRECACHE = [];', `const PRECACHE = ${JSON.stringify(['./', './index.html', ...manifest.files.map(f => './' + f)])};`);
fs.writeFileSync(path.join(out, 'sw.js'), sw);
console.log('stamped', map.size, 'files into dist/');
