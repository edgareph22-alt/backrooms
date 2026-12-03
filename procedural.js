// procedural.js — texturas y materiales dibujados por código (sin imágenes externas).
// Lo usan los monstruos (entity.js) y las skins de jugador (avatars.js).
import * as THREE from 'three';

let detail = 512;                 // resolución base de las texturas de criaturas
const texCache = new Map();
const matCache = new Map();

// game.js lo llama con el tamaño de textura de la calidad elegida (LOW 512 / MEDIUM 1024 / HIGH 2048)
export function setCreatureDetail(px) {
    detail = ((px | 0) || 512) <= 512 ? 1024 : 2048;   // caras y calcomanías: nítidas incluso en calidad baja
}

// ---- azar con semilla: cada textura se ve igual en todos los dispositivos / sesiones ----
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let R = Math.random;
export const rnd = (a, b) => (b === undefined ? R() * a : a + R() * (b - a));

// ---- texturas ----
export function tex(key, painter, o = {}) {
    const size = o.size || detail;
    const k = `${key}@${size}`;
    if (texCache.has(k)) return texCache.get(k);
    const w = size, h = Math.max(64, Math.round(size * (o.aspect || 1)));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    R = mulberry(hash(k));
    painter(g, w, h);
    R = Math.random;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.anisotropy = 4;
    if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1]);
    texCache.set(k, t);
    return t;
}

function heightMap(map, k) {
    const src = map.image, w = src.width, h = src.height;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.drawImage(src, 0, 0);
    const img = g.getImageData(0, 0, w, h), d = img.data;
    R = mulberry(hash('h' + k));
    for (let i = 0; i < d.length; i += 4) {
        const lum = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11);
        const v = Math.max(0, Math.min(255, lum * 0.55 + 70 + (R() - 0.5) * 90));
        d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
    }
    R = Math.random;
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = map.wrapS; t.anisotropy = 4;
    return t;
}

// Material con textura: opts = { roughness, metalness, emissive, emissiveIntensity, bump, color, side, transparent }
export function smat(key, painter, opts = {}, texOpts = {}) {
    const size = texOpts.size || Math.min(detail, 1024);
    const k = `${key}@${size}`;
    if (matCache.has(k)) return matCache.get(k);
    const map = tex(key, painter, { ...texOpts, size });
    const m = new THREE.MeshStandardMaterial({
        map, roughness: opts.roughness ?? 0.85, metalness: opts.metalness ?? 0,
        color: opts.color ?? 0xffffff, side: opts.side ?? THREE.FrontSide,
        transparent: !!opts.transparent
    });
    // Relieve real: altura sacada de la textura + ruido fino (poros, tejido), no solo el color
    m.bumpMap = heightMap(map, k); m.bumpScale = (opts.bump ?? 0.25) * 1.6;
    if (opts.emissive !== undefined) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.emissiveIntensity ?? 1; if (opts.emissiveMap) m.emissiveMap = opts.emissiveMap; }
    matCache.set(k, m);
    return m;
}

// Material liso (sin textura), cacheado
export function flat(color, o = {}) {
    const k = `flat:${color}:${o.roughness ?? ''}:${o.metalness ?? ''}:${o.emissive ?? ''}:${o.opacity ?? ''}`;
    if (matCache.has(k)) return matCache.get(k);
    const m = new THREE.MeshStandardMaterial({
        color, roughness: o.roughness ?? 0.8, metalness: o.metalness ?? 0,
        transparent: o.opacity !== undefined, opacity: o.opacity ?? 1
    });
    if (o.emissive !== undefined) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.emissiveIntensity ?? 1; }
    matCache.set(k, m);
    return m;
}

export function glow(color, opacity = 1) {
    const k = `glow:${color}:${opacity}`;
    if (matCache.has(k)) return matCache.get(k);
    const m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity });
    matCache.set(k, m);
    return m;
}

// ---------------------------------------------------------------
// Pinceles reutilizables
// ---------------------------------------------------------------
export function blob(g, x, y, r, rgb, a) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}

export function grain(g, w, h, amount) {
    const img = g.getImageData(0, 0, w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;                     // no ensuciar la transparencia
        const n = (R() - 0.5) * amount; d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    g.putImageData(img, 0, 0);
}

export function veins(g, w, h, rgb, count, alpha = 0.5, width = 1.4) {
    g.lineCap = 'round';
    for (let i = 0; i < count; i++) {
        let x = rnd(w), y = rnd(h);
        g.strokeStyle = `rgba(${rgb},${alpha * rnd(0.5, 1)})`;
        g.lineWidth = Math.max(0.6, width * (w / 512) * rnd(0.5, 1.3));
        g.beginPath(); g.moveTo(x, y);
        const segs = 4 + (R() * 5 | 0);
        for (let s = 0; s < segs; s++) {
            x += rnd(-w * 0.07, w * 0.07); y += rnd(w * 0.02, w * 0.09);
            g.quadraticCurveTo(x + rnd(-w * 0.03, w * 0.03), y - w * 0.03, x, y);
            if (R() < 0.2) {                                // ramita
                g.moveTo(x, y); g.lineTo(x + rnd(-w * 0.06, w * 0.06), y + rnd(0, w * 0.05)); g.moveTo(x, y);
            }
        }
        g.stroke();
    }
}

export function scratches(g, w, h, rgb, count, alpha = 0.35) {
    g.lineCap = 'round';
    for (let i = 0; i < count; i++) {
        const x = rnd(w), y = rnd(h), l = rnd(w * 0.04, w * 0.18), a = rnd(0, Math.PI);
        g.strokeStyle = `rgba(${rgb},${alpha * rnd(0.4, 1)})`; g.lineWidth = Math.max(0.6, rnd(0.5, 1.6) * (w / 512));
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
}

// ---------------------------------------------------------------
// Ruido fractal (se repite en los bordes: sin costuras en las esferas)
// ---------------------------------------------------------------
export function fbm(w, h, cells = 4, oct = 5) {
    const out = new Float32Array(w * h); let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
        const n = cells << o, lat = new Float32Array(n * n);
        for (let i = 0; i < lat.length; i++) lat[i] = R();
        for (let y = 0; y < h; y++) {
            const gy = y / h * n, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy), ya = (y0 % n) * n, yb = ((y0 + 1) % n) * n;
            for (let x = 0; x < w; x++) {
                const gx = x / w * n, x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx), xa = x0 % n, xb = (x0 + 1) % n;
                const top = lat[ya + xa] + (lat[ya + xb] - lat[ya + xa]) * sx, bot = lat[yb + xa] + (lat[yb + xb] - lat[yb + xa]) * sx;
                out[y * w + x] += (top + (bot - top) * sy) * amp;
            }
        }
        tot += amp; amp *= 0.5;
    }
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
}
const hex = (c, fb = [60, 50, 45]) => {
    if (typeof c !== 'string') return fb;
    if (c.includes(',')) { const a = c.split(',').map(Number); return a.length >= 3 && a.every(Number.isFinite) ? a.slice(0, 3) : fb; }
    const v = parseInt(c.replace('#', ''), 16); return Number.isFinite(v) ? [(v >> 16) & 255, (v >> 8) & 255, v & 255] : fb;
};
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Piel realista: mancha base + zonas pálidas/necróticas/sangre + poros, por pixel
function realSkin(g, w, h, o) {
    const img = g.getImageData(0, 0, w, h), d = img.data;
    const A = hex(o.base), Bc = hex(o.alt || o.base), Dk = hex(o.dark || '#1c1a16'), Bl = hex(o.blood || '#5a0c0c');
    const n1 = fbm(w, h, 3, 6), n2 = fbm(w, h, 6, 5), n3 = fbm(w, h, 12, 4), n4 = fbm(w, h, 2, 4);
    for (let i = 0, p = 0; i < n1.length; i++, p += 4) {
        let c = mix(A, Bc, sstep(0.35, 0.65, n1[i]));
        c = mix(c, Dk, sstep(0.55, 0.78, n2[i]) * (o.dirt ?? 0.75));
        if (o.blood) c = mix(c, Bl, sstep(0.6, 0.72, n4[i]) * o.blood * (0.6 + n3[i] * 0.6));
        const k = 0.78 + n3[i] * 0.5;                       // poros / relieve de luz
        d[p] = Math.min(255, c[0] * k); d[p + 1] = Math.min(255, c[1] * k); d[p + 2] = Math.min(255, c[2] * k); d[p + 3] = 255;
    }
    g.putImageData(img, 0, 0);
}

// ---------------------------------------------------------------
// Superficies completas (se usan como "painter" de tex()/smat())
// ---------------------------------------------------------------
export const paint = {
    flesh: (o) => (g, w, h) => {
        g.fillStyle = o.base; g.fillRect(0, 0, w, h);
        realSkin(g, w, h, o);
        for (let i = 0; i < 16; i++) blob(g, rnd(w), rnd(h), w * rnd(0.04, 0.2), hex(o.blotch, [80, 30, 30]).join(','), rnd(0.05, 0.2));
        for (let i = 0; i < 14; i++) blob(g, rnd(w), rnd(h), w * rnd(0.02, 0.08), hex(o.dark, [30, 10, 10]).join(','), rnd(0.2, 0.5));
        if (o.vein) veins(g, w, h, hex(o.vein, [90, 40, 60]).join(','), o.veinCount ?? 26, o.veinAlpha ?? 0.5);
        if (o.scars) scratches(g, w, h, o.scars, 28, 0.55);
        grain(g, w, h, o.grain ?? 26);
    },
    cloth: (o) => (g, w, h) => {
        g.fillStyle = o.base; g.fillRect(0, 0, w, h);
        const step = Math.max(2, Math.round(w / (o.weave || 96)));
        g.fillStyle = o.line || 'rgba(0,0,0,0.12)';
        for (let x = 0; x < w; x += step * 2) g.fillRect(x, 0, step, h);
        g.fillStyle = 'rgba(255,255,255,0.045)';
        for (let y = 0; y < h; y += step * 2) g.fillRect(0, y, w, step);
        for (let i = 0; i < 30; i++) blob(g, rnd(w), rnd(h), w * rnd(0.03, 0.15), o.stain || '0,0,0', rnd(0.08, 0.3));
        if (o.tears) scratches(g, w, h, '0,0,0', 40, 0.6);
        grain(g, w, h, o.grain ?? 22);
    },
    stripes: (o) => (g, w, h) => {
        g.fillStyle = o.base; g.fillRect(0, 0, w, h);
        const n = o.count || 24, sw = w / n;
        g.fillStyle = o.line;
        for (let i = 0; i < n; i++) g.fillRect(i * sw + sw * 0.42, 0, Math.max(1, sw * 0.14), h);
        for (let i = 0; i < 16; i++) blob(g, rnd(w), rnd(h), w * rnd(0.04, 0.15), '0,0,0', rnd(0.05, 0.2));
        grain(g, w, h, 16);
    },
    camo: (o) => (g, w, h) => {
        g.fillStyle = o.colors[0]; g.fillRect(0, 0, w, h);
        for (let k = 1; k < o.colors.length; k++) {
            g.fillStyle = o.colors[k];
            for (let i = 0; i < 26; i++) {
                const x = rnd(w), y = rnd(h), rx = w * rnd(0.04, 0.14), ry = w * rnd(0.03, 0.1);
                for (const ox of [-w, 0, w]) { g.beginPath(); g.ellipse(x + ox, y, rx, ry, rnd(0, 3), 0, 7); g.fill(); }
            }
        }
        grain(g, w, h, 22);
    },
    leather: (o) => (g, w, h) => {
        g.fillStyle = o.base; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 70; i++) blob(g, rnd(w), rnd(h), w * rnd(0.03, 0.14), rnd() > 0.5 ? '0,0,0' : '255,220,170', rnd(0.06, 0.22));
        g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = Math.max(1, w / 400);
        for (let i = 0; i < 220; i++) { const x = rnd(w), y = rnd(h), l = w * rnd(0.01, 0.04); g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd(-l, l), y + rnd(-l, l)); g.stroke(); }
        scratches(g, w, h, '20,10,0', 24, 0.5);
        grain(g, w, h, 20);
    },
    metal: (o) => (g, w, h) => {
        g.fillStyle = o.base; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 40; i++) blob(g, rnd(w), rnd(h), w * rnd(0.04, 0.2), '0,0,0', rnd(0.1, 0.3));
        if (o.rust) for (let i = 0; i < 26; i++) blob(g, rnd(w), rnd(h), w * rnd(0.02, 0.1), o.rust, rnd(0.2, 0.55));
        g.strokeStyle = 'rgba(255,255,255,0.1)'; g.lineWidth = Math.max(1, w / 500);
        for (let i = 0; i < 90; i++) { const y = rnd(h); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + rnd(-3, 3)); g.stroke(); }
        scratches(g, w, h, '255,255,255', 30, 0.18);
        grain(g, w, h, 18);
    },
    fur: (o) => (g, w, h) => {
        g.fillStyle = o.base; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 40; i++) blob(g, rnd(w), rnd(h), w * rnd(0.05, 0.18), o.dark, rnd(0.15, 0.4));
        const strands = Math.floor(w * h / 90);
        for (let i = 0; i < strands; i++) {
            const x = rnd(w), y = rnd(h), l = w * rnd(0.012, 0.035);
            g.strokeStyle = rnd() > 0.5 ? `rgba(${o.light},${rnd(0.1, 0.35)})` : `rgba(${o.dark},${rnd(0.15, 0.4)})`;
            g.lineWidth = Math.max(0.6, w / 700);
            g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd(-l * 0.4, l * 0.4), y + l); g.stroke();
        }
        grain(g, w, h, 14);
    },
    latex: (o) => (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, w, h);
        gr.addColorStop(0, o.light); gr.addColorStop(0.5, o.base); gr.addColorStop(1, o.dark);
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 18; i++) blob(g, rnd(w), rnd(h), w * rnd(0.04, 0.14), '0,0,0', rnd(0.05, 0.14));
        grain(g, w, h, 8);
    },
    cardboard: () => (g, w, h) => {
        g.fillStyle = '#9a7345'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 40; i++) blob(g, rnd(w), rnd(h), w * rnd(0.04, 0.16), rnd() > 0.5 ? '60,35,10' : '210,170,110', rnd(0.1, 0.3));
        g.strokeStyle = 'rgba(70,45,15,0.28)'; g.lineWidth = Math.max(1, w / 420);
        for (let y = 0; y < h; y += Math.max(3, w / 90)) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + rnd(-1, 1)); g.stroke(); }
        // cinta adhesiva vertical al centro
        g.fillStyle = 'rgba(214,190,130,0.9)'; g.fillRect(w * 0.44, 0, w * 0.12, h);
        g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(w * 0.45, 0, w * 0.015, h);
        // sello FRÁGIL
        g.save(); g.translate(w * 0.24, h * 0.5); g.rotate(-0.12);
        g.strokeStyle = 'rgba(160,20,20,0.85)'; g.fillStyle = 'rgba(160,20,20,0.85)'; g.lineWidth = w * 0.012;
        g.strokeRect(-w * 0.19, -h * 0.13, w * 0.38, h * 0.26);
        g.font = `bold ${Math.round(w * 0.085)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('FRÁGIL', 0, -h * 0.02);
        g.font = `bold ${Math.round(w * 0.045)}px sans-serif`; g.fillText('HANDLE WITH CARE', 0, h * 0.075);
        g.restore();
        // flechas "arriba"
        g.fillStyle = 'rgba(30,20,10,0.8)'; g.font = `bold ${Math.round(w * 0.14)}px sans-serif`;
        g.textAlign = 'center'; g.fillText('⇧⇧', w * 0.76, h * 0.52);
        grain(g, w, h, 20);
    }
};

// ---------------------------------------------------------------
// Utilidades de geometría
// ---------------------------------------------------------------
// Añade una malla a un grupo y la hace proyectar sombra
export function put(parent, geo, mat, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = false;
    parent.add(m); return m;
}

// "Calcomanía" curva para caras: una tapa de esfera con textura transparente, pegada encima de una
// esfera (o elipsoide, porque al ser hija hereda su escala). El frente del modelo es -Z.
export function faceDecal(parentMesh, radius, texture, o = {}) {
    const wide = o.wide ?? 1.7, tall = o.tall ?? 1.4;
    const geo = new THREE.SphereGeometry(radius * 1.008, 48, 32, 1.5 * Math.PI - wide / 2, wide, Math.PI / 2 - tall / 2 + (o.shift ?? 0), tall);
    const mat = new THREE.MeshStandardMaterial({
        map: texture, transparent: true, depthWrite: false, roughness: o.roughness ?? 0.6, metalness: 0,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    if (o.glowMap) { mat.emissive = new THREE.Color(o.glowColor ?? 0xffffff); mat.emissiveMap = o.glowMap; mat.emissiveIntensity = o.glowIntensity ?? 1.3; }
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = 2;
    parentMesh.add(m); return m;
}
