import * as THREE from 'three';

// Convierte una foto recortada en un volumen 3D (inflado por la silueta) con mapa de normales.
export function buildRelief(tex, wid, hgt, depth, formAmt = 1) {
    const img = tex.image, W = 72, H = Math.round(W * img.height / img.width);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, W, H);
    const a = g.getImageData(0, 0, W, H).data;
    const d = new Float32Array(W * H), INF = 1e9;
    for (let i = 0; i < W * H; i++) d[i] = a[i * 4 + 3] > 128 ? INF : 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x; if (!d[i]) continue; let v = d[i];
        if (x > 0) v = Math.min(v, d[i - 1] + 1); if (y > 0) v = Math.min(v, d[i - W] + 1);
        if (x > 0 && y > 0) v = Math.min(v, d[i - W - 1] + 1.414); if (x < W - 1 && y > 0) v = Math.min(v, d[i - W + 1] + 1.414);
        d[i] = v;
    }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
        const i = y * W + x; if (!d[i]) continue; let v = d[i];
        if (x < W - 1) v = Math.min(v, d[i + 1] + 1); if (y < H - 1) v = Math.min(v, d[i + W] + 1);
        if (x < W - 1 && y < H - 1) v = Math.min(v, d[i + W + 1] + 1.414); if (x > 0 && y < H - 1) v = Math.min(v, d[i + W - 1] + 1.414);
        d[i] = v;
    }
    // luminancia suavizada: las zonas claras sobresalen (músculos, placas), las oscuras se hunden (huecos, pliegues)
    const lum = new Float32Array(W * H), blur = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) lum[i] = (a[i * 4] * 0.3 + a[i * 4 + 1] * 0.59 + a[i * 4 + 2] * 0.11) / 255;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let s = 0, n = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; s += lum[yy * W + xx]; n++; }
        blur[y * W + x] = s / n;
    }
    let mx = 0; for (let i = 0; i < d.length; i++) if (d[i] < INF && d[i] > mx) mx = d[i];
    const geo = new THREE.PlaneGeometry(wid, hgt, W - 1, H - 1), pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const k = Math.min(1, d[i] / (mx * 0.7));
        const body = d[i] > 0 ? depth * Math.pow(k, 0.55) : 0;                       // forma redondeada del cuerpo
        const form = d[i] > 2 ? (blur[i] - 0.3) * 0.5 * formAmt * (hgt / 5.8) * Math.min(1, d[i] / 8) : 0;    // volumen según luces y sombras
        pos.setZ(i, Math.max(0, body + form));
    }
    geo.computeVertexNormals();
    const nTex = normalFromImage(img);
    return { geo, nTex, W, H };
}


// Mapa de normales sacado de una foto: la piel, venas y placas reaccionan a la luz.
export function normalFromImage(img) {
    const k = Math.min(1, 640 / Math.max(img.width, img.height));      // el mapa de normales no necesita la resolución completa (evita congelones al cargar)
    const nc = document.createElement('canvas'); nc.width = Math.round(img.width * k); nc.height = Math.round(img.height * k);
    const ng = nc.getContext('2d'); ng.drawImage(img, 0, 0, nc.width, nc.height); const nd = ng.getImageData(0, 0, nc.width, nc.height), p = nd.data, NW = nc.width, NH = nc.height;
    const L = new Float32Array(NW * NH); for (let i = 0; i < L.length; i++) L[i] = (p[i * 4] * 0.3 + p[i * 4 + 1] * 0.59 + p[i * 4 + 2] * 0.11) / 255;
    for (let y = 0; y < NH; y++) for (let x = 0; x < NW; x++) {
        const xl = Math.max(0, x - 1), xr = Math.min(NW - 1, x + 1), yu = Math.max(0, y - 1), yd = Math.min(NH - 1, y + 1);
        const dx = (L[y * NW + xr] - L[y * NW + xl]) * 3.2, dy = (L[yd * NW + x] - L[yu * NW + x]) * 3.2;
        const len = Math.hypot(dx, dy, 1), i = (y * NW + x) * 4;
        p[i] = (-dx / len * 0.5 + 0.5) * 255; p[i + 1] = (dy / len * 0.5 + 0.5) * 255; p[i + 2] = (1 / len * 0.5 + 0.5) * 255; p[i + 3] = 255;
    }
    ng.putImageData(nd, 0, 0);
    const t = new THREE.CanvasTexture(nc); t.anisotropy = 8; return t;
}

// Camina deformando el volumen: las piernas se balancean y los brazos oscilan.
// st = { amp } guarda el estado de la animación; R viene de buildRelief.
export function walkRelief(R, st, t, moving, opts = {}) {
    const pf = R.geoF.attributes.position, pb = R.geoB.attributes.position, base = R.base;
    if (st.last !== undefined && t - st.last < 0.033 && st.amp > 0.01) return;      // basta con ~30 actualizaciones por segundo
    st.last = t;
    const w = t * (opts.speed ?? 7);
    st.amp = (st.amp ?? 0) + ((moving ? 1 : 0) - (st.amp ?? 0)) * 0.15;
    if (st.amp < 0.01 && st.idle) return;
    st.idle = st.amp < 0.01;
    const hip = opts.hip ?? 0.5, legAmp = opts.legAmp ?? 0.55, armAmp = opts.armAmp ?? 0.28, sc = opts.scale ?? 1;
    for (let i = 0; i < pf.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1], f = (y + R.hgt / 2) / R.hgt;
        let s = 0, lift = 0;
        if (f < hip) {
            const k = (hip - f) / hip, side = x < 0 ? 1 : -1;
            s = Math.sin(w + (side > 0 ? 0 : Math.PI)) * legAmp * sc * k * st.amp;
            lift = Math.max(0, Math.sin(w + (side > 0 ? 0 : Math.PI) + 1.4)) * 0.18 * sc * k * k * st.amp;
        } else if (f < hip + 0.3 && Math.abs(x) > R.wid * (opts.armX ?? 0.26)) {
            const k = (f - hip) / 0.3, side = x < 0 ? 1 : -1;
            s = Math.sin(w + (side > 0 ? Math.PI : 0)) * armAmp * sc * (1 - Math.abs(k - 0.5)) * st.amp;
        }
        pf.setZ(i, base[i * 3 + 2] - s); pb.setZ(i, base[i * 3 + 2] + s);
        pf.setY(i, base[i * 3 + 1] + lift); pb.setY(i, base[i * 3 + 1] + lift);
    }
    pf.needsUpdate = pb.needsUpdate = true;
}

// Crea los dos volúmenes (frente y espalda) con material ya hecho. Devuelve { group, R }.
export function makeReliefMesh(tex, wid, hgt, depth, mat, normal = 1.1, formAmt = 1, backTex = null) {
    const R = buildRelief(tex, wid, hgt, depth, formAmt);
    mat.normalMap = R.nTex; mat.normalScale = new THREE.Vector2(normal, normal); mat.needsUpdate = true;
    R.geoF = R.geo; R.geoB = R.geo.clone(); R.hgt = hgt; R.wid = wid; R.base = Float32Array.from(R.geoF.attributes.position.array);
    const front = new THREE.Mesh(R.geoF, mat); front.rotation.y = Math.PI;                       // el frente mira a -Z
    const bmat = mat.clone();
    if (backTex) {                                   // foto real de la espalda (ya viene espejada y alineada)
        bmat.map = backTex; bmat.emissiveMap = backTex; bmat.normalMap = normalFromImage(backTex.image); bmat.needsUpdate = true;
    } else { bmat.color = new THREE.Color(0x777777); bmat.emissiveIntensity = 0.18; }
    const back = new THREE.Mesh(R.geoB, bmat); back.rotation.y = Math.PI; back.scale.z = -1;     // espalda: misma silueta, foto más oscura
    front.castShadow = back.castShadow = true;
    const group = new THREE.Group(); group.add(front, back);
    return { group, R };
}
