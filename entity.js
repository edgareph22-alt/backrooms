import * as THREE from 'three';
import { tex, smat, flat, glow, paint, put, faceDecal, blob, grain, veins, scratches, rnd } from './procedural.js';

// ===============================================================
//  MECÁNICA DE "MIRAR FIJAMENTE"
//  Estos monstruos se congelan mientras los miras de frente (y sin paredes de por medio).
//  Quita un nombre de la lista si quieres que ese monstruo te persiga aunque lo mires.
// ===============================================================
export const STARE_FREEZE = new Set(['balloon', 'cat', 'smiler', 'skinny', 'dj', 'berserker', 'barista', 'cloak', 'shadow', 'slender', 'minimini', 'spiked']);
const FREEZE_DISTANCE = 45;      // a qué distancia funciona el "mirar"
const FREEZE_ENTER = 0.80;       // coseno del ángulo para congelarse (~37° del centro de la mira)
const FREEZE_KEEP = 0.68;        // una vez congelado, aguanta hasta ~47° (evita parpadeos)

// ---------------------------------------------------------------
// Atajos de geometría
// ---------------------------------------------------------------
const S = (r, w = 40, h = 28) => new THREE.SphereGeometry(r, w, h);
const C = (rt, rb, h, seg = 20) => new THREE.CylinderGeometry(rt, rb, h, seg);
const B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const CONE = (r, h, seg = 8) => new THREE.ConeGeometry(r, h, seg);

const ell = (g, x, y, rx, ry, fill, rot = 0) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.fill(); };
const curveY = (t, y0, c) => (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * c + t * t * y0;

// Boca curva (comisuras arriba, centro abajo) con filas de dientes
function mouth(g, w, h, o) {
    const { x0, x1, y0, cU, cL } = o;
    g.fillStyle = o.inside || '#14000a';
    g.beginPath(); g.moveTo(x0 * w, y0 * h);
    g.quadraticCurveTo(0.5 * w, cU * h, x1 * w, y0 * h);
    g.quadraticCurveTo(0.5 * w, cL * h, x0 * w, y0 * h);
    g.fill();
    const row = (curve, count, len, dir) => {
        for (let i = 0; i < count; i++) {
            const t = (i + 0.5) / count, x = (x0 + (x1 - x0) * t) * w, y = curveY(t, y0, curve) * h;
            const bw = (x1 - x0) * w / count * (o.toothW || 0.5);
            g.fillStyle = o.teeth || '#ece6cf';
            g.beginPath(); g.moveTo(x - bw, y); g.lineTo(x + bw, y);
            g.lineTo(x + rnd(-0.25, 0.25) * bw, y + dir * len * h * rnd(0.7, 1.3)); g.closePath(); g.fill();
            g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = Math.max(1, w / 400); g.stroke();
        }
    };
    if (o.upper) row(cU, o.upper, o.len, 1);
    if (o.lower) row(cL, o.lower, o.len * 0.9, -1);
    if (o.outline) { g.strokeStyle = o.outline; g.lineWidth = w * (o.outlineW || 0.015); g.lineJoin = 'round';
        g.beginPath(); g.moveTo(x0 * w, y0 * h); g.quadraticCurveTo(0.5 * w, cU * h, x1 * w, y0 * h); g.quadraticCurveTo(0.5 * w, cL * h, x0 * w, y0 * h); g.stroke(); }
}

// ---------------------------------------------------------------
// CARAS (texturas con transparencia que se pegan sobre las cabezas)
// ---------------------------------------------------------------
function faceBalloon(g, w, h) {
    g.clearRect(0, 0, w, h);
    ell(g, w * 0.28, h * 0.62, w * 0.075, h * 0.05, 'rgba(255,70,60,0.35)');
    ell(g, w * 0.72, h * 0.62, w * 0.075, h * 0.05, 'rgba(255,70,60,0.35)');
    for (const sx of [0.3, 0.7]) {
        ell(g, sx * w, h * 0.38, w * 0.07, h * 0.115, '#120808');
        ell(g, sx * w - w * 0.018, h * 0.345, w * 0.017, h * 0.026, '#fff');
    }
    g.strokeStyle = '#120808'; g.lineWidth = w * 0.022; g.lineCap = 'round';
    g.beginPath(); g.moveTo(w * 0.2, h * 0.25); g.lineTo(w * 0.38, h * 0.2); g.stroke();
    g.beginPath(); g.moveTo(w * 0.8, h * 0.25); g.lineTo(w * 0.62, h * 0.2); g.stroke();
    mouth(g, w, h, { x0: 0.13, x1: 0.87, y0: 0.58, cU: 0.8, cL: 1.06, upper: 13, lower: 11, len: 0.055, toothW: 0.42, outline: '#120808', outlineW: 0.02, inside: '#2a0606' });
    g.strokeStyle = '#120808'; g.lineWidth = w * 0.01;           // costuras de las comisuras
    for (const [cx, dir] of [[0.12, -1], [0.88, 1]]) for (let i = 0; i < 3; i++) {
        g.beginPath(); g.moveTo(cx * w + dir * w * 0.012, h * (0.545 + i * 0.022)); g.lineTo(cx * w + dir * w * 0.05, h * (0.53 + i * 0.03)); g.stroke();
    }
}

function faceSmiler(g, w, h) {
    g.clearRect(0, 0, w, h);
    for (const sx of [0.3, 0.7]) {
        blob(g, sx * w, h * 0.34, w * 0.2, '20,0,10', 0.55);
        ell(g, sx * w, h * 0.34, w * 0.085, h * 0.115, '#f7f7f0');
        ell(g, sx * w, h * 0.34, w * 0.022, h * 0.03, '#000');
    }
    mouth(g, w, h, { x0: 0.05, x1: 0.95, y0: 0.5, cU: 0.7, cL: 1.02, upper: 24, lower: 22, len: 0.085, toothW: 0.55, inside: '#1a0004' });
}
function glowSmiler(g, w, h) {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (const sx of [0.3, 0.7]) ell(g, sx * w, h * 0.34, w * 0.085, h * 0.115, '#ffffff');
}

function faceSkinny(g, w, h) {
    g.clearRect(0, 0, w, h);
    for (const sx of [0.32, 0.68]) {
        blob(g, sx * w, h * 0.37, w * 0.2, '5,0,8', 0.95);
        ell(g, sx * w, h * 0.37, w * 0.1, h * 0.12, 'rgba(0,0,0,0.92)');
        ell(g, sx * w, h * 0.38, w * 0.014, h * 0.02, '#cfe');
    }
    g.fillStyle = 'rgba(0,0,0,0.85)';
    for (const sx of [0.465, 0.535]) { g.beginPath(); g.ellipse(sx * w, h * 0.58, w * 0.012, h * 0.035, sx < 0.5 ? 0.3 : -0.3, 0, 7); g.fill(); }
    blob(g, w * 0.22, h * 0.62, w * 0.12, '20,0,20', 0.55); blob(g, w * 0.78, h * 0.62, w * 0.12, '20,0,20', 0.55);
    ell(g, w * 0.5, h * 0.8, w * 0.13, h * 0.17, '#07000a');
    for (let i = 0; i < 9; i++) {                       // dientes torcidos
        const x = w * (0.4 + i * 0.025), y = h * 0.65;
        g.fillStyle = '#d8d0b4'; g.beginPath(); g.moveTo(x - w * 0.009, y); g.lineTo(x + w * 0.009, y); g.lineTo(x + rnd(-3, 3), y + h * rnd(0.04, 0.09)); g.fill();
    }
    for (let i = 0; i < 5; i++) {
        const x = w * (0.43 + i * 0.035), y = h * 0.96;
        g.fillStyle = '#d8d0b4'; g.beginPath(); g.moveTo(x - w * 0.008, y); g.lineTo(x + w * 0.008, y); g.lineTo(x, y - h * rnd(0.03, 0.07)); g.fill();
    }
}

function faceCat(g, w, h) {
    g.clearRect(0, 0, w, h);
    for (const sx of [0.3, 0.7]) {
        blob(g, sx * w, h * 0.4, w * 0.2, '255,240,60', 0.35);
        ell(g, sx * w, h * 0.4, w * 0.105, h * 0.14, '#e9ff3c');
        ell(g, sx * w, h * 0.4, w * 0.075, h * 0.115, '#c7e000');
        ell(g, sx * w, h * 0.4, w * 0.02, h * 0.12, '#000');
    }
    g.fillStyle = '#e48aa0'; g.beginPath(); g.moveTo(w * 0.46, h * 0.56); g.lineTo(w * 0.54, h * 0.56); g.lineTo(w * 0.5, h * 0.62); g.fill();
    g.strokeStyle = '#1a0a0a'; g.lineWidth = w * 0.008; g.lineCap = 'round';
    g.beginPath(); g.moveTo(w * 0.5, h * 0.62); g.lineTo(w * 0.5, h * 0.66);
    g.moveTo(w * 0.5, h * 0.66); g.quadraticCurveTo(w * 0.44, h * 0.74, w * 0.37, h * 0.68);
    g.moveTo(w * 0.5, h * 0.66); g.quadraticCurveTo(w * 0.56, h * 0.74, w * 0.63, h * 0.68); g.stroke();
    g.fillStyle = '#f4f0e0';
    for (const sx of [0.43, 0.57]) { g.beginPath(); g.moveTo((sx - 0.012) * w, h * 0.7); g.lineTo((sx + 0.012) * w, h * 0.7); g.lineTo(sx * w, h * 0.77); g.fill(); }
    g.strokeStyle = 'rgba(240,240,240,0.65)'; g.lineWidth = w * 0.004;
    for (const dir of [-1, 1]) for (let i = 0; i < 3; i++) {
        g.beginPath(); g.moveTo(w * (0.5 + dir * 0.12), h * (0.62 + i * 0.025)); g.lineTo(w * (0.5 + dir * 0.46), h * (0.55 + i * 0.07)); g.stroke();
    }
}
function glowCat(g, w, h) {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (const sx of [0.3, 0.7]) { ell(g, sx * w, h * 0.4, w * 0.095, h * 0.13, '#d8ff30'); ell(g, sx * w, h * 0.4, w * 0.02, h * 0.12, '#000'); }
}

function faceBerserker(g, w, h) {
    g.clearRect(0, 0, w, h);
    // cuenca izquierda (hueca, oscura) y ojo biónico naranja
    blob(g, w * 0.3, h * 0.36, w * 0.17, '0,0,0', 0.95); ell(g, w * 0.3, h * 0.36, w * 0.065, h * 0.07, '#050202');
    blob(g, w * 0.7, h * 0.36, w * 0.22, '255,100,10', 0.55);
    ell(g, w * 0.7, h * 0.36, w * 0.08, h * 0.085, '#17171a');
    ell(g, w * 0.7, h * 0.36, w * 0.062, h * 0.066, '#ff7a14'); ell(g, w * 0.7, h * 0.36, w * 0.028, h * 0.03, '#fff0b0');
    g.strokeStyle = '#6a6a6e'; g.lineWidth = w * 0.009; g.beginPath(); g.ellipse(w * 0.7, h * 0.36, w * 0.088, h * 0.092, 0, 0, 7); g.stroke();
    // nariz hundida
    g.fillStyle = 'rgba(0,0,0,0.75)'; for (const sx of [0.46, 0.54]) { g.beginPath(); g.ellipse(sx * w, h * 0.55, w * 0.016, h * 0.04, sx < 0.5 ? 0.3 : -0.3, 0, 7); g.fill(); }
    // malla de alambre y grietas sobre la frente / mejilla
    g.strokeStyle = 'rgba(150,150,155,0.8)'; g.lineWidth = Math.max(1, w * 0.004);
    for (let i = 0; i < 9; i++) { const x = w * (0.1 + i * 0.1); g.beginPath(); g.moveTo(x, h * 0.1); g.quadraticCurveTo(x + w * rnd(-0.06, 0.06), h * 0.35, x + w * rnd(-0.05, 0.05), h * 0.62); g.stroke(); }
    for (let i = 0; i < 6; i++) { const y = h * (0.15 + i * 0.1); g.beginPath(); g.moveTo(w * 0.08, y); g.quadraticCurveTo(w * 0.5, y + h * rnd(-0.06, 0.06), w * 0.92, y + h * rnd(-0.03, 0.03)); g.stroke(); }
    g.strokeStyle = 'rgba(60,5,5,0.85)'; g.lineWidth = w * 0.006;               // grietas
    g.beginPath(); g.moveTo(w * 0.5, h * 0.05); g.lineTo(w * 0.47, h * 0.2); g.lineTo(w * 0.52, h * 0.3); g.lineTo(w * 0.46, h * 0.45); g.stroke();
    blob(g, w * 0.25, h * 0.55, w * 0.18, '110,15,10', 0.4); blob(g, w * 0.78, h * 0.58, w * 0.16, '110,15,10', 0.35);   // sangre
    // boca abierta con dientes
    mouth(g, w, h, { x0: 0.18, x1: 0.82, y0: 0.74, cU: 0.72, cL: 1.04, upper: 11, lower: 0, len: 0.07, toothW: 0.45, inside: '#1a0505', teeth: '#d6cba8', outline: '#2a0a0a', outlineW: 0.012 });
}
function glowBerserker(g, w, h) {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    ell(g, w * 0.7, h * 0.36, w * 0.062, h * 0.066, '#ff7a14'); ell(g, w * 0.7, h * 0.36, w * 0.028, h * 0.03, '#fff0b0');
}

function faceDJ(g, w, h) {
    g.clearRect(0, 0, w, h);
    blob(g, w * 0.2, h * 0.62, w * 0.1, '255,120,200', 0.4); blob(g, w * 0.8, h * 0.62, w * 0.1, '255,120,200', 0.4);
    const lens = (cx) => {
        const x = cx * w - w * 0.15, y = h * 0.28, ww = w * 0.3, hh = h * 0.2;
        g.fillStyle = '#05060a'; g.beginPath(); g.roundRect(x, y, ww, hh, w * 0.05); g.fill();
        g.fillStyle = 'rgba(80,200,255,0.55)'; g.beginPath(); g.moveTo(x + ww * 0.15, y + hh * 0.1); g.lineTo(x + ww * 0.35, y + hh * 0.1); g.lineTo(x + ww * 0.2, y + hh * 0.9); g.lineTo(x + ww * 0.05, y + hh * 0.9); g.fill();
        g.strokeStyle = '#c8d0d8'; g.lineWidth = w * 0.01; g.beginPath(); g.roundRect(x, y, ww, hh, w * 0.05); g.stroke();
    };
    lens(0.28); lens(0.72);
    g.strokeStyle = '#c8d0d8'; g.lineWidth = w * 0.014; g.beginPath(); g.moveTo(w * 0.43, h * 0.36); g.lineTo(w * 0.57, h * 0.36); g.stroke();
    g.strokeStyle = '#04141f'; g.lineWidth = w * 0.014; g.lineCap = 'round';
    g.beginPath(); g.moveTo(w * 0.36, h * 0.74); g.quadraticCurveTo(w * 0.52, h * 0.84, w * 0.66, h * 0.7); g.stroke();
    g.fillStyle = '#f6f6ff'; g.beginPath(); g.moveTo(w * 0.5, h * 0.775); g.lineTo(w * 0.55, h * 0.765); g.lineTo(w * 0.53, h * 0.81); g.fill();
}
function glowDJ(g, w, h) {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(80,200,255,0.8)';
    for (const cx of [0.28, 0.72]) { g.beginPath(); g.moveTo(cx * w - w * 0.1, h * 0.3); g.lineTo(cx * w - w * 0.05, h * 0.3); g.lineTo(cx * w - w * 0.1, h * 0.46); g.lineTo(cx * w - w * 0.13, h * 0.46); g.fill(); }
}

function faceBarista(g, w, h) {
    g.clearRect(0, 0, w, h);
    ell(g, w * 0.24, h * 0.6, w * 0.07, h * 0.05, 'rgba(255,90,90,0.5)'); ell(g, w * 0.76, h * 0.6, w * 0.07, h * 0.05, 'rgba(255,90,90,0.5)');
    for (const sx of [0.34, 0.66]) {
        blob(g, sx * w, h * 0.42, w * 0.16, '60,20,10', 0.45);
        ell(g, sx * w, h * 0.42, w * 0.075, h * 0.1, '#fffdf4');
        ell(g, sx * w + (sx < 0.5 ? w * 0.012 : -w * 0.012), h * 0.43, w * 0.032, h * 0.05, '#120a06');
    }
    g.strokeStyle = '#3a2214'; g.lineWidth = w * 0.014; g.lineCap = 'round';
    g.beginPath(); g.moveTo(w * 0.24, h * 0.27); g.quadraticCurveTo(w * 0.34, h * 0.22, w * 0.43, h * 0.28); g.moveTo(w * 0.57, h * 0.28); g.quadraticCurveTo(w * 0.66, h * 0.22, w * 0.76, h * 0.27); g.stroke();
    mouth(g, w, h, { x0: 0.2, x1: 0.8, y0: 0.64, cU: 0.82, cL: 1.08, upper: 11, lower: 9, len: 0.04, toothW: 0.5, inside: '#2a0a0a', outline: '#3a2214', outlineW: 0.012 });
}

function faceCloak(g, w, h) {
    g.clearRect(0, 0, w, h);
    const grd = g.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, w * 0.46);
    grd.addColorStop(0, 'rgba(0,0,0,1)'); grd.addColorStop(0.7, 'rgba(0,0,0,0.98)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    for (const [sx, rot] of [[0.35, 0.35], [0.65, -0.35]]) {
        blob(g, sx * w, h * 0.45, w * 0.13, '255,140,0', 0.55);
        ell(g, sx * w, h * 0.45, w * 0.06, h * 0.022, '#ffc23a', rot);
    }
}
function glowCloak(g, w, h) {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (const [sx, rot] of [[0.35, 0.35], [0.65, -0.35]]) ell(g, sx * w, h * 0.45, w * 0.06, h * 0.022, '#ffb020', rot);
}

function faceShadow(g, w, h) {
    g.clearRect(0, 0, w, h);
    for (const [sx, rot] of [[0.33, 0.45], [0.67, -0.45]]) {
        blob(g, sx * w, h * 0.42, w * 0.17, '230,240,255', 0.4);
        ell(g, sx * w, h * 0.42, w * 0.085, h * 0.035, '#ffffff', rot);
    }
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = w * 0.01; g.lineCap = 'round';
    g.beginPath(); g.moveTo(w * 0.25, h * 0.68); g.quadraticCurveTo(w * 0.5, h * 0.9, w * 0.75, h * 0.68); g.stroke();
}
function glowShadow(g, w, h) {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (const [sx, rot] of [[0.33, 0.45], [0.67, -0.45]]) ell(g, sx * w, h * 0.42, w * 0.085, h * 0.035, '#ffffff', rot);
    g.strokeStyle = '#999'; g.lineWidth = w * 0.01; g.beginPath(); g.moveTo(w * 0.25, h * 0.68); g.quadraticCurveTo(w * 0.5, h * 0.9, w * 0.75, h * 0.68); g.stroke();
}

// ---------------------------------------------------------------
// Otras texturas
// ---------------------------------------------------------------
function paintTag(g, w, h) {
    g.fillStyle = '#e8dcb0'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 20; i++) blob(g, rnd(w), rnd(h), w * rnd(0.05, 0.18), '120,90,40', rnd(0.1, 0.3));
    g.fillStyle = '#c42a2a'; g.font = `bold ${Math.round(w * 0.3)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(w * 0.5, h * 0.55); g.rotate(-0.06); g.fillText('HOLA', 0, 0); g.restore();
    ell(g, w * 0.5, h * 0.1, w * 0.035, w * 0.035, '#222');
    grain(g, w, h, 18);
}
function paintRecord(g, w, h) {
    g.fillStyle = '#0c0c0e'; g.fillRect(0, 0, w, h);
    for (let r = w * 0.17; r < w * 0.5; r += w * 0.007) { g.strokeStyle = `rgba(255,255,255,${rnd(0.03, 0.09)})`; g.lineWidth = 1; g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.stroke(); }
    const sh = g.createConicGradient ? g.createConicGradient(0.6, w / 2, h / 2) : null;
    if (sh) { sh.addColorStop(0, 'rgba(255,255,255,0.12)'); sh.addColorStop(0.1, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.1)'); sh.addColorStop(0.6, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(255,255,255,0.12)'); g.fillStyle = sh; g.beginPath(); g.arc(w / 2, h / 2, w * 0.49, 0, 7); g.fill(); }
    ell(g, w / 2, h / 2, w * 0.15, w * 0.15, '#e0392f'); ell(g, w / 2, h / 2, w * 0.018, w * 0.018, '#000');
}
function paintWood(g, w, h) {
    g.fillStyle = '#6b4526'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { const y = rnd(h); g.strokeStyle = `rgba(${rnd() > 0.5 ? '40,20,5' : '150,100,55'},${rnd(0.1, 0.35)})`; g.lineWidth = rnd(1, 3) * w / 512; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + rnd(-9, 9), w * 0.6, y + rnd(-9, 9), w, y + rnd(-6, 6)); g.stroke(); }
    scratches(g, w, h, '20,10,0', 20, 0.5); grain(g, w, h, 18);
}
function paintBat(g, w, h) {
    paintWood(g, w, h);
    for (let i = 0; i < 8; i++) blob(g, rnd(w), rnd(h), w * rnd(0.04, 0.1), '60,0,0', rnd(0.3, 0.55));   // manchas oscuras
}
function paintCap(g, w, h) {
    g.fillStyle = '#c8261f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) blob(g, rnd(w), rnd(h), w * rnd(0.05, 0.15), rnd() > 0.5 ? '90,0,0' : '255,120,90', rnd(0.15, 0.35));
    for (let i = 0; i < 26; i++) {
        const x = rnd(w), y = rnd(h), r = w * rnd(0.02, 0.06);
        for (const ox of [-w, 0, w]) { blob(g, x + ox, y, r * 1.6, '0,0,0', 0.25); ell(g, x + ox, y, r, r * 0.85, '#f6efe0'); }
    }
    grain(g, w, h, 14);
}
function paintApron(g, w, h) {
    g.fillStyle = '#6b4a2e'; g.fillRect(0, 0, w, h);
    const step = Math.max(2, w / 110);
    g.fillStyle = 'rgba(0,0,0,0.13)'; for (let x = 0; x < w; x += step * 2) g.fillRect(x, 0, step, h);
    for (let i = 0; i < 22; i++) blob(g, rnd(w), rnd(h), w * rnd(0.04, 0.14), rnd() > 0.5 ? '40,20,5' : '30,15,0', rnd(0.12, 0.35));
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = w * 0.01; g.strokeRect(w * 0.2, h * 0.58, w * 0.6, h * 0.28);
    ell(g, w * 0.5, h * 0.3, w * 0.06, w * 0.085, '#e9d8b6', 0.5); g.strokeStyle = '#6b4a2e'; g.lineWidth = w * 0.01; g.beginPath(); g.moveTo(w * 0.47, h * 0.26); g.quadraticCurveTo(w * 0.52, h * 0.3, w * 0.48, h * 0.36); g.stroke();
    grain(g, w, h, 18);
}
function paintCart(g, w, h) {
    g.fillStyle = '#2f6f6a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) blob(g, rnd(w), rnd(h), w * rnd(0.04, 0.15), '0,0,0', rnd(0.08, 0.25));
    for (let i = 0; i < 22; i++) blob(g, rnd(w), rnd(h), w * rnd(0.02, 0.07), '120,60,20', rnd(0.2, 0.45));
    g.fillStyle = '#f2ead2'; g.fillRect(0, h * 0.34, w, h * 0.32);
    g.fillStyle = '#7a1f1f'; g.font = `bold ${Math.round(w * 0.22)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CAFÉ', w * 0.5, h * 0.51);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, 0, w, h * 0.05);
    scratches(g, w, h, '255,255,255', 24, 0.25); grain(g, w, h, 16);
}
function paintRibs(g, w, h) {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 7; i++) {
        const y = h * (0.18 + i * 0.085), sag = h * 0.05;
        for (const dir of [-1, 1]) {
            g.strokeStyle = 'rgba(30,10,20,0.75)'; g.lineWidth = w * 0.022; g.lineCap = 'round';
            g.beginPath(); g.moveTo(w * 0.5 + dir * w * 0.04, y); g.quadraticCurveTo(w * (0.5 + dir * 0.25), y + sag * 0.2, w * (0.5 + dir * 0.4), y + sag * 1.6); g.stroke();
            g.strokeStyle = 'rgba(255,235,225,0.4)'; g.lineWidth = w * 0.01;
            g.beginPath(); g.moveTo(w * 0.5 + dir * w * 0.04, y - h * 0.012); g.quadraticCurveTo(w * (0.5 + dir * 0.25), y + sag * 0.2 - h * 0.012, w * (0.5 + dir * 0.4), y + sag * 1.6 - h * 0.012); g.stroke();
        }
    }
    g.strokeStyle = 'rgba(30,10,20,0.7)'; g.lineWidth = w * 0.025;
    g.beginPath(); g.moveTo(w * 0.5, h * 0.12); g.lineTo(w * 0.5, h * 0.82); g.stroke();
    blob(g, w * 0.5, h * 0.88, w * 0.3, '0,0,0', 0.5);
}
function paintShirt(g, w, h) {
    g.fillStyle = '#0c0c10'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ecece8'; g.beginPath(); g.moveTo(w * 0.34, 0); g.lineTo(w * 0.66, 0); g.lineTo(w * 0.5, h * 0.78); g.closePath(); g.fill();
    for (let i = 0; i < 18; i++) blob(g, rnd(w * 0.3, w * 0.7), rnd(h * 0.7), w * rnd(0.03, 0.08), '0,0,0', rnd(0.08, 0.2));
    g.fillStyle = '#9d1018'; g.beginPath(); g.moveTo(w * 0.46, h * 0.04); g.lineTo(w * 0.54, h * 0.04); g.lineTo(w * 0.52, h * 0.16); g.lineTo(w * 0.56, h * 0.7); g.lineTo(w * 0.5, h * 0.8); g.lineTo(w * 0.44, h * 0.7); g.lineTo(w * 0.48, h * 0.16); g.closePath(); g.fill();
    grain(g, w, h, 12);
}

// ---------------------------------------------------------------
// Construcción de miembros
// ---------------------------------------------------------------
// Miembro con pivote en la articulación (hombro / cadera): al rotar el grupo, gira completo.
function limb(parent, mat, len, r0, r1, x, y, z, rz = 0, rx = 0) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rx, 0, rz);
    put(g, C(r0, r1, len, 10), mat, 0, -len / 2, 0);
    parent.add(g); return g;
}
function foot(g, mat, len, r) { return put(g, S(r * 1.7, 10, 8), mat, 0, -len, -r * 0.8); }

// ---------------------------------------------------------------
// Los 10 monstruos. Todos miran hacia -Z; el eje Y es hacia arriba.
// ---------------------------------------------------------------
const BUILDERS = {};

BUILDERS.balloon = (m) => {
    const rig = m.rig;
    const latex = smat('balloon.latex', paint.latex({ base: '#ffd21f', light: '#fff4a8', dark: '#d89a00' }), { roughness: 0.12, metalness: 0.05 });
    const body = put(rig, S(1.5, 40, 28), latex, 0, 3.3, 0); body.scale.set(1, 1.2, 0.55);
    faceDecal(body, 1.5, tex('balloon.face', faceBalloon), { wide: 1.9, tall: 1.55 });
    const knot = put(rig, CONE(0.2, 0.36, 14), latex, 0, 1.4, 0); knot.rotation.x = Math.PI;
    const string = new THREE.Group(); string.position.set(0, 1.3, 0); rig.add(string);
    put(string, C(0.014, 0.014, 3.0, 5), flat(0xe8e8e8), 0, -1.5, 0);
    const tag = put(string, B(0.8, 0.52, 0.03), smat('balloon.tag', paintTag, { roughness: 0.9 }, { aspect: 0.65 }), 0, -2.1, 0);
    m.anim.push((t) => {
        rig.position.y = 0.4 + Math.sin(t * 1.7) * 0.28; rig.rotation.z = Math.sin(t * 1.1) * 0.06;
        string.rotation.z = Math.sin(t * 2.3) * 0.22; string.rotation.x = Math.cos(t * 1.9) * 0.14; tag.rotation.y = t * 1.4;
    });
};

BUILDERS.cat = (m) => {
    const rig = m.rig;
    const furM = smat('cat.fur', paint.fur({ base: '#6c6c70', dark: '30,30,34', light: '190,190,200' }), { roughness: 1 });
    const card = smat('cat.card', paint.cardboard(), { roughness: 1, bump: 0.6 });
    const box = put(rig, B(2.3, 1.7, 2.3), card, 0, 0.85, 0);
    for (const [x, z, ry, rx] of [[0, -1.2, 0, 0.9], [0, 1.2, 0, -0.9]]) { const f = put(rig, B(2.3, 0.05, 0.9), card, x, 1.75, z); f.rotation.x = rx; }
    for (const [x, rz] of [[-1.2, 0.9], [1.2, -0.9]]) { const f = put(rig, B(0.05, 0.9, 2.3), card, x, 1.75, 0); f.rotation.z = rz; }
    const cat = new THREE.Group(); cat.position.set(0, 1.5, 0); rig.add(cat);
    put(cat, S(0.85, 24, 18), furM, 0, 0.1, 0.15).scale.set(1, 0.9, 1.1);
    const head = new THREE.Group(); head.position.set(0, 1.1, -0.35); cat.add(head);
    const skull = put(head, S(0.68, 32, 22), furM); skull.scale.set(1.1, 0.95, 0.95);
    faceDecal(skull, 0.68, tex('cat.face', faceCat), { wide: 1.9, tall: 1.5, glowMap: tex('cat.glow', glowCat), glowColor: 0xe8ff40, glowIntensity: 1.2 });
    for (const s of [-1, 1]) {
        const ear = put(head, CONE(0.26, 0.55, 4), furM, s * 0.46, 0.62, 0.05); ear.rotation.z = -s * 0.28;
        const inner = put(head, CONE(0.14, 0.38, 4), flat(0xc87a8c), s * 0.46, 0.6, -0.08); inner.rotation.z = -s * 0.28;
    }
    for (const s of [-1, 1]) {                           // patas apoyadas en el borde
        put(cat, C(0.17, 0.15, 0.9, 8), furM, s * 0.5, 0.2, -1.0).rotation.x = Math.PI / 2.2;
        for (let c = -1; c <= 1; c++) put(cat, CONE(0.025, 0.2, 5), flat(0xf0ecdc), s * 0.5 + c * 0.07, 0.05, -1.5).rotation.x = -Math.PI / 2;
    }
    const tail = new THREE.Group(); tail.position.set(0, 0.2, 1.0); cat.add(tail);
    put(tail, C(0.08, 0.12, 1.6, 8), furM, 0, 0.7, 0.2).rotation.x = -0.35;
    m.anim.push((t) => {
        head.rotation.z = Math.sin(t * 1.3) * 0.14; head.rotation.y = Math.sin(t * 0.7) * 0.22; head.position.y = 1.1 + Math.sin(t * 2) * 0.03;
        tail.rotation.z = Math.sin(t * 2.2) * 0.4; rig.rotation.z = Math.sin(t * 9) * 0.008;
    });
};

BUILDERS.smiler = (m) => {
    const rig = m.rig;
    const furM = smat('smiler.fur', paint.fur({ base: '#0c0c0e', dark: '0,0,0', light: '90,90,100' }), { roughness: 1 });
    const pale = smat('smiler.skin', paint.flesh({ base: '#d9d3c4', blotch: '120,110,100', vein: '90,80,100', veinCount: 18, grain: 24 }), { roughness: 0.6, bump: 0.4 });
    const torso = put(rig, S(1, 24, 18), furM, 0, 2.2, 0.2); torso.scale.set(0.95, 0.85, 1.9); torso.rotation.x = -0.12;
    const head = put(rig, S(0.85, 36, 26), pale, 0, 2.75, -2.15); head.scale.set(1, 1.3, 0.95);
    faceDecal(head, 0.85, tex('smiler.face', faceSmiler), { wide: 2.0, tall: 1.5, glowMap: tex('smiler.glow', glowSmiler), glowIntensity: 1.5 });
    put(rig, C(0.28, 0.5, 1.4, 10), furM, 0, 2.45, -1.5).rotation.x = Math.PI / 2.6;   // cuello
    for (const [x, z] of [[-0.55, -0.85], [0.55, -0.85], [-0.55, 1.1], [0.55, 1.1]]) {
        const leg = limb(rig, furM, 2.2, 0.12, 0.07, x, 2.2, z); foot(leg, furM, 2.2, 0.08);
        m.legs.push({ group: leg, phase: m.legs.length % 2 ? Math.PI : 0 });
    }
    for (const s of [-1, 1]) { const arm = limb(rig, furM, 2.6, 0.1, 0.06, s * 0.95, 2.5, -0.9, s * 0.18, -0.3); m.arms.push({ group: arm, phase: s > 0 ? 0 : Math.PI }); }
    m.anim.push((t) => { head.rotation.z = Math.sin(t * 0.9) * 0.06; });
};

BUILDERS.skinny = (m) => {
    const rig = m.rig;
    const flesh = smat('skinny.flesh', paint.flesh({ base: '#d8b4ae', blotch: '150,90,100', dark: '70,30,50', vein: '70,90,150', veinCount: 60, veinAlpha: 0.6, grain: 22 }), { roughness: 0.55, bump: 0.6 });
    const nails = flat(0x2a2218, { roughness: 0.5 });
    const torso = put(rig, S(1, 24, 20), flesh, 0, 3.0, 0); torso.scale.set(0.5, 1.45, 0.3);
    faceDecal(torso, 1, tex('skinny.ribs', paintRibs, { clamp: true }), { wide: 1.5, tall: 1.9, shift: 0 });
    put(rig, S(0.32, 20, 14), flesh, 0, 1.55, 0).scale.set(1.2, 0.8, 0.8);    // cadera
    put(rig, C(0.13, 0.17, 0.6, 8), flesh, 0, 4.4, 0.03);                      // cuello
    const head = put(rig, S(0.46, 32, 22), flesh, 0, 4.85, 0); head.scale.set(0.8, 1.3, 0.88);
    faceDecal(head, 0.46, tex('skinny.face', faceSkinny), { wide: 2.0, tall: 1.55, shift: 0.05 });
    for (const s of [-1, 1]) {
        const arm = new THREE.Group(); arm.position.set(s * 0.62, 4.0, 0); arm.rotation.z = s * 0.1; rig.add(arm);
        put(arm, C(0.09, 0.07, 2.2, 8), flesh, 0, -1.1, 0);
        const fore = new THREE.Group(); fore.position.set(0, -2.2, 0); fore.rotation.x = -0.25; arm.add(fore);
        put(fore, C(0.07, 0.05, 2.0, 8), flesh, 0, -1.0, 0);
        for (let c = -1; c <= 1; c++) { const claw = put(fore, CONE(0.035, 0.7, 5), nails, c * 0.07, -2.3, -0.02); claw.rotation.x = c * 0.1; }
        m.arms.push({ group: arm, phase: s > 0 ? 0 : Math.PI });
    }
    for (const s of [-1, 1]) {
        const leg = limb(rig, flesh, 2.1, 0.12, 0.07, s * 0.28, 1.6, 0); foot(leg, flesh, 2.1, 0.08);
        m.legs.push({ group: leg, phase: s > 0 ? 0 : Math.PI });
    }
    m.anim.push((t) => { head.rotation.z = Math.sin(t * 1.4) * 0.09; head.rotation.y = Math.sin(t * 0.8) * 0.12; });
};

BUILDERS.dj = (m) => {
    const rig = m.rig;
    const skin = smat('dj.skin', paint.latex({ base: '#10a0e8', light: '#7fe0ff', dark: '#0a5fa0' }), { roughness: 0.28, metalness: 0.1, bump: 0.3 });
    const dark = flat(0x16161c, { roughness: 0.5, metalness: 0.4 });
    const body = put(rig, S(0.9, 28, 20), skin, 0, 2.15, 0.1); body.scale.set(1, 1.3, 0.9);
    const head = new THREE.Group(); head.position.set(0, 3.55, 0.1); rig.add(head);
    const skull = put(head, S(0.68, 32, 24), skin); skull.scale.set(1.05, 1, 1);
    faceDecal(skull, 0.68, tex('dj.face', faceDJ), { wide: 1.9, tall: 1.5, glowMap: tex('dj.glow', glowDJ), glowColor: 0x66ccff, glowIntensity: 1.2, roughness: 0.3 });
    const band = put(head, new THREE.TorusGeometry(0.76, 0.07, 10, 28, Math.PI), dark, 0, 0.05, 0); band.rotation.z = 0;
    for (const s of [-1, 1]) {
        const cup = put(head, C(0.3, 0.3, 0.22, 16), dark, s * 0.76, 0.02, 0); cup.rotation.z = Math.PI / 2;
        put(head, C(0.2, 0.2, 0.06, 16), glow(0x44ddff), s * 0.88, 0.02, 0).rotation.z = Math.PI / 2;
        put(head, C(0.025, 0.025, 0.7, 6), dark, s * 0.4, 0.85, 0.05).rotation.z = -s * 0.25;
        put(head, S(0.07, 20, 14), glow(0xff5ad8), s * 0.52, 1.18, 0.05);
    }
    const wood = smat('dj.wood', paintWood, { roughness: 0.7 });
    put(rig, B(2.4, 0.16, 1.2), wood, 0, 1.35, -1.25);
    for (const x of [-1.05, 1.05]) for (const z of [-0.75, -1.75]) put(rig, C(0.06, 0.06, 1.35, 6), dark, x, 0.67, z);
    put(rig, B(0.55, 0.14, 0.8), dark, 0, 1.51, -1.25);
    for (let i = 0; i < 6; i++) put(rig, B(0.06, 0.03, 0.06), glow([0xff3355, 0x33ff88, 0xffcc22][i % 3]), -0.2 + i * 0.08, 1.6, -1.1);
    const vinyl = smat('dj.record', paintRecord, { roughness: 0.3, metalness: 0.2 });
    const discs = [-0.75, 0.75].map(x => put(rig, C(0.45, 0.45, 0.04, 28), vinyl, x, 1.45, -1.25));
    for (const s of [-1, 1]) {
        const arm = new THREE.Group(); arm.position.set(s * 0.85, 2.7, -0.05); arm.rotation.x = 1.0; arm.rotation.z = s * 0.1; rig.add(arm);
        put(arm, C(0.14, 0.1, 1.7, 8), skin, 0, -0.85, 0); put(arm, S(0.16, 20, 14), skin, 0, -1.75, 0);
        m.arms.push({ group: arm, phase: s > 0 ? 0 : Math.PI, base: 1.0, amp: 0.25 });
    }
    for (const s of [-1, 1]) { const leg = limb(rig, skin, 1.2, 0.17, 0.13, s * 0.4, 1.35, 0.2); foot(leg, skin, 1.2, 0.12); m.legs.push({ group: leg, phase: s > 0 ? 0 : Math.PI }); }
    m.anim.push((t) => {
        discs.forEach((d, i) => { d.rotation.y = t * (i ? -3.2 : 3.2); });
        head.rotation.z = Math.sin(t * 6) * 0.07; rig.position.y = Math.abs(Math.sin(t * 6)) * 0.09;
        for (const a of m.arms) a.group.rotation.x = a.base + Math.sin(t * 6 + a.phase) * a.amp;
    });
    m.armsAnimated = true;
};

BUILDERS.berserker = (m) => {
    const rig = m.rig;
    // Piel gris-verdosa, sucia, con sangre seca y poros (referencia: bruto musculoso con cables y armadura)
    const skin = smat('berserker.skin', paint.flesh({ base: '#585a4c', alt: '#6a5446', blotch: '70,25,20', dark: '#1c1a16', blood: 0.8, dirt: 0.85, vein: '120,25,25', veinCount: 40, veinAlpha: 0.45, scars: '25,8,8', grain: 30 }), { roughness: 0.62, bump: 0.9 });
    const rag = smat('berserker.rag', paint.cloth({ base: '#2a2622', stain: '70,0,0', tears: true, weave: 70 }), { roughness: 1, bump: 0.5 });
    const metal = smat('berserker.metal', paint.metal({ base: '#5a5c5e', rust: '130,55,20' }), { roughness: 0.4, metalness: 0.75, bump: 0.6 });
    const rubber = flat(0x0e0e10, { roughness: 0.55 });
    const wireRed = flat(0x6a1010, { roughness: 0.5 });
    const claw = flat(0x2a2620, { roughness: 0.4 });
    const M = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = put(rig, geo, mat, x, y, z); o.scale.set(sx, sy, sz); return o; };

    // ----- tronco encorvado -----
    const torso = new THREE.Group(); torso.position.set(0, 2.85, 0); torso.rotation.x = -0.2; rig.add(torso);
    const T = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = put(torso, geo, mat, x, y, z); o.scale.set(sx, sy, sz); return o; };
    T(S(1, 40, 28), skin, 0, 0.55, 0, 0.98, 1.05, 0.62);                     // caja torácica
    T(S(0.55, 28, 20), skin, -0.42, 0.85, -0.5, 1, 0.8, 0.5);               // pectorales
    T(S(0.55, 28, 20), skin, 0.42, 0.85, -0.5, 1, 0.8, 0.5);
    for (let r = 0; r < 3; r++) for (const s of [-1, 1]) T(S(0.26, 20, 14), skin, s * 0.24, 0.2 - r * 0.32, -0.56 + r * 0.02, 1.0, 0.5, 0.38);   // abdominales
    T(S(0.7, 28, 20), skin, 0, -0.55, -0.02, 0.9, 0.7, 0.6);               // cintura
    for (const s of [-1, 1]) T(S(0.55, 24, 16), skin, s * 0.42, 1.4, 0.15, 1.1, 0.55, 0.8);   // trapecios
    // costillas visibles al costado
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const rb = T(new THREE.TorusGeometry(0.55, 0.035, 8, 20, Math.PI * 0.55), skin, s * 0.62, 0.45 - i * 0.18, -0.12, 1, 1, 1); rb.rotation.set(Math.PI / 2, 0, s > 0 ? Math.PI * 0.2 : Math.PI * 0.25 + Math.PI * 0.55); rb.scale.set(0.8, 0.8, 0.6); }
    // cables que cruzan el pecho y el hombro
    const cable = (pts, r, mat) => { const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 24, r, 8); return T(tube, mat, 0, 0, 0); };
    cable([[-0.9, 1.3, -0.2], [-0.5, 0.9, -0.58], [-0.1, 0.4, -0.62], [0.35, 0.1, -0.58], [0.7, -0.35, -0.45]], 0.035, rubber);
    cable([[0.9, 1.25, -0.25], [0.5, 1.0, -0.6], [0.05, 0.55, -0.66], [-0.3, 0.0, -0.6]], 0.03, wireRed);
    cable([[-0.2, 1.5, -0.3], [-0.55, 1.1, -0.45], [-0.8, 0.6, -0.5]], 0.025, rubber);
    cable([[0.3, 1.5, -0.1], [0.75, 1.2, -0.3], [1.0, 0.7, -0.3]], 0.028, rubber);
    // placa de hombro (izquierda del espectador) con remaches y emblema
    const plate = T(new THREE.SphereGeometry(0.62, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), metal, -1.12, 1.3, 0.05, 1, 0.85, 1); plate.rotation.z = 0.35;
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; const rv = T(S(0.045, 10, 8), metal, -1.12 + Math.cos(a) * 0.5, 1.15, 0.05 + Math.sin(a) * 0.5, 1, 1, 1); }
    T(S(0.12, 16, 12), glow(0xb01818), -1.15, 1.72, -0.18, 1, 1, 0.4);       // emblema rojo
    T(S(0.5, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), metal, 1.12, 1.3, 0.05, 1, 0.45, 1).rotation.z = -0.3; // hombrera menor
    for (let i = 0; i < 5; i++) T(CONE(0.07, 0.28, 8), metal, -1.12 + (i - 2) * 0.16, 1.95 - Math.abs(i - 2) * 0.05, 0.05).rotation.z = (i - 2) * -0.15;

    // ----- cabeza -----
    const head = new THREE.Group(); head.position.set(0, 1.85, -0.25); head.rotation.x = 0.1; torso.add(head);
    const skull = put(head, S(0.5, 48, 32), skin, 0, 0.1, 0); skull.scale.set(0.92, 1.08, 1);
    faceDecal(skull, 0.5, tex('berserker.face', faceBerserker), { wide: 2.0, tall: 1.6, shift: 0.0, glowMap: tex('berserker.glow', glowBerserker), glowColor: 0xff7a20, glowIntensity: 2.0, roughness: 0.5 });
    const jaw = new THREE.Group(); jaw.position.set(0, -0.18, -0.08); head.add(jaw);
    put(jaw, S(0.36, 28, 18), skin, 0, -0.12, -0.04).scale.set(1, 0.55, 1.05);
    for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.0; put(jaw, CONE(0.028, 0.1 + (i % 2) * 0.04, 6), flat(0xd8cfae), Math.sin(a) * 0.3, -0.03, -Math.cos(a) * 0.3 * 0.9).rotation.x = Math.PI; }
    jaw.rotation.x = 0.35;
    put(head, C(0.2, 0.26, 0.4, 16), skin, 0, -0.35, 0.12);                  // cuello
    // malla de alambre sobre la cara
    for (let i = 0; i < 6; i++) { const a = 0.5 + i * 0.4; const w = put(head, new THREE.TorusGeometry(0.505, 0.007, 6, 40, Math.PI * 0.55), flat(0x8a8a8c, { metalness: 0.9, roughness: 0.3 }), 0, 0.12, 0); w.scale.set(0.92, 1.08, 1); w.rotation.set(a * 0.5 - 0.5, -0.1, Math.PI / 2 * 0 + (i - 3) * 0.18); }

    // ----- brazos (pivote en el hombro) -----
    function arm(side, bent) {
        const sh = new THREE.Group(); sh.position.set(side * 1.12, 1.15, 0.05); torso.add(sh);
        put(sh, S(0.4, 24, 18), skin, 0, 0, 0);
        put(sh, new THREE.CapsuleGeometry(0.3, 0.7, 10, 20), skin, 0, -0.62, 0).scale.set(1, 1, 0.95);       // bíceps
        const el = new THREE.Group(); el.position.set(0, -1.15, 0); sh.add(el);
        put(el, S(0.26, 20, 14), skin, 0, 0, 0);
        put(el, new THREE.CapsuleGeometry(0.23, 0.72, 10, 20), skin, 0, -0.62, 0);                       // antebrazo
        put(el, new THREE.TorusGeometry(0.25, 0.03, 8, 20), rubber, 0, -0.35, 0).rotation.x = Math.PI / 2;  // vendaje/cable
        const hand = new THREE.Group(); hand.position.set(0, -1.15, 0); el.add(hand);
        put(hand, S(0.2, 20, 14), skin, 0, 0, 0).scale.set(1, 1.1, 0.7);
        for (let f = 0; f < 4; f++) { const fg = put(hand, new THREE.CapsuleGeometry(0.035, 0.2, 4, 8), skin, (f - 1.5) * 0.075, -0.2, -0.04); fg.rotation.x = -0.25; put(hand, CONE(0.03, 0.14, 6), claw, (f - 1.5) * 0.075, -0.38, -0.08).rotation.x = Math.PI - 0.5; }
        sh.rotation.z = side * 0.12; el.rotation.x = bent;
        return { sh, el, hand };
    }
    const armL = arm(-1, -0.25), armR = arm(1, -0.55);
    armR.sh.rotation.x = -0.2;
    // bate con púas y alambre de espino (agarre fino arriba, cabeza gruesa abajo)
    const bat = new THREE.Group(); bat.position.set(0, -0.12, -0.02); bat.rotation.x = 0.25; armR.hand.add(bat);
    put(bat, new THREE.CylinderGeometry(0.075, 0.33, 2.6, 18), smat('berserker.bat', paintBat, { roughness: 0.8, bump: 0.8 }), 0, -1.0, 0);
    put(bat, new THREE.SphereGeometry(0.33, 18, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), smat('berserker.bat', paintBat, { roughness: 0.8, bump: 0.8 }), 0, -2.3, 0);
    for (let i = 0; i < 14; i++) { const a = i * 2.4, y = -1.3 - i * 0.07; const sp = put(bat, CONE(0.035, 0.26, 5), metal, Math.cos(a) * 0.26, y, Math.sin(a) * 0.26); sp.rotation.set(Math.sin(a) * 1.35, 0, -Math.cos(a) * 1.35); }
    put(bat, new THREE.TorusGeometry(0.3, 0.012, 6, 28), metal, 0, -1.65, 0).rotation.x = Math.PI / 2;
    put(bat, new THREE.TorusGeometry(0.28, 0.012, 6, 28), metal, 0, -1.85, 0).rotation.x = Math.PI / 2;

    // ----- pelvis y taparrabos -----
    M(S(0.7, 28, 20), skin, 0, 2.2, 0.05, 1.0, 0.6, 0.7);
    const cloth = M(new THREE.CylinderGeometry(0.62, 0.82, 0.8, 24, 1, true), rag, 0, 1.95, 0.03); cloth.material = rag.clone(); cloth.material.side = THREE.DoubleSide;
    M(B(0.5, 0.75, 0.04), rag, 0, 1.75, -0.62);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; M(B(0.16, 0.4 + (i % 3) * 0.12, 0.03), rag, Math.cos(a) * 0.74, 1.55, Math.sin(a) * 0.62).rotation.y = -a; }

    // ----- piernas: muslo, rodilla, pantorrilla, pie descalzo con garras -----
    const knees = [];
    for (const s of [-1, 1]) {
        const hip = new THREE.Group(); hip.position.set(s * 0.45, 2.15, 0); rig.add(hip);
        put(hip, new THREE.CapsuleGeometry(0.34, 0.8, 10, 20), skin, 0, -0.55, 0);
        const knee = new THREE.Group(); knee.position.set(0, -1.05, 0); hip.add(knee);
        put(knee, S(0.3, 20, 14), skin, 0, 0, 0);
        put(knee, new THREE.CapsuleGeometry(0.25, 0.85, 10, 20), skin, 0, -0.62, 0);
        const fo = new THREE.Group(); fo.position.set(0, -1.2, 0); knee.add(fo);
        put(fo, S(0.26, 20, 14), skin, 0, -0.04, -0.12).scale.set(1.0, 0.55, 1.6);
        for (let t = 0; t < 4; t++) { put(fo, new THREE.CapsuleGeometry(0.045, 0.14, 4, 8), skin, (t - 1.5) * 0.1, -0.1, -0.44).rotation.x = Math.PI / 2; put(fo, CONE(0.04, 0.12, 6), claw, (t - 1.5) * 0.1, -0.1, -0.6).rotation.x = -Math.PI / 2; }
        hip.rotation.x = 0; knees.push(knee);
        m.legs.push({ group: hip, phase: s > 0 ? 0 : Math.PI });
    }
    rig.position.y = 0.05;

    // luz roja ambiental muy suave (pone el tono rojizo de la referencia sin gastar luces)
    const aura = new THREE.PointLight(0xff2a10, 0.7, 7); aura.position.set(0, 3.6, -1.4); rig.add(aura);
    m.anim.push((t, dt, moving) => {
        const w = t * 9, br = Math.sin(t * 1.8) * 0.02;
        torso.rotation.x = -0.2 + br + (moving ? Math.sin(w * 2) * 0.03 : 0);
        jaw.rotation.x = 0.3 + Math.sin(t * 2.4) * 0.06;
        head.rotation.z = Math.sin(t * 1.2) * 0.04; head.rotation.y = Math.sin(t * 0.7) * 0.08;
        armL.sh.rotation.x = moving ? Math.sin(w + Math.PI) * 0.5 : Math.sin(t * 1.3) * 0.03;
        armR.sh.rotation.x = -0.2 + (moving ? Math.sin(w) * 0.12 : Math.sin(t * 1.3 + 1) * 0.03);
        knees.forEach((k, i) => { k.rotation.x = moving ? Math.max(0, Math.sin(w + (i ? Math.PI : 0) + 1.2)) * 0.9 : 0.1; });
        rig.position.y = 0.05 + (moving ? Math.abs(Math.sin(w)) * 0.1 : 0);
        aura.intensity = 0.65 + Math.sin(t * 5) * 0.1;
    });
    m.armsAnimated = true;
};

function faceClown(g, w, h) {
    g.clearRect(0, 0, w, h);
    // maquillaje blanco con grietas y mugre
    const grd = g.createRadialGradient(w * 0.5, h * 0.5, w * 0.05, w * 0.5, h * 0.5, w * 0.6);
    grd.addColorStop(0, 'rgba(246,244,238,1)'); grd.addColorStop(1, 'rgba(200,196,186,1)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) blob(g, rnd(w), rnd(h), w * rnd(0.02, 0.08), '120,110,100', rnd(0.05, 0.14));
    scratches(g, w, h, '90,80,80', 26, 0.35);
    // cejas azules caídas (tristes)
    g.strokeStyle = '#1c3fb0'; g.lineWidth = w * 0.022; g.lineCap = 'round';
    g.beginPath(); g.moveTo(w * 0.17, h * 0.3); g.quadraticCurveTo(w * 0.3, h * 0.2, w * 0.43, h * 0.34); g.stroke();
    g.beginPath(); g.moveTo(w * 0.83, h * 0.3); g.quadraticCurveTo(w * 0.7, h * 0.2, w * 0.57, h * 0.34); g.stroke();
    // ojos negros hundidos con aros oscuros
    for (const sx of [0.31, 0.69]) {
        blob(g, sx * w, h * 0.43, w * 0.17, '20,10,30', 0.55);
        ell(g, sx * w, h * 0.43, w * 0.07, h * 0.085, '#0a0608');
        ell(g, sx * w - w * 0.012, h * 0.41, w * 0.014, h * 0.02, 'rgba(255,255,255,0.8)');
    }
    // mejillas sucias
    blob(g, w * 0.2, h * 0.64, w * 0.1, '150,60,60', 0.25); blob(g, w * 0.8, h * 0.64, w * 0.1, '150,60,60', 0.25);
    // boca triste, labios rojos descoloridos
    g.strokeStyle = '#a01822'; g.lineWidth = w * 0.03; g.lineCap = 'round';
    g.beginPath(); g.moveTo(w * 0.34, h * 0.86); g.quadraticCurveTo(w * 0.5, h * 0.74, w * 0.66, h * 0.86); g.stroke();
    g.strokeStyle = '#3a0a0e'; g.lineWidth = w * 0.007;
    g.beginPath(); g.moveTo(w * 0.34, h * 0.86); g.quadraticCurveTo(w * 0.5, h * 0.76, w * 0.66, h * 0.86); g.stroke();
}

BUILDERS.minimini = (m) => {
    const rig = m.rig;
    // Payaso azul a gatas (referencia: MINI MINI.EXE): ropa azul desgastada con flecos, gola negra, manos grises con garras
    const blue = smat('mini.cloth', paint.cloth({ base: '#1b3fb8', line: 'rgba(0,0,60,0.18)', stain: '0,0,40', tears: true, weave: 64 }), { roughness: 0.95, bump: 0.7, side: THREE.DoubleSide });
    const blueDark = smat('mini.cloth2', paint.cloth({ base: '#122a82', line: 'rgba(0,0,30,0.25)', stain: '0,0,20', tears: true, weave: 50 }), { roughness: 1, bump: 0.6, side: THREE.DoubleSide });
    const gray = smat('mini.glove', paint.leather({ base: '#66666a' }), { roughness: 0.6, bump: 0.8 });
    const claw = flat(0x2a2a2c, { roughness: 0.4 });
    const skinW = smat('mini.skin', paint.flesh({ base: '#e8e6dc', alt: '#d2cfc4', blotch: '110,100,95', dark: '#6b655c', grain: 24 }), { roughness: 0.55, bump: 0.4 });
    const patch = smat('mini.patch', paint.metal({ base: '#3c3d42', rust: '60,50,40' }), { roughness: 0.6, metalness: 0.3, bump: 0.5 });
    const ruffM = flat(0x0b1030, { roughness: 0.8 });

    // ---- tronco: masa grande y encorvada, horizontal ----
    const body = new THREE.Group(); body.position.set(0, 2.2, 0.35); rig.add(body);
    const torso = put(body, S(1, 40, 28), blue, 0, 0, 0); torso.scale.set(1.55, 1.15, 2.3);
    const hump = put(body, S(1, 28, 20), blueDark, 0, 0.55, 0.9); hump.scale.set(1.2, 0.7, 1.3);
    // faldón con flecos colgando por debajo
    const fringes = [];
    for (let i = 0; i < 34; i++) {
        const a = (i / 34) * Math.PI * 2, rx = 1.45, rz = 2.1;
        const len = 0.8 + (i % 4) * 0.25;
        const f = put(body, B(0.22, len * 0.7, 0.02), blue, Math.cos(a) * rx, -0.95 - len * 0.35 + 0.2, Math.sin(a) * rz * 0.85);
        f.rotation.y = -a; f.castShadow = false; fringes.push(f);
    }
    // parches grises con remaches
    for (const [x, y, z, s] of [[-0.95, 0.2, -0.9, 1], [1.0, 0.1, 0.4, 0.8]]) {
        const p = put(body, S(0.4, 20, 14), patch, x, y, z); p.scale.set(1, 0.9, 0.35); p.rotation.set(0.2, x > 0 ? 0.5 : -0.5, 0);
        for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; put(body, S(0.03, 8, 6), claw, x + Math.cos(a) * 0.3 * s, y + Math.sin(a) * 0.3 * s, z + (x > 0 ? 0.1 : -0.1)); }
    }

    // ---- cabeza + gola ----
    const headG = new THREE.Group(); headG.position.set(0, 2.9, -1.85); rig.add(headG);
    const head = put(headG, S(0.55, 48, 32), skinW, 0, 0, 0); head.scale.set(0.95, 1.1, 1);
    faceDecal(head, 0.55, tex('mini.face', faceClown), { wide: 2.1, tall: 1.7, shift: 0.0, roughness: 0.5 });
    const nose = put(headG, S(0.12, 24, 18), flat(0xc41420, { roughness: 0.35 }), 0, -0.02, -0.57);
    put(headG, S(0.34, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), flat(0x1c3fb0, { roughness: 0.9 }), 0, 0.5, 0.05).scale.set(0.9, 0.4, 0.9);   // mechón azul en la coronilla
    for (const s of [-1, 1]) put(headG, S(0.12, 14, 10), skinW, s * 0.54, 0, 0.05).scale.set(0.5, 1, 0.8);   // orejas
    // gola: anillo de pliegues oscuros alrededor del cuello
    const ruff = new THREE.Group(); ruff.position.set(0, -0.62, 0.12); headG.add(ruff);
    for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2 + layer * 0.12, rr = 0.78 + layer * 0.14;
        const p = put(ruff, S(0.2, 14, 10), (i + layer) % 2 ? ruffM : blueDark, Math.cos(a) * rr, -0.12 - layer * 0.1, Math.sin(a) * rr);
        p.scale.set(1, 0.45, 1.5); p.rotation.y = -a + Math.PI / 2; p.castShadow = false;
    }
    put(ruff, new THREE.TorusGeometry(0.72, 0.17, 14, 40), ruffM, 0, -0.05, 0).rotation.x = Math.PI / 2;
    // flecos de la gola
    for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; const f = put(ruff, B(0.12, 0.4, 0.015), ruffM, Math.cos(a) * 1.0, -0.35, Math.sin(a) * 0.78); f.rotation.y = -a; f.castShadow = false; fringes.push(f); }

    // ---- brazos largos apoyados en el piso (manos grises enormes) ----
    function arm(side) {
        const sh = new THREE.Group(); sh.position.set(side * 1.35, 2.55, -1.25); rig.add(sh);
        put(sh, S(0.5, 24, 16), blue, 0, 0, 0);
        const up = put(sh, new THREE.CapsuleGeometry(0.4, 1.0, 10, 22), blue, 0, -0.85, 0); up.scale.set(1, 1, 1);
        const el = new THREE.Group(); el.position.set(0, -1.7, 0); sh.add(el);
        put(el, S(0.38, 20, 14), blue, 0, 0, 0);
        const lo = put(el, new THREE.CapsuleGeometry(0.34, 0.8, 10, 22), blue, 0, -0.7, 0);
        // manga con flecos
        for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const f = put(el, B(0.1, 0.5, 0.015), blueDark, Math.cos(a) * 0.38, -1.3, Math.sin(a) * 0.38); f.rotation.y = -a; f.castShadow = false; fringes.push(f); }
        const hand = new THREE.Group(); hand.position.set(0, -1.55, -0.05); el.add(hand);
        put(hand, S(0.5, 28, 20), gray, 0, 0, 0).scale.set(1.0, 0.55, 1.25);
        for (let f = 0; f < 4; f++) {
            const fg = put(hand, new THREE.CapsuleGeometry(0.09, 0.45, 6, 12), gray, (f - 1.5) * 0.2, -0.05, -0.55); fg.rotation.x = Math.PI / 2 - 0.15;
            put(hand, CONE(0.07, 0.3, 8), claw, (f - 1.5) * 0.2, -0.08, -0.95).rotation.x = -Math.PI / 2 - 0.1;
        }
        // brazo extendido hacia adelante y afuera (apoyo)
        sh.rotation.set(-0.25, 0, side * 0.3); el.rotation.set(-0.5, 0, side * 0.12); hand.rotation.x = 0.8; hand.scale.setScalar(1.45);
        return { sh, el, hand };
    }
    const armL = arm(-1), armR = arm(1);

    // ---- piernas traseras, dobladas ----
    const legs = [];
    for (const s of [-1, 1]) {
        const hip = new THREE.Group(); hip.position.set(s * 0.95, 2.1, 2.0); rig.add(hip);
        put(hip, new THREE.CapsuleGeometry(0.46, 0.9, 10, 22), blue, 0, -0.55, 0.15);
        const kn = new THREE.Group(); kn.position.set(0, -1.15, 0.3); hip.add(kn);
        put(kn, S(0.42, 20, 14), patch, 0, 0, 0).scale.set(1, 1, 0.7);
        put(kn, new THREE.CapsuleGeometry(0.36, 0.8, 10, 22), blue, 0, -0.55, 0.1);
        for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const f = put(kn, B(0.1, 0.5, 0.015), blueDark, Math.cos(a) * 0.4, -1.2, Math.sin(a) * 0.4 + 0.1); f.rotation.y = -a; f.castShadow = false; fringes.push(f); }
        put(kn, S(0.4, 20, 14), gray, 0, -1.05, -0.2).scale.set(1, 0.5, 1.4);
        hip.rotation.x = 0.35; kn.rotation.x = -0.4;
        legs.push({ hip, kn, s });
    }
    rig.scale.setScalar(1.25);
    m.armsAnimated = true;
    m.anim.push((t, dt, moving) => {
        const w = t * 6;
        body.position.y = 2.2 + (moving ? Math.abs(Math.sin(w)) * 0.1 : Math.sin(t * 1.4) * 0.04);
        body.rotation.z = moving ? Math.sin(w) * 0.05 : 0;
        headG.position.y = 2.9 + (moving ? Math.sin(w * 2) * 0.05 : Math.sin(t * 1.4) * 0.04);
        headG.rotation.z = Math.sin(t * 1.1) * 0.08; headG.rotation.y = Math.sin(t * 0.6) * 0.15;
        armL.sh.rotation.x = -0.25 + (moving ? Math.sin(w) * 0.35 : Math.sin(t * 1.2) * 0.02);
        armR.sh.rotation.x = -0.25 + (moving ? Math.sin(w + Math.PI) * 0.35 : Math.sin(t * 1.2 + 1) * 0.02);
        legs.forEach((l, i) => { l.hip.rotation.x = 0.35 + (moving ? Math.sin(w + (i ? 0 : Math.PI)) * 0.3 : 0); });
        fringes.forEach((f, i) => { f.rotation.x = Math.sin(t * 2 + i) * 0.06 + (moving ? Math.sin(w + i) * 0.12 : 0); });
    });
};

BUILDERS.spiked = (m) => {
    const rig = m.rig;
    // Acorazado: figura humanoide con armadura oxidada, casco azul y cientos de púas de metal (referencia: foto del pasillo)
    const armor = smat('spk.armor', paint.metal({ base: '#4c4f46', rust: '140,70,25' }), { roughness: 0.55, metalness: 0.6, bump: 0.9 });
    const cloth = smat('spk.cloth', paint.cloth({ base: '#2a2c26', stain: '30,20,10', tears: true, weave: 70 }), { roughness: 1, bump: 0.6 });
    const helmet = smat('spk.helmet', paint.metal({ base: '#3f6a8c', rust: '90,60,30' }), { roughness: 0.4, metalness: 0.55, bump: 0.6 });
    const spike = flat(0xb8bcc2, { metalness: 0.9, roughness: 0.3 });
    const rubber = flat(0x0c0c0e, { roughness: 0.6 });
    const T = (p, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = put(p, geo, mat, x, y, z); o.scale.set(sx, sy, sz); return o; };

    const torso = new THREE.Group(); torso.position.set(0, 2.7, 0); torso.rotation.x = -0.08; rig.add(torso);
    T(torso, new THREE.CapsuleGeometry(0.62, 1.0, 12, 28), armor, 0, 0.5, 0, 1, 1, 0.78);
    T(torso, new THREE.CapsuleGeometry(0.5, 0.5, 10, 22), cloth, 0, -0.55, 0, 1, 1, 0.8);
    T(torso, B(1.3, 0.12, 0.7), rubber, 0, 0.0, 0);                                       // cinturón
    for (const s of [-1, 1]) T(torso, S(0.48, 24, 16), armor, s * 0.85, 1.12, 0, 1, 0.7, 1);   // hombreras
    // bandolera + cables
    const band = T(torso, new THREE.TorusGeometry(0.66, 0.05, 8, 40, Math.PI * 1.1), rubber, 0, 0.6, 0.0); band.rotation.set(Math.PI / 2 + 0.2, 0.7, 0); band.scale.set(1, 1, 0.78);
    for (let i = 0; i < 4; i++) T(torso, new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), rubber, -0.4 + i * 0.27, 0.65, -0.5, 1, 1, 1).rotation.z = 0.2;

    // ----- púas: salen en todas direcciones desde el tronco, hombros y espalda -----
    const spikes = [];
    function spk(parent, cx, cy, cz, dx, dy, dz, len, r) {
        const g = new THREE.Group(); g.position.set(cx, cy, cz);
        const dir = new THREE.Vector3(dx, dy, dz).normalize();
        g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        const sh = put(g, new THREE.CylinderGeometry(r * 0.25, r, len, 6), spike, 0, len / 2, 0); sh.castShadow = false;
        put(g, new THREE.SphereGeometry(r * 1.8, 8, 6), armor, 0, 0, 0).castShadow = false;
        parent.add(g); spikes.push(g); return g;
    }
    let seed = 7; const rr = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 70; i++) {                         // tronco / espalda
        const a = rr() * Math.PI * 2, y = -0.4 + rr() * 1.6;
        const ex = Math.cos(a) * 0.62, ez = Math.sin(a) * 0.48;
        spk(torso, ex, y, ez, Math.cos(a) * 1.0, (rr() - 0.4) * 0.8, Math.sin(a) * 1.0, 0.9 + rr() * 0.9, 0.035);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) spk(torso, s * (0.85 + (rr() - 0.5) * 0.3), 1.2, (rr() - 0.5) * 0.5, s * 0.6, 1.1, (rr() - 0.5) * 0.8, 0.8 + rr() * 0.8, 0.04);
    for (let i = 0; i < 5; i++) spk(torso, (i - 2) * 0.1, 1.55, 0.1, (i - 2) * 0.2, 1.0, 0.3, 0.5 + rr() * 0.3, 0.025);  // corona de púas sobre el casco

    // ----- cabeza: casco azul con visor oscuro -----
    const head = new THREE.Group(); head.position.set(0, 1.68, -0.05); torso.add(head);
    T(head, S(0.46, 40, 28), helmet, 0, 0.08, 0, 0.95, 1.05, 1.0);
    T(head, B(0.62, 0.17, 0.12), flat(0x07080a, { roughness: 0.2, metalness: 0.8 }), 0, 0.02, -0.42);          // visor
    T(head, B(0.5, 0.025, 0.02), glow(0x9fd8ff), 0, 0.02, -0.485);                                           // ranura luminosa
    T(head, new THREE.CylinderGeometry(0.2, 0.26, 0.34, 18), cloth, 0, -0.4, 0);                              // cuello
    T(head, new THREE.CylinderGeometry(0.24, 0.3, 0.2, 18), rubber, 0, -0.18, -0.2, 1, 1, 0.7);               // mentonera

    // ----- brazos con placas -----
    function arm(side) {
        const sh = new THREE.Group(); sh.position.set(side * 1.0, 1.15, 0); torso.add(sh);
        T(sh, new THREE.CapsuleGeometry(0.2, 0.9, 8, 18), cloth, 0, -0.65, 0);
        T(sh, S(0.26, 16, 12), armor, 0, -0.05, 0, 1, 0.8, 1);
        const el = new THREE.Group(); el.position.set(0, -1.25, 0); sh.add(el);
        T(el, new THREE.CapsuleGeometry(0.17, 0.85, 8, 18), cloth, 0, -0.55, 0);
        T(el, B(0.34, 0.5, 0.34), armor, 0, -0.5, 0);                                                           // bracera
        for (let i = 0; i < 5; i++) spk(el, 0, -0.3 - i * 0.1, 0, side * (1 + (i % 2)), 0.2, (i - 2) * 0.5, 0.45 + (i % 3) * 0.15, 0.025);
        const hand = T(el, S(0.17, 16, 12), flat(0x1a1a1c, { roughness: 0.6 }), 0, -1.15, 0, 1, 1.2, 0.8);
        sh.rotation.set(0.05, 0, side * 0.12); el.rotation.x = -0.25;
        return { sh, el };
    }
    const armL = arm(-1), armR = arm(1);

    // ----- piernas + botas -----
    const legs = [];
    for (const s of [-1, 1]) {
        const hip = new THREE.Group(); hip.position.set(s * 0.35, 2.05, 0); rig.add(hip);
        T(hip, new THREE.CapsuleGeometry(0.27, 0.8, 8, 18), cloth, 0, -0.5, 0);
        T(hip, B(0.5, 0.55, 0.45), armor, 0, -0.55, -0.02);
        const kn = new THREE.Group(); kn.position.set(0, -1.05, 0); hip.add(kn);
        T(kn, S(0.27, 16, 12), armor, 0, 0, -0.08, 1, 0.9, 0.7);
        T(kn, new THREE.CapsuleGeometry(0.23, 0.7, 8, 18), cloth, 0, -0.55, 0);
        T(kn, new THREE.CylinderGeometry(0.28, 0.3, 0.6, 18), flat(0x16140f, { roughness: 0.6 }), 0, -0.9, 0);   // caña de la bota
        T(kn, S(0.3, 18, 12), flat(0x16140f, { roughness: 0.55 }), 0, -1.22, -0.14, 1, 0.5, 1.7);
        legs.push({ hip, kn, s });
        m.legs.push({ group: hip, phase: s > 0 ? 0 : Math.PI });
    }
    rig.scale.setScalar(1.2);
    m.armsAnimated = true;
    m.anim.push((t, dt, moving) => {
        const w = t * 8;
        torso.rotation.x = -0.08 + (moving ? Math.sin(w * 2) * 0.02 : Math.sin(t * 1.4) * 0.01);
        head.rotation.y = Math.sin(t * 0.8) * 0.12; head.rotation.z = Math.sin(t * 1.1) * 0.03;
        armL.sh.rotation.x = 0.05 + (moving ? Math.sin(w + Math.PI) * 0.4 : Math.sin(t * 1.3) * 0.02);
        armR.sh.rotation.x = 0.05 + (moving ? Math.sin(w) * 0.4 : Math.sin(t * 1.3 + 1) * 0.02);
        legs.forEach((l, i) => { l.kn.rotation.x = moving ? Math.max(0, Math.sin(w + (i ? Math.PI : 0) + 1.2)) * 0.7 : 0.05; });
        rig.position.y = moving ? Math.abs(Math.sin(w)) * 0.07 : 0;
        spikes.forEach((s, i) => { s.scale.y = 1 + Math.sin(t * 1.5 + i) * 0.015; });
    });
};

BUILDERS.barista = (m) => {
    const rig = m.rig;
    const stalk = smat('barista.stalk', paint.flesh({ base: '#e6d6b8', blotch: '170,130,90', dark: '90,60,30', grain: 22 }), { roughness: 0.75, bump: 0.3 });
    const shirt = smat('barista.shirt', paint.cloth({ base: '#e3dfd2', stain: '90,60,30' }), { roughness: 1 });
    const apron = smat('barista.apron', paintApron, { roughness: 1 });
    const metal = smat('barista.cart', paintCart, { roughness: 0.5, metalness: 0.5 });
    const dark = flat(0x1c1410, { roughness: 0.6 });
    const torso = put(rig, C(0.62, 0.78, 2.1, 16), shirt, 0, 1.75, 0.2);
    put(rig, B(1.15, 1.35, 0.1), apron, 0, 1.55, -0.52).rotation.x = 0.04;
    const headG = new THREE.Group(); headG.position.set(0, 3.35, 0.2); rig.add(headG);
    const head = put(headG, S(0.62, 28, 22), stalk); head.scale.set(1, 1.05, 1);
    faceDecal(head, 0.62, tex('barista.face', faceBarista), { wide: 1.95, tall: 1.5 });
    const cap = put(headG, new THREE.SphereGeometry(1.05, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.5), smat('barista.cap', paintCap, { roughness: 0.55, bump: 0.3 }), 0, 0.22, 0); cap.scale.set(1, 0.72, 1);
    put(headG, C(1.02, 1.0, 0.12, 24), flat(0xe9ddc0), 0, 0.2, 0);
    for (const s of [-1, 1]) {
        const arm = new THREE.Group(); arm.position.set(s * 0.82, 2.55, 0.05); arm.rotation.set(1.15, 0, s * 0.18); rig.add(arm);
        put(arm, C(0.17, 0.13, 1.7, 8), shirt, 0, -0.85, 0); put(arm, S(0.19, 20, 14), stalk, 0, -1.75, 0);
        m.arms.push({ group: arm, phase: s > 0 ? 0 : Math.PI, base: 1.15, amp: 0.1 });
    }
    // carrito de café
    put(rig, B(2.6, 1.3, 1.5), metal, 0, 0.95, -1.35);
    put(rig, B(2.75, 0.1, 1.65), flat(0xd8d2c0, { metalness: 0.6, roughness: 0.3 }), 0, 1.65, -1.35);
    for (const x of [-1.0, 1.0]) for (const z of [-0.8, -1.9]) put(rig, C(0.2, 0.2, 0.1, 28), dark, x, 0.2, z).rotation.z = Math.PI / 2;
    const cup = flat(0xf4f0e6, { roughness: 0.4 });
    for (const x of [-0.7, 0, 0.7]) { put(rig, C(0.2, 0.15, 0.36, 12), cup, x, 1.88, -1.3); put(rig, C(0.17, 0.17, 0.02, 12), flat(0x2a1208), x, 2.07, -1.3); }
    const steam = [];
    for (let i = 0; i < 6; i++) { const p = put(rig, S(0.15, 20, 14), glow(0xffffff, 0.22), -0.7 + (i % 3) * 0.7, 2.2, -1.3); p.userData.o = i; steam.push(p); p.castShadow = false; }
    for (const s of [-1, 1]) { const leg = limb(rig, dark, 0.9, 0.2, 0.17, s * 0.33, 0.9, 0.15); m.legs.push({ group: leg, phase: s > 0 ? 0 : Math.PI }); }
    m.anim.push((t) => {
        headG.rotation.z = Math.sin(t * 1.5) * 0.08;
        steam.forEach((p) => { const k = ((t * 0.5 + p.userData.o * 0.17) % 1); p.position.y = 2.05 + k * 1.2; p.material.opacity = 0.28 * (1 - k); p.scale.setScalar(0.7 + k * 1.5); });
        for (const a of m.arms) a.group.rotation.x = a.base + Math.sin(t * 3 + a.phase) * a.amp;
    });
    m.armsAnimated = true;
};

BUILDERS.cloak = (m) => {
    const rig = m.rig;
    const cloth = smat('cloak.cloth', paint.cloth({ base: '#1d1b1e', line: 'rgba(255,255,255,0.05)', stain: '0,0,0', tears: true, weave: 70 }), { roughness: 1, bump: 0.5, side: THREE.DoubleSide });
    const body = put(rig, CONE(1.35, 4.5, 22), cloth, 0, 2.25, 0);
    const tatters = [];
    for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, r = 1.28, len = rnd(0.5, 1.1);
        const t = put(rig, CONE(0.22, len, 4), cloth, Math.cos(a) * r, len * 0.5 - 0.05, Math.sin(a) * r);
        t.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12); t.rotation.x += Math.PI; t.position.y = len * 0.45; tatters.push(t);
    }
    const head = put(rig, S(0.7, 28, 20), cloth, 0, 4.2, 0); head.scale.set(1, 1.15, 1.1);
    faceDecal(head, 0.7, tex('cloak.face', faceCloak), { wide: 1.9, tall: 1.5, glowMap: tex('cloak.glow', glowCloak), glowColor: 0xffa020, glowIntensity: 1.8 });
    const hood = put(rig, CONE(0.9, 1.4, 20), cloth, 0, 4.8, 0.2); hood.rotation.x = -0.35;
    const lan = new THREE.Group(); lan.position.set(1.1, 2.9, -0.8); rig.add(lan);
    put(lan, C(0.01, 0.01, 0.5, 4), flat(0x333333), 0, 0.25, 0);
    put(lan, C(0.2, 0.2, 0.42, 8), flat(0x2a2a2e, { metalness: 0.8, roughness: 0.4, opacity: 0.9 }), 0, -0.1, 0);
    const flame = put(lan, S(0.14, 20, 14), glow(0xffaa20), 0, -0.08, 0);
    const sleeve = put(rig, C(0.22, 0.16, 1.6, 8), cloth, 0.95, 3.35, -0.35); sleeve.rotation.set(-0.7, 0, -0.55);
    const light = new THREE.PointLight(0xffaa00, 2, 7); light.position.set(0, 3.5, -1); rig.add(light);
    m.anim.push((t) => {
        lan.rotation.z = Math.sin(t * 2.1) * 0.12; flame.scale.setScalar(0.9 + Math.sin(t * 17) * 0.12);
        light.intensity = 1.8 + Math.sin(t * 13) * 0.4 + Math.sin(t * 7.3) * 0.3;
        body.rotation.y = Math.sin(t * 0.6) * 0.05; tatters.forEach((x, i) => { x.rotation.z += Math.sin(t * 2 + i) * 0.002; });
        rig.position.y = Math.sin(t * 1.5) * 0.12;
    });
};

BUILDERS.shadow = (m) => {
    const rig = m.rig;
    const inkO = new THREE.MeshBasicMaterial({ color: 0x16162a, transparent: true, opacity: 0.55, depthWrite: false });
    const inkI = new THREE.MeshBasicMaterial({ color: 0x020204, transparent: true, opacity: 0.96 });
    const blobs = [];
    for (const [y, rx, ry, rz] of [[1.6, 1.0, 1.7, 0.7], [3.1, 0.9, 1.5, 0.65], [4.3, 0.55, 0.65, 0.5]]) {
        const o = put(rig, S(1, 20, 14), inkO, 0, y, 0); o.scale.set(rx * 1.3, ry * 1.25, rz * 1.3); o.castShadow = false;
        const i = put(rig, S(1, 20, 14), inkI, 0, y, 0); i.scale.set(rx, ry, rz); i.castShadow = false; blobs.push(i, o);
    }
    const head = put(rig, S(0.55, 24, 18), inkI, 0, 4.45, -0.02); head.scale.set(0.9, 1.15, 0.9); head.castShadow = false;
    faceDecal(head, 0.55, tex('shadow.face', faceShadow), { wide: 1.9, tall: 1.5, glowMap: tex('shadow.glow', glowShadow), glowColor: 0xffffff, glowIntensity: 2.0 });
    const tend = [];
    for (let i = 0; i < 7; i++) {
        const g = new THREE.Group(); const a = (i / 7) * Math.PI * 2; g.position.set(Math.cos(a) * 0.7, 0.9 + (i % 3) * 0.5, Math.sin(a) * 0.5);
        put(g, C(0.02, 0.15, rnd(1.6, 2.6), 6), inkO, 0, -0.9, 0).castShadow = false; g.rotation.set(Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4);
        rig.add(g); tend.push(g);
    }
    for (const s of [-1, 1]) for (let c = 0; c < 4; c++) { const cl = put(rig, CONE(0.04, 0.55, 5), inkI, s * (1.0 + c * 0.1), 2.0 - c * 0.1, -0.5); cl.rotation.set(-1.1, 0, s * 0.3); cl.castShadow = false; }
    m.anim.push((t) => {
        rig.position.y = Math.sin(t * 1.3) * 0.18;
        blobs.forEach((b, i) => { const k = 1 + Math.sin(t * 2.2 + i * 1.3) * 0.04; b.scale.x *= 1; b.rotation.y = Math.sin(t * 0.8 + i) * 0.2; b.scale.y = b.scale.y * 0.9 + b.scale.y * 0.1 * k; });
        tend.forEach((g, i) => { g.rotation.z = Math.sin(t * 1.8 + i * 0.9) * 0.45; g.rotation.x = Math.cos(t * 1.5 + i * 1.1) * 0.35; });
    });
};

BUILDERS.slender = (m) => {
    const rig = m.rig;
    const suit = smat('slender.suit', paint.stripes({ base: '#0b0b0f', line: 'rgba(255,255,255,0.07)', count: 40 }), { roughness: 0.85, bump: 0.2 });
    const skin = smat('slender.skin', paint.flesh({ base: '#e8e4de', blotch: '150,150,150', dark: '80,80,80', grain: 14 }), { roughness: 0.4 });
    const torso = put(rig, B(1.0, 2.9, 0.55), suit, 0, 3.3, 0); torso.scale.set(1, 1, 1);
    const shirt = put(rig, new THREE.PlaneGeometry(0.62, 2.1), smat('slender.shirt', paintShirt, { roughness: 0.9 }, { aspect: 2.0 }), 0, 3.55, -0.285); shirt.rotation.y = Math.PI;
    put(rig, B(1.15, 0.3, 0.62), suit, 0, 4.7, 0).scale.set(1, 1, 1);
    put(rig, C(0.14, 0.18, 0.5, 10), skin, 0, 5.0, 0);
    const head = put(rig, S(0.5, 32, 24), skin, 0, 5.45, -0.02); head.scale.set(0.85, 1.2, 0.92);
    for (const s of [-1, 1]) {
        const arm = new THREE.Group(); arm.position.set(s * 0.65, 4.65, 0); arm.rotation.z = s * 0.08; rig.add(arm);
        put(arm, C(0.11, 0.09, 2.6, 8), suit, 0, -1.3, 0);
        const fore = new THREE.Group(); fore.position.set(0, -2.6, 0); fore.rotation.x = -0.2; arm.add(fore);
        put(fore, C(0.09, 0.07, 2.4, 8), suit, 0, -1.2, 0);
        put(fore, S(0.11, 20, 14), skin, 0, -2.45, 0).scale.set(1, 1.7, 0.6);
        m.arms.push({ group: arm, phase: s > 0 ? 0 : Math.PI });
    }
    const tent = [];
    for (let i = 0; i < 4; i++) {
        const g = new THREE.Group(); g.position.set((i - 1.5) * 0.28, 4.4, 0.35); rig.add(g);
        const seg1 = put(g, C(0.05, 0.035, 2.4, 6), flat(0x050507), 0, -1.2, 0); const g2 = new THREE.Group(); g2.position.set(0, -2.4, 0); g.add(g2);
        put(g2, C(0.035, 0.015, 2.0, 6), flat(0x050507), 0, -1.0, 0); g.rotation.set(0.9 + i * 0.1, 0, (i - 1.5) * 0.4); tent.push([g, g2]);
    }
    for (const s of [-1, 1]) { const leg = limb(rig, suit, 2.0, 0.18, 0.13, s * 0.3, 1.95, 0); foot(leg, flat(0x050505), 2.0, 0.12); put(leg, S(0.2, 20, 14), flat(0x050505), 0, -2.0, -0.12); m.legs.push({ group: leg, phase: s > 0 ? 0 : Math.PI }); }
    m.anim.push((t) => {
        head.rotation.z = Math.sin(t * 0.7) * 0.1; head.rotation.y = Math.sin(t * 0.5) * 0.15;
        tent.forEach(([a, b], i) => { a.rotation.z = (i - 1.5) * 0.4 + Math.sin(t * 1.6 + i) * 0.18; b.rotation.z = Math.sin(t * 2.2 + i) * 0.35; });
    });
};

// ---------------------------------------------------------------
// Utilidades de "visión"
// ---------------------------------------------------------------
// ¿Hay paredes entre dos puntos? (se avanza por el segmento de metro en metro)
function hasLineOfSight(maze, ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.ceil(d / 1.0));
    for (let i = 1; i < steps; i++) {
        const k = i / steps;
        if (maze.isWall(ax + (bx - ax) * k, az + (bz - az) * k)) return false;
    }
    return true;
}
const lerpAngle = (a, b, k) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * k; };

// ---------------------------------------------------------------
// Clase Monster (misma interfaz que antes)
// ---------------------------------------------------------------
// ---------------------------------------------------------------
// Monstruos con imagen de referencia: se usa la imagen recortada, así se ve IDÉNTICA.
// Siempre te mira de frente (como un "sprite"). Si la imagen no carga, se usa el modelo 3D.
// Para agregar otro: guarda el PNG con fondo transparente en /monsters y añade una línea aquí.
// ---------------------------------------------------------------
const SPRITES = {
    berserker: { src: './monsters/berserker.png', height: 5.8, relief: true, depth: 0.62 },
};

// Convierte la foto recortada en un volumen 3D: la distancia al borde de la silueta da el grosor (como inflarla),
// y la foto cubre el frente y la espalda. Así gira en 3D, no es una imagen plana.
function buildRelief(tex, wid, hgt, depth) {
    const img = tex.image, W = 160, H = Math.round(W * img.height / img.width);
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
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; s += lum[yy * W + xx]; n++; }
        blur[y * W + x] = s / n;
    }
    let mx = 0; for (let i = 0; i < d.length; i++) if (d[i] < INF && d[i] > mx) mx = d[i];
    const geo = new THREE.PlaneGeometry(wid, hgt, W - 1, H - 1), pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const k = Math.min(1, d[i] / (mx * 0.7));
        const body = d[i] > 0 ? depth * Math.pow(k, 0.55) : 0;                       // forma redondeada del cuerpo
        const form = d[i] > 2 ? (blur[i] - 0.3) * 0.5 * Math.min(1, d[i] / 8) : 0;    // volumen según luces y sombras
        pos.setZ(i, Math.max(0, body + form));
    }
    geo.computeVertexNormals();
    // mapa de normales sacado de la foto: la piel, venas y placas reaccionan a la linterna
    const nc = document.createElement('canvas'); nc.width = img.width; nc.height = img.height;
    const ng = nc.getContext('2d'); ng.drawImage(img, 0, 0); const nd = ng.getImageData(0, 0, nc.width, nc.height), p = nd.data, NW = nc.width, NH = nc.height;
    const L = new Float32Array(NW * NH); for (let i = 0; i < L.length; i++) L[i] = (p[i * 4] * 0.3 + p[i * 4 + 1] * 0.59 + p[i * 4 + 2] * 0.11) / 255;
    for (let y = 0; y < NH; y++) for (let x = 0; x < NW; x++) {
        const xl = Math.max(0, x - 1), xr = Math.min(NW - 1, x + 1), yu = Math.max(0, y - 1), yd = Math.min(NH - 1, y + 1);
        const dx = (L[y * NW + xr] - L[y * NW + xl]) * 3.2, dy = (L[yd * NW + x] - L[yu * NW + x]) * 3.2;
        const len = Math.hypot(dx, dy, 1), i = (y * NW + x) * 4;
        p[i] = (-dx / len * 0.5 + 0.5) * 255; p[i + 1] = (dy / len * 0.5 + 0.5) * 255; p[i + 2] = (1 / len * 0.5 + 0.5) * 255; p[i + 3] = 255;
    }
    ng.putImageData(nd, 0, 0);
    const nTex = new THREE.CanvasTexture(nc); nTex.anisotropy = 8;
    return { geo, nTex, W, H };
}
const texLoader = new THREE.TextureLoader();
let shadowTex = null;
function blobShadowTexture() {
    if (shadowTex) return shadowTex;
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); shadowTex = new THREE.CanvasTexture(c); return shadowTex;
}

export class Monster {
    constructor(scene, type = 'smiler', isForest = false) {
        this.mesh = new THREE.Group();
        this.rig = new THREE.Group(); this.mesh.add(this.rig);
        this.speed = 5.0;
        this.isFrozen = false;
        this.type = BUILDERS[type] ? type : 'smiler';
        this.legs = []; this.arms = []; this.anim = [];
        this.t = 0; this.moving = false; this.yaw = 0;
        BUILDERS[this.type](this);
        scene.add(this.mesh);
        this.sprite = null; this.viewer = null;
        if (SPRITES[this.type]) this.loadSprite(SPRITES[this.type]);
    }

    loadSprite(cfg) {
        texLoader.load(cfg.src, (t) => {
            t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
            const aspect = t.image.width / t.image.height, hgt = cfg.height, wid = hgt * aspect;
            const mat = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.4, roughness: 1, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide });
            const g = new THREE.Group();
            let plane;
            if (cfg.relief) {
                const R = buildRelief(t, wid, hgt, cfg.depth || 0.6);
                mat.normalMap = R.nTex; mat.normalScale = new THREE.Vector2(1.1, 1.1); mat.roughness = 0.7; mat.needsUpdate = true;
                const geoF = R.geo, geoB = R.geo.clone();
                const front = new THREE.Mesh(geoF, mat); front.rotation.y = Math.PI;                       // frente mira a -Z
                const bmat = mat.clone(); bmat.color = new THREE.Color(0x777777); bmat.emissiveIntensity = 0.18;
                const back = new THREE.Mesh(geoB, bmat); back.rotation.y = Math.PI; back.scale.z = -1;     // espalda (foto más oscura)
                plane = new THREE.Group(); plane.add(front, back); plane.position.y = hgt / 2; g.add(plane);
                front.castShadow = back.castShadow = true;
                this.reliefData = { geoF, geoB, base: Float32Array.from(geoF.attributes.position.array), hgt, wid };
            } else {
            plane = new THREE.Mesh(new THREE.PlaneGeometry(wid, hgt), mat);
            plane.position.y = hgt / 2; plane.castShadow = false; g.add(plane);
            }
            const sh = new THREE.Mesh(new THREE.PlaneGeometry(wid * 0.9, wid * 0.9), new THREE.MeshBasicMaterial({ map: blobShadowTexture(), transparent: true, depthWrite: false }));
            sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; this.mesh.add(sh);
            this.sprite = g; this.spritePlane = plane; this.spriteH = hgt;
            this.mesh.add(g); this.rig.visible = false;     // oculta el modelo de respaldo
            this.relief = !!cfg.relief; this.billboard();
        }, undefined, () => { /* sin imagen: se queda el modelo 3D */ });
    }

    // Camina deformando el volumen: las piernas se balancean y el torso respira
    walkRelief(moving) {
        const R = this.reliefData, pf = R.geoF.attributes.position, pb = R.geoB.attributes.position, base = R.base;
        const w = this.t * 7, amp = moving ? 1 : 0; this.walkAmp = (this.walkAmp ?? 0) + (amp - (this.walkAmp ?? 0)) * 0.15;
        if (this.walkAmp < 0.01 && this.walkWas === false) return;
        this.walkWas = this.walkAmp >= 0.01;
        const hip = 0.5;
        for (let i = 0; i < pf.count; i++) {
            const x = pf.getX(i), y = pf.getY(i), f = (y + R.hgt / 2) / R.hgt;
            let s = 0, lift = 0;
            if (f < hip) {
                const k = (hip - f) / hip, side = x < 0 ? 1 : -1;          // pierna izquierda/derecha de la imagen
                s = Math.sin(w + (side > 0 ? 0 : Math.PI)) * 0.55 * k * this.walkAmp;
                lift = Math.max(0, Math.sin(w + (side > 0 ? 0 : Math.PI) + 1.4)) * 0.18 * k * k * this.walkAmp;
            } else if (f < 0.8 && Math.abs(x) > R.wid * 0.26) {              // brazos
                const k = (f - hip) / 0.3, side = x < 0 ? 1 : -1;
                s = Math.sin(w + (side > 0 ? Math.PI : 0)) * 0.28 * (1 - Math.abs(k - 0.5)) * this.walkAmp;
            }
            pf.setZ(i, base[i * 3 + 2] - s); pb.setZ(i, base[i * 3 + 2] + s);
            pf.setY(i, base[i * 3 + 1] + lift); pb.setY(i, base[i * 3 + 1] + lift);
        }
        pf.needsUpdate = pb.needsUpdate = true;
    }

    // Gira la imagen hacia el jugador (ignora la rotación del cuerpo)
    billboard() {
        if (!this.sprite || !this.viewer || this.relief) return;
        const dx = this.viewer.x - this.mesh.position.x, dz = this.viewer.z - this.mesh.position.z;
        this.sprite.rotation.y = Math.atan2(dx, dz) - this.mesh.rotation.y;
    }

    // Busca la siguiente celda hacia el jugador rodeando paredes (BFS en la cuadrícula).
    nextStep(maze, px, pz) {
        const C = 10, g = maze.grid, n = maze.size;
        const sx = Math.floor(this.mesh.position.x / C), sz = Math.floor(this.mesh.position.z / C);
        const tx = Math.floor(px / C), tz = Math.floor(pz / C);
        if (sx === tx && sz === tz) return { x: px, z: pz };
        const prev = new Map(), key = (x, z) => z * n + x, q = [[sx, sz]];
        prev.set(key(sx, sz), -1);
        while (q.length) {
            const [x, z] = q.shift();
            if (x === tx && z === tz) break;
            for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
                const nx = x + dx, nz = z + dz;
                if (nx < 0 || nz < 0 || nx >= n || nz >= n || g[nz][nx] === 1 || prev.has(key(nx, nz))) continue;
                prev.set(key(nx, nz), key(x, z)); q.push([nx, nz]);
            }
        }
        let k = key(tx, tz);
        if (!prev.has(k)) return null;
        while (prev.get(k) !== key(sx, sz) && prev.get(k) !== -1) k = prev.get(k);
        return { x: (k % n) * C + C / 2, z: Math.floor(k / n) * C + C / 2 };
    }

    // ¿Te está mirando el jugador? playerDir es hacia dónde mira (plano XZ, normalizado).
    // OJO: antes el signo estaba al revés (se congelaba al darle la espalda).
    isBeingStaredAt(playerPos, playerDir, maze, dx, dz, dist) {
        if (dist > FREEZE_DISTANCE) return false;
        const toMonsterX = -dx / dist, toMonsterZ = -dz / dist;           // del jugador hacia el monstruo
        const facing = playerDir.x * toMonsterX + playerDir.z * toMonsterZ;
        if (facing < (this.isFrozen ? FREEZE_KEEP : FREEZE_ENTER)) return false;
        return hasLineOfSight(maze, playerPos.x, playerPos.z, this.mesh.position.x, this.mesh.position.z);
    }

    // Anima sin mover (para el cliente en multijugador y mientras espera)
    animate(dt, moving = this.moving) {
        this.t += dt; this.moving = moving;
        const time = this.t * 9;
        for (const l of this.legs) l.group.rotation.x = moving ? Math.sin(time + l.phase) * 0.55 : l.group.rotation.x * 0.85;
        if (!this.armsAnimated) for (const a of this.arms) a.group.rotation.x = moving ? Math.sin(time + a.phase) * 0.35 : a.group.rotation.x * 0.85;
        for (const f of this.anim) f(this.t, dt, moving);
        if (this.reliefData) this.walkRelief(moving);
        if (this.sprite) {
            const w = this.t * 7;
            this.sprite.position.y = moving ? Math.abs(Math.sin(w)) * 0.14 : Math.sin(this.t * 1.5) * 0.03;
            this.sprite.rotation.z = moving ? Math.sin(w) * 0.035 : 0;
            this.billboard();
        }
    }

    // Para el jugador invitado: copia posición y orienta al monstruo hacia donde camina
    follow(x, z, dt) {
        const dx = x - this.mesh.position.x, dz = z - this.mesh.position.z, moved = Math.hypot(dx, dz);
        if (moved > 0.01) { this.yaw = lerpAngle(this.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 8)); this.mesh.rotation.y = this.yaw; }
        this.mesh.position.x = x; this.mesh.position.z = z;
        this.animate(dt, moved > 0.02);
    }

    update(dt, playerPos, playerDir, maze, isPlayerHidden) {
        const dx = playerPos.x - this.mesh.position.x, dz = playerPos.z - this.mesh.position.z;
        const dist = Math.hypot(dx, dz) || 0.001;
        this.isFrozen = STARE_FREEZE.has(this.type) && !isPlayerHidden && this.isBeingStaredAt(playerPos, playerDir, maze, dx, dz, dist);
        this.viewer = playerPos; this.billboard();
        if (this.isFrozen) return;                                    // congelado: ni se mueve ni se anima
        if (isPlayerHidden || dist < 1.2) { this.animate(dt, false); return; }

        this.repath = (this.repath ?? 0) - dt;
        if (this.repath <= 0 || !this.target) { this.target = this.nextStep(maze, playerPos.x, playerPos.z); this.repath = 0.4; }
        if (!this.target) { this.animate(dt, false); return; }
        const tx = this.target.x - this.mesh.position.x, tz = this.target.z - this.mesh.position.z;
        const td = Math.hypot(tx, tz);
        if (td < 0.3) { this.target = null; this.animate(dt, false); return; }
        const step = Math.min(td, this.speed * dt);
        this.mesh.position.x += tx / td * step;
        this.mesh.position.z += tz / td * step;
        // El frente del modelo es -Z, por eso se apunta al lado contrario (antes se veía la espalda)
        this.yaw = lerpAngle(this.yaw, Math.atan2(-tx, -tz), Math.min(1, dt * 10));
        this.mesh.rotation.y = this.yaw;
        this.animate(dt, true);
    }

    setPosition(x, z) { this.mesh.position.set(x, 0, z); }
}
