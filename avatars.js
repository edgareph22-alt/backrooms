import * as THREE from 'three';
import { tex, smat, flat, glow, paint, put, faceDecal, blob, grain, scratches, rnd } from './procedural.js';

// Skins de jugador (el frente es -Z). Cada una tiene ropa texturizada, accesorios y cara.
const S = (r, w = 28, h = 20) => new THREE.SphereGeometry(r, w, h);
const C = (rt, rb, h, seg = 12) => new THREE.CylinderGeometry(rt, rb, h, seg);
const B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const ell = (g, x, y, rx, ry, fill) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };

function paintFace(skinTone, opts = {}) {
    return (g, w, h) => {
        g.clearRect(0, 0, w, h);
        for (const sx of [0.32, 0.68]) {
            ell(g, sx * w, h * 0.42, w * 0.07, h * 0.075, '#fbfbf6');
            ell(g, sx * w, h * 0.43, w * 0.035, h * 0.045, opts.eye || '#2a1a10');
            ell(g, sx * w - w * 0.01, h * 0.41, w * 0.01, h * 0.014, '#fff');
            g.strokeStyle = opts.brow || '#2a1a10'; g.lineWidth = w * 0.018; g.lineCap = 'round';
            g.beginPath(); g.moveTo((sx - 0.08) * w, h * 0.3); g.lineTo((sx + 0.08) * w, h * 0.29); g.stroke();
        }
        ell(g, w * 0.5, h * 0.55, w * 0.025, h * 0.04, 'rgba(120,60,40,0.25)');
        g.strokeStyle = '#6b2a24'; g.lineWidth = w * 0.014; g.beginPath(); g.moveTo(w * 0.4, h * 0.7); g.quadraticCurveTo(w * 0.5, h * (opts.smile ?? 0.76), w * 0.6, h * 0.7); g.stroke();
        ell(g, w * 0.22, h * 0.6, w * 0.06, h * 0.04, 'rgba(255,100,100,0.25)'); ell(g, w * 0.78, h * 0.6, w * 0.06, h * 0.04, 'rgba(255,100,100,0.25)');
        if (opts.stubble) { blob(g, w * 0.5, h * 0.82, w * 0.3, '40,28,18', 0.3); for (let i = 0; i < 900; i++) { g.fillStyle = 'rgba(30,20,10,0.35)'; g.fillRect(w * (0.28 + rnd(0.44)), h * (0.7 + rnd(0.22)), Math.max(1, w / 500), Math.max(2, w / 160)); } }
    };
}
const paintSkin = (c) => (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); for (let i = 0; i < 12; i++) blob(g, rnd(w), rnd(h), w * rnd(0.05, 0.15), '120,60,40', rnd(0.05, 0.15)); grain(g, w, h, 8); };
const paintPatches = (g, w, h) => {
    paint.leather({ base: '#5a3a24' })(g, w, h);
    const cols = ['#4a3020', '#6a4a30', '#3a2a1c', '#74553a'];
    for (let i = 0; i < 18; i++) { const x = rnd(w), y = rnd(h), s = w * rnd(0.1, 0.22); g.fillStyle = cols[i % 4]; g.fillRect(x, y, s, s * 0.8);
        g.strokeStyle = '#d8c8a0'; g.setLineDash([w * 0.012, w * 0.012]); g.lineWidth = Math.max(1, w / 300); g.strokeRect(x, y, s, s * 0.8); g.setLineDash([]); }
};
const paintLab = (g, w, h) => {
    g.fillStyle = '#f2f4f6'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 24; i++) blob(g, rnd(w), rnd(h), w * rnd(0.03, 0.12), rnd() > 0.6 ? '60,160,90' : '150,150,160', rnd(0.06, 0.2));
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = Math.max(1, w / 250);
    for (let x = w * 0.1; x < w; x += w * 0.22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + rnd(-3, 3), h); g.stroke(); }
    g.fillStyle = 'rgba(60,100,200,0.85)'; g.fillRect(w * 0.12, h * 0.3, w * 0.2, h * 0.04);       // lapicero en el bolsillo
    g.fillStyle = 'rgba(0,0,0,0.1)'; g.fillRect(w * 0.08, h * 0.35, w * 0.28, h * 0.2);
    grain(g, w, h, 10);
};
const paintRags = (g, w, h) => {
    paint.cloth({ base: '#5a4a38', stain: '30,20,0', tears: true, weave: 50 })(g, w, h);
    for (let i = 0; i < 8; i++) { g.fillStyle = ['#7a3a2a', '#3a4a5a', '#6a6a3a'][i % 3]; g.globalAlpha = 0.7; g.fillRect(rnd(w), rnd(h), w * rnd(0.08, 0.2), h * rnd(0.05, 0.12)); g.globalAlpha = 1; }
};
const paintTrash = (g, w, h) => { g.fillStyle = '#16181a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) blob(g, rnd(w), rnd(h), w * rnd(0.05, 0.2), '255,255,255', rnd(0.04, 0.14)); grain(g, w, h, 8); };
const paintCanvasBag = (g, w, h) => { paint.cloth({ base: '#6a5a2e', weave: 80, stain: '30,20,0' })(g, w, h); g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, h * 0.4, w, h * 0.04); };
const paintTie = (g, w, h) => { g.fillStyle = '#8a1620'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = w * 0.04; for (let i = -h; i < w; i += w * 0.2) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); } };
const paintCase = (g, w, h) => { g.fillStyle = '#3a2412'; g.fillRect(0, 0, w, h); for (let i = 0; i < 20; i++) blob(g, rnd(w), rnd(h), w * rnd(0.05, 0.2), '0,0,0', rnd(0.08, 0.25)); scratches(g, w, h, '200,170,120', 20, 0.3); g.fillStyle = '#c9a43a'; g.fillRect(w * 0.45, h * 0.4, w * 0.1, h * 0.12); grain(g, w, h, 14); };

const SKINS = {
    explorer: { skin: '#e8b890', torso: () => smat('sk.explorer', paint.cloth({ base: '#586238', stain: '30,30,10', weave: 60 }), { roughness: 1 }), pants: '#3a3a2a', pack: 'canvas', hat: 'headlamp', hair: '#5a3a20' },
    business: { skin: '#e0b090', torso: () => smat('sk.business', paint.stripes({ base: '#1a1d2e', line: 'rgba(255,255,255,0.14)', count: 36 }), { roughness: 0.8 }), pants: '#161826', hat: 'none', tie: true, case: true, hair: '#2a1a10', pantsStripe: true },
    tactical: { skin: '#d8a880', torso: () => smat('sk.tactical', paint.camo({ colors: ['#4d5a38', '#2f3a22', '#6a6a48', '#1e2616'] }), { roughness: 0.9 }), pants: '#2f3a22', hat: 'helmet', vest: true },
    survivor: { skin: '#c89a74', torso: () => smat('sk.survivor', paintPatches, { roughness: 0.75, bump: 0.3 }), pants: '#2a2018', hat: 'none', scarf: true, spikes: true, hair: '#1a1008' },
    scavenger: { skin: '#c8a080', torso: () => smat('sk.scavenger', paintRags, { roughness: 1 }), pants: '#3a3020', hat: 'goggles', pack: 'trash', axe: true, hair: '#4a3820' },
    scientist: { skin: '#f0c8a8', torso: () => smat('sk.scientist', paintLab, { roughness: 0.9 }), pants: '#2a2e3a', hat: 'glasses', pack: 'small', gloves: true, hair: '#3a2a1a' },
};

export function createAvatar(skinType, shadows = true) {
    const cfg = SKINS[skinType] || SKINS.explorer;
    const g = new THREE.Group();
    const skin = smat(`sk.skin.${cfg.skin}`, paintSkin(cfg.skin), { roughness: 0.7 });
    const cloth = cfg.torso();
    const pants = smat('sk.pants.' + cfg.pants, paint.cloth({ base: cfg.pants, weave: 70, stain: '0,0,0' }), { roughness: 0.95 });

    // cabeza + cara
    const head = put(g, S(0.3, 48, 32), skin, 0, 1.72, 0); head.scale.set(0.95, 1.08, 1);
    faceDecal(head, 0.3, tex('sk.face.' + skinType, paintFace(cfg.skin, { stubble: skinType === 'survivor' || skinType === 'scavenger' })), { wide: 1.6, tall: 1.3, shift: 0.03 });
    if (cfg.hair) put(g, new THREE.SphereGeometry(0.33, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.43), flat(new THREE.Color(cfg.hair).getHex()), 0, 1.74, 0.02).scale.set(0.97, 1.08, 1.02);
    put(g, C(0.1, 0.12, 0.14, 8), skin, 0, 1.48, 0);

    // torso
    const torso = put(g, new THREE.CapsuleGeometry(0.3, 0.55, 10, 28), cloth, 0, 1.0, 0); torso.scale.set(1, 1, 0.78);
    if (cfg.tie) { put(g, B(0.1, 0.55, 0.02), smat('sk.tie', paintTie, {}, { size: 128 }), 0, 1.15, -0.3); put(g, S(0.06, 8, 6), flat(0x8a1620), 0, 1.43, -0.28); }
    if (cfg.vest) { put(g, B(0.56, 0.5, 0.1), flat(0x252a1c, { roughness: 0.7 }), 0, 1.12, -0.28); for (const x of [-0.15, 0, 0.15]) put(g, B(0.1, 0.16, 0.06), flat(0x3a4028), x, 1.1, -0.35); }
    if (cfg.scarf) { put(g, new THREE.TorusGeometry(0.19, 0.07, 14, 36), flat(0x9a2a20, { roughness: 1 }), 0, 1.46, 0).rotation.x = Math.PI / 2; put(g, B(0.1, 0.4, 0.04), flat(0x9a2a20, { roughness: 1 }), 0.1, 1.28, -0.22); }
    if (cfg.hat === 'helmet') {
        const hm = put(g, new THREE.SphereGeometry(0.35, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.5), smat('sk.helmet', paint.metal({ base: '#454c38', rust: '60,50,20' }), { roughness: 0.5, metalness: 0.5 }), 0, 1.82, 0.02); hm.scale.set(1, 1.0, 1.05);
        put(g, B(0.5, 0.05, 0.1), flat(0x252a1c, { metalness: 0.4 }), 0, 1.9, -0.3);
    }
    if (cfg.hat === 'headlamp') { put(g, new THREE.TorusGeometry(0.3, 0.025, 12, 48), flat(0x222222), 0, 1.82, 0).rotation.x = Math.PI / 2; put(g, C(0.06, 0.06, 0.07, 28), flat(0x333333), 0, 1.84, -0.31).rotation.x = Math.PI / 2; put(g, S(0.045, 16, 12), glow(0xfff2b0), 0, 1.84, -0.35); }
    if (cfg.hat === 'goggles') { put(g, new THREE.TorusGeometry(0.31, 0.03, 12, 48), flat(0x3a2a1a), 0, 1.8, 0).rotation.x = Math.PI / 2; for (const s of [-1, 1]) { put(g, C(0.08, 0.08, 0.06, 28), flat(0x88ccee, { metalness: 0.7, roughness: 0.2 }), s * 0.12, 1.84, -0.3).rotation.x = Math.PI / 2; put(g, new THREE.TorusGeometry(0.08, 0.016, 10, 28), flat(0x6a4a2a, { metalness: 0.6 }), s * 0.12, 1.84, -0.31); } }
    if (cfg.hat === 'glasses') { for (const s of [-1, 1]) put(g, new THREE.TorusGeometry(0.075, 0.012, 10, 32), flat(0x20242a, { metalness: 0.6 }), s * 0.1, 1.74, -0.29); put(g, B(0.08, 0.012, 0.012), flat(0x20242a), 0, 1.74, -0.295); }

    // mochilas
    if (cfg.pack === 'canvas') { put(g, B(0.46, 0.62, 0.24), smat('sk.canvas', paintCanvasBag, { roughness: 1 }), 0, 1.05, 0.32); put(g, C(0.1, 0.1, 0.5, 10), flat(0x3a3a2a), 0, 0.78, 0.36).rotation.z = Math.PI / 2; }
    if (cfg.pack === 'trash') { put(g, S(0.3, 12, 10), smat('sk.trash', paintTrash, { roughness: 0.25, metalness: 0.1 }), 0, 0.95, 0.38).scale.set(1, 1.2, 0.9); put(g, CONE0(), flat(0x16181a), 0, 1.35, 0.38); }
    if (cfg.pack === 'small') { put(g, B(0.36, 0.42, 0.2), flat(0x2a6a5a, { roughness: 0.8 }), 0, 1.05, 0.31); put(g, C(0.03, 0.03, 0.3, 6), flat(0xcccccc, { metalness: 0.8 }), 0.12, 1.4, 0.34); }
    if (cfg.case) { put(g, B(0.1, 0.34, 0.46), smat('sk.case', paintCase, { roughness: 0.6 }), -0.48, 0.45, 0); put(g, new THREE.TorusGeometry(0.07, 0.012, 6, 10, Math.PI), flat(0x222222), -0.48, 0.64, 0); }
    if (cfg.axe) { const ax = new THREE.Group(); ax.position.set(0.5, 0.55, -0.05); ax.rotation.z = 0.15; g.add(ax); put(ax, C(0.025, 0.03, 0.9, 6), flat(0x6a4a2a), 0, 0.15, 0); put(ax, B(0.28, 0.2, 0.04), flat(0x8a8a90, { metalness: 0.8, roughness: 0.4 }), 0.12, 0.52, 0); }

    // brazos (pivote en el hombro)
    const arms = [], legs = [];
    for (const s of [-1, 1]) {
        const a = new THREE.Group(); a.position.set(s * 0.38, 1.35, 0); g.add(a);
        put(a, new THREE.CapsuleGeometry(0.078, 0.46, 8, 16), cloth, 0, -0.31, 0);
        put(a, S(0.08, 20, 14), cfg.gloves ? flat(0x2a6a9a) : skin, 0, -0.66, 0);
        if (cfg.spikes) { put(a, S(0.13, 10, 8), flat(0x4a3a2a, { roughness: 0.8 }), 0, 0.02, 0); for (let i = 0; i < 3; i++) put(a, new THREE.ConeGeometry(0.035, 0.16, 5), flat(0x8a8a8e, { metalness: 0.85, roughness: 0.3 }), 0, 0.13, (i - 1) * 0.07).rotation.x = (i - 1) * 0.4; }
        a.rotation.z = s * 0.06; arms.push({ g: a, s });
        const l = new THREE.Group(); l.position.set(s * 0.15, 0.62, 0); g.add(l);
        put(l, new THREE.CapsuleGeometry(0.105, 0.44, 8, 16), pants, 0, -0.33, 0);
        put(l, B(0.17, 0.1, 0.28), flat(0x14100c, { roughness: 0.7 }), 0, -0.64, -0.05);
        legs.push({ g: l, s });
    }
    if (cfg.pantsStripe) for (const l of legs) put(l.g, B(0.012, 0.6, 0.2), flat(0x6a6a7a), 0, -0.31, 0).position.x += l.s * 0.0;

    g.traverse(o => { if (o.isMesh && o.material && !o.material.transparent) o.castShadow = shadows; });
    // Anima brazos y piernas al caminar (si "moving" es falso, regresa suavemente a la pose quieta)
    g.userData.animate = (t, moving) => {
        const k = moving ? 1 : 0.0, sw = Math.sin(t * 9) * 0.6;
        for (const a of arms) a.g.rotation.x += ((k * sw * -a.s) - a.g.rotation.x) * 0.25;
        for (const l of legs) l.g.rotation.x += ((k * sw * l.s) - l.g.rotation.x) * 0.25;
    };
    return g;
}
function CONE0() { return new THREE.ConeGeometry(0.1, 0.18, 8); }
export const AVATAR_SKINS = Object.keys(SKINS);
