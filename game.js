import * as THREE from 'three';
import { MazeGenerator } from './maze.js';
import { Monster } from './entity.js';
import { getActiveSkin, getActiveMonster, addPoints } from './auth.js';

import { qualityProfile, adaptResolution, configureFirstPersonAvatar } from './graphics.js';

let QUALITY = localStorage.getItem('br_quality') || 'AUTO';
const device = { touch: matchMedia('(pointer: coarse)').matches, cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory };
let graphics = qualityProfile(QUALITY, device);
let renderScale = 1, frameSamples = [], sampleTime = 0, controlsReady = false, loopStarted = false;
const textureCache = new Map();
const viewportReset = new Event('game-viewport-reset');

const CELL_SIZE = 10;
const WALL_HEIGHT = 5;
const WALK_SPEED = 4.2;
const SPRINT_SPEED = 7.8;
const PLAYER_RADIUS = 0.7;

let currentLevel = 1;
let maze, monster, scene, camera, renderer, levelGroup, flashlight;
let player = { x: 0, z: 0, isHidden: false, joyX: 0, joyY: 0, lastX: 0, lastZ: 0, stamina: 100, exhausted: false };
let keys = { w: false, a: false, s: false, d: false, shift: false };
let tapes = [], hideSpots = [], ceilingLights = [];
const LIGHT_POOL_SIZE = 6; let lightPool = [], lightPoolTimer = 0;
function updateLightPool(px, pz) {
    const near = ceilingLights.map(l => [l, (l.x - px) ** 2 + (l.z - pz) ** 2]).sort((a, b) => a[1] - b[1]);
    lightPool.forEach((pl, i) => { const l = near[i]?.[0]; if (l) pl.position.set(l.x, WALL_HEIGHT - 0.5, l.z); else pl.position.y = -50; });
}
let exitPos = new THREE.Vector3();
let isRunning = false;
let isPaused = false;
let playerMesh = null;

let peer = null, conn = null, isHost = false, remotePlayerMesh = null;
let remoteData = { x: 0, z: 0, rot: 0, isHidden: false };

// --- AUDIO ---
const AudioContext = window.AudioContext || window.webkitAudioContext;
let audioCtx = null, bgMusicOsc = null, buzzOsc = null, buzzGain = null, heartbeatOsc = null, stepTimer = 0;

function initAudio() {
    try {
        if (!audioCtx) audioCtx = new AudioContext();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        if (!bgMusicOsc) {
            bgMusicOsc = audioCtx.createOscillator(); const g = audioCtx.createGain();
            bgMusicOsc.type = 'sine'; bgMusicOsc.frequency.value = 40; g.gain.value = 0.1;
            bgMusicOsc.connect(g); g.connect(audioCtx.destination); bgMusicOsc.start();
        }
        if (!buzzOsc) {
            buzzOsc = audioCtx.createOscillator(); buzzGain = audioCtx.createGain();
            buzzOsc.type = 'sawtooth'; buzzOsc.frequency.value = 120; buzzGain.gain.value = 0;
            buzzOsc.connect(buzzGain); buzzGain.connect(audioCtx.destination); buzzOsc.start();
        }
    } catch(e) { console.log(e); }
}

function playStep(isRunning) {
    if (!audioCtx) return;
    const t = audioCtx.currentTime; const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(isRunning ? 90 : 60, t);
    o.frequency.exponentialRampToValueAtTime(20, t + 0.15);
    g.gain.setValueAtTime(isRunning ? 0.4 : 0.15, t); g.gain.exponentialRampToValueAtTime(0.01, t + 0.15);
    o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + 0.15);
}

function updateHeartbeat(isNear) {
    if (!audioCtx) return;
    if (isNear && !heartbeatOsc) {
        heartbeatOsc = audioCtx.createOscillator(); const g = audioCtx.createGain();
        heartbeatOsc.type = 'sine'; heartbeatOsc.frequency.setValueAtTime(50, audioCtx.currentTime);
        g.gain.setValueAtTime(0.5, audioCtx.currentTime);
        heartbeatOsc.connect(g); g.connect(audioCtx.destination); heartbeatOsc.start();
    } else if (!isNear && heartbeatOsc) { heartbeatOsc.stop(); heartbeatOsc = null; }
}

// --- MENÚS Y PAUSA ---
window.showScreen = function(id) {
    document.querySelectorAll('.screen').forEach(s => s.style.display = 'none');
    document.getElementById(id).style.display = 'flex';
};
window.startSinglePlayer = function() { initAudio(); isHost = true; startGame(); };

window.togglePause = function() {
    if (!isRunning) return;
    isPaused = !isPaused;
    
    if (isPaused) {
        document.getElementById('pauseMenu').style.display = 'flex';
        document.getElementById('ui').style.display = 'none';
        document.exitPointerLock();
    } else {
        document.getElementById('pauseMenu').style.display = 'none';
        document.getElementById('ui').style.display = 'block';
    }
};

window.exitToMenu = function() {
    isRunning = false;
    isPaused = false;
    document.getElementById('pauseMenu').style.display = 'none';
    document.getElementById('ui').style.display = 'none';
    document.getElementById('controls').style.display = 'none';
    showScreen('mainMenu');
    if (scene) {
        while (scene.children.length > 0) scene.remove(scene.children[0]);
    }
};

window.closeSettings = function() {
    if (isRunning) {
        showScreen('pauseMenu');
    } else {
        showScreen('mainMenu');
    }
};

window.hostGame = function() {
    initAudio(); const status = document.getElementById('hostStatus'); const createBtn = document.getElementById('createRoomBtn');
    if(status) { status.style.display = 'block'; status.innerText = 'Conectando...'; status.style.color = '#ffd23f'; createBtn.disabled = true; }
    if (typeof Peer === 'undefined') { if(status) { status.innerText = 'Error: Sin internet.'; status.style.color = 'red'; createBtn.disabled = false; } return; }
    
    const code = Math.random().toString(36).substring(2, 6).toUpperCase();
    peer = new Peer('BR-' + code);
    peer.on('open', () => {
        isHost = true; if(status) { status.innerText = '¡Sala creada! Esperando...'; }
        document.getElementById('hostCodeContainer').style.display = 'block';
        document.getElementById('hostCodeDisplay').innerText = code;
    });
    peer.on('connection', (connection) => { conn = connection; setupConnection(); if(status) status.innerText = '¡Jugador conectado!'; });
};

window.startHostGame = function() { initAudio(); startGame(); if(conn && conn.open) conn.send({ type: 'syncLevel', level: currentLevel, grid: maze.grid, monster: getActiveMonster() }); };

window.joinGame = function() {
    initAudio(); const code = document.getElementById('joinCodeInput').value.toUpperCase();
    if(code.length < 4) return alert("Código inválido.");
    
    peer = new Peer();
    peer.on('open', () => {
        conn = peer.connect('BR-' + code); setupConnection();
        document.querySelectorAll('.screen').forEach(s => s.style.display = 'none');
        document.getElementById('ui').style.display = 'block'; document.getElementById('controls').style.display = 'block';
        setTimeout(() => { init(true); }, 500); 
    });
    peer.on('error', (err) => { alert("No se pudo conectar a la sala."); });
};

function startGame() {
    document.querySelectorAll('.screen').forEach(s => s.style.display = 'none');
    document.getElementById('ui').style.display = 'block'; document.getElementById('controls').style.display = 'block';
    isPaused = false;
    init(false);
}

// --- TEXTURAS ---
function makeTex(kind) {
    const cacheKey = `${graphics.textureSize}:${kind}`;
    if (textureCache.has(cacheKey)) return textureCache.get(cacheKey);
    const size = graphics.textureSize;
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d');
    if (!g) throw new Error('No se pudieron crear las texturas');
    g.scale(size / 512, size / 512);
    const scale = 1, extent = 512;

    if (kind === 'wall1') {
        g.fillStyle = '#b89e34'; g.fillRect(0, 0, extent, extent);
        g.fillStyle = 'rgba(40,30,10,0.2)'; 
        for (let i = 0; i < 40 * scale; i++) { g.beginPath(); g.arc(Math.random()*extent, Math.random()*extent, Math.random()*20*scale+5, 0, 7); g.fill(); }
        g.strokeStyle = 'rgba(99,80,30,0.24)'; g.lineWidth = 1;
        for (let x = 0; x < extent; x += 32) {
            g.beginPath(); g.moveTo(x, 0); g.lineTo(x, extent); g.stroke();
            for (let y = 16; y < extent - 18; y += 40) {
                g.beginPath(); g.ellipse(x + 16, y, 5, 10, 0, 0, Math.PI * 2); g.stroke();
            }
        }
        g.fillStyle = '#4a3b22'; g.fillRect(0, extent-(16*scale), extent, 16*scale);
    } 
    else if (kind === 'floor1') {
        g.fillStyle = '#6b5a2e'; g.fillRect(0, 0, extent, extent);
        for (let i = 0; i < 18000 * scale; i++) { g.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.05)'; g.fillRect(Math.random()*extent, Math.random()*extent, 0.7*scale, 1.5*scale); }
    }
    else if (kind === 'ceiling') {
        g.fillStyle = '#ded8bc'; g.fillRect(0, 0, extent, extent);
        g.strokeStyle = '#8f8875'; g.lineWidth = 3;
        for (let i = 0; i <= extent; i += 128) {
            g.beginPath(); g.moveTo(i, 0); g.lineTo(i, extent); g.moveTo(0, i); g.lineTo(extent, i); g.stroke();
        }
        for (let i = 0; i < 5000; i++) {
            g.fillStyle = 'rgba(90,80,60,0.16)'; g.fillRect(Math.random()*extent, Math.random()*extent, 1, 1);
        }
    }
    else if (kind === 'forest') {
        g.fillStyle = '#0a1a0a'; g.fillRect(0, 0, extent, extent);
        for (let i = 0; i < 200 * scale; i++) {
            g.fillStyle = Math.random() > 0.5 ? '#153015' : '#0d200d';
            g.beginPath(); g.arc(Math.random()*extent, Math.random()*extent, Math.random()*10*scale+2, 0, 7); g.fill();
        }
    }
    else if (kind === 'industrial') {
        g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, extent, extent);
        g.strokeStyle = '#333'; g.lineWidth = 4*scale;
        for(let i=0; i<extent; i+=32*scale) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, extent); g.stroke(); }
        for(let i=0; i<extent; i+=32*scale) { g.beginPath(); g.moveTo(0, i); g.lineTo(extent, i); g.stroke(); }
    }
    else if (kind === 'sewer') {
        g.fillStyle = '#111'; g.fillRect(0, 0, extent, extent);
        for (let i = 0; i < 100 * scale; i++) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.arc(Math.random()*extent, Math.random()*extent, Math.random()*20*scale, 0, 7); g.fill(); }
        g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 2*scale;
        for(let i=0; i<5; i++) {
            g.beginPath(); g.moveTo(Math.random()*extent, 0); 
            g.lineTo(Math.random()*extent, extent/2); g.lineTo(Math.random()*extent, extent); g.stroke();
        }
    }
    else {
        g.fillStyle = '#111'; g.fillRect(0, 0, extent, extent);
    }
    // Native-resolution grain avoids merely enlarging a blurry 512px canvas.
    const pixels = g.getImageData(0, 0, size, size);
    const grain = kind === 'floor1' ? 22 : kind === 'forest' ? 16 : 8;
    for (let i = 0; i < pixels.data.length; i += 4) {
        const variation = (Math.random() - 0.5) * grain;
        pixels.data[i] += variation;
        pixels.data[i + 1] += variation;
        pixels.data[i + 2] += variation;
    }
    g.putImageData(pixels, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = Math.min(graphics.anisotropy, renderer?.capabilities.getMaxAnisotropy() ?? 4);
    t.userData.kind = kind;
    textureCache.set(cacheKey, t);
    return t;
}

function collides(x, z, radius = PLAYER_RADIUS) {
    const checks = [[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius],[radius*0.7,radius*0.7],[radius*0.7,-radius*0.7],[-radius*0.7,radius*0.7],[-radius*0.7,-radius*0.7]];
    for (const [ox, oz] of checks) if (maze.isWall(x + ox, z + oz)) return true;
    return false;
}

// Skins de jugador con detalles por personaje. El frente del modelo es -Z (igual que la cámara).
function skinTex(key, draw) {
    skinTex.cache = skinTex.cache || new Map();
    if (skinTex.cache.has(key)) return skinTex.cache.get(key);
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    draw(g, 128, 128);
    const d = g.getImageData(0, 0, 128, 128); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - .5) * 18; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } g.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; skinTex.cache.set(key, t); return t;
}
function createPlayerMesh(skinType) {
    const group = new THREE.Group();
    const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
    const T = (map, o = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.9, ...o });
    const add = (geo, mat, x, y, z, parent = group) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
    const fabric = (base, line) => (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); g.strokeStyle = line; for (let i = 0; i < w; i += 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); } };
    const P = {
        explorer:  { top: fabric('#8a7a52', 'rgba(0,0,0,.08)'), pants: '#5b5236', boots: 0x3b2a18, skin: 0xe0b48c },
        business:  { top: fabric('#20222c', 'rgba(255,255,255,.04)'), pants: '#1b1c24', boots: 0x0a0a0a, skin: 0xd9a77f },
        tactical:  { top: (g, w, h) => { g.fillStyle = '#4d5638'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.fillStyle = ['#3a3f2a', '#6b6a4a', '#2b2e20'][i % 3]; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 10, 6, Math.random() * 3, 0, 7); g.fill(); } }, pants: '#3e4430', boots: 0x1a1a1a, skin: 0xc49070 },
        survivor:  { top: (g, w, h) => { fabric('#6b4a32', 'rgba(0,0,0,.1)')(g, w, h); g.fillStyle = 'rgba(60,10,5,.6)'; for (let i = 0; i < 8; i++) g.fillRect(Math.random() * w, Math.random() * h, 8, 14); g.fillStyle = '#111'; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(Math.random() * w, Math.random() * h); g.lineTo(Math.random() * w, Math.random() * h); g.lineWidth = 3; g.stroke(); } }, pants: '#3d3328', boots: 0x2a1d12, skin: 0xd8a888 },
        scavenger: { top: fabric('#4b3a26', 'rgba(0,0,0,.12)'), pants: '#2f2a22', boots: 0x1d150c, skin: 0xb88a66 },
        scientist: { top: fabric('#f2f2ee', 'rgba(0,0,0,.05)'), pants: '#2c3a5a', boots: 0x222222, skin: 0xf0c8a4 },
    };
    const p = P[skinType] || P.explorer;
    const skinM = M(p.skin, { roughness: .7 });
    const topM = T(skinTex('top-' + skinType, p.top));
    const pantsM = T(skinTex('pants-' + skinType, fabric(p.pants, 'rgba(0,0,0,.1)')));
    const bootM = M(p.boots, { roughness: .6 });

    // Cuerpo base
    add(new THREE.CylinderGeometry(0.28, 0.24, 0.75, 12), topM, 0, 1.18, 0).scale.set(1, 1, .7);
    add(new THREE.SphereGeometry(0.29, 12, 8), topM, 0, 1.52, 0).scale.set(1.15, .45, .8);
    add(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 8), skinM, 0, 1.62, 0);
    const head = add(new THREE.SphereGeometry(0.2, 20, 16), skinM, 0, 1.8, 0); head.scale.set(.9, 1.08, .95);
    add(new THREE.SphereGeometry(0.03, 8, 6), M(0x111111), -.07, 1.83, -.18); add(new THREE.SphereGeometry(0.03, 8, 6), M(0x111111), .07, 1.83, -.18);
    add(new THREE.SphereGeometry(0.205, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.3), M(0x2a1b10, { roughness: 1 }), 0, 1.83, .01);
    for (const sx of [-1, 1]) {
        const arm = add(new THREE.CylinderGeometry(0.075, 0.065, 0.62, 8), topM, sx * .34, 1.22, 0); arm.rotation.z = sx * .08;
        add(new THREE.SphereGeometry(0.065, 8, 6), skinType === 'scientist' ? M(0x7fc8ff, { roughness: .4 }) : skinM, sx * .36, .88, 0);
        add(new THREE.CylinderGeometry(0.1, 0.085, 0.8, 8), pantsM, sx * .12, .42, 0);
        add(new THREE.BoxGeometry(0.16, 0.1, 0.26), bootM, sx * .12, .05, -.04);
    }

    // Accesorios por personaje
    if (skinType === 'explorer') {
        add(new THREE.BoxGeometry(0.38, 0.48, 0.2), T(skinTex('canvas', fabric('#5e4b2a', 'rgba(0,0,0,.15)'))), 0, 1.2, .26);
        add(new THREE.CylinderGeometry(0.1, 0.1, 0.44, 12), M(0x2e5a3a), 0, 1.5, .28).rotation.z = Math.PI / 2;
        add(new THREE.CylinderGeometry(0.04, 0.05, 0.1, 10), M(0x222222, { metalness: .7 }), -.12, 1.4, -.2).rotation.x = Math.PI / 2;
        add(new THREE.CircleGeometry(0.035, 10), new THREE.MeshBasicMaterial({ color: 0xfff2c0 }), -.12, 1.4, -.255).rotation.y = Math.PI;
        for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.1, 0.1, 0.06), T(skinTex('canvas', fabric('#5e4b2a', 'rgba(0,0,0,.15)'))), sx * .15, .55, -.1);
    } else if (skinType === 'business') {
        add(new THREE.BoxGeometry(0.16, 0.36, 0.02), M(0xffffff), 0, 1.35, -.2);
        add(new THREE.BoxGeometry(0.05, 0.3, 0.02), M(0xaa1010, { roughness: .4 }), 0, 1.33, -.215);
        const bc = add(new THREE.BoxGeometry(0.34, 0.25, 0.08), M(0x3a2010, { roughness: .45 }), -.42, .72, 0);
        add(new THREE.TorusGeometry(0.05, 0.012, 6, 12, Math.PI), M(0xaaaaaa, { metalness: .9 }), -.42, .85, 0);
        add(new THREE.BoxGeometry(0.36, 0.02, 0.09), M(0xc0c0c0, { metalness: .9, roughness: .3 }), 0, -.12, 0, bc);
    } else if (skinType === 'tactical') {
        add(new THREE.BoxGeometry(0.52, 0.5, 0.42), M(0x2b2f22, { roughness: .7 }), 0, 1.22, 0);
        for (const sx of [-.13, 0, .13]) add(new THREE.BoxGeometry(0.1, 0.13, 0.06), M(0x3a3f2a), sx, 1.1, -.23);
        add(new THREE.SphereGeometry(0.23, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M(0x3a3f2a, { roughness: .6 }), 0, 1.84, 0);
        add(new THREE.BoxGeometry(0.3, 0.07, 0.04), M(0x111111, { metalness: .4, roughness: .15 }), 0, 1.84, -.2);
        for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.14, 0.12, 0.1), M(0x1a1a1a), sx * .12, .42, -.08);
    } else if (skinType === 'survivor') {
        for (const sx of [-1, 1]) {
            for (let k = 0; k < 3; k++) add(new THREE.TorusGeometry(0.07, 0.015, 6, 12), M(0xe6dcc0), sx * .36, 1.0 + k * .06, 0).rotation.x = Math.PI / 2;
            add(new THREE.SphereGeometry(0.13, 10, 8), M(0x4a4a4a, { metalness: .6 }), sx * .33, 1.5, 0);
            for (let k = 0; k < 3; k++) { const sp = add(new THREE.ConeGeometry(0.03, 0.18, 5), M(0x999999, { metalness: .9, roughness: .3 }), sx * (.33 + k * .03), 1.6, (k - 1) * .06); sp.rotation.z = -sx * .5; }
        }
    } else if (skinType === 'scavenger') {
        add(new THREE.CylinderGeometry(0.13, 0.15, 0.16, 12), M(0x222222, { roughness: .5 }), 0, 1.77, -.12).rotation.x = Math.PI / 2;
        for (const sx of [-1, 1]) add(new THREE.CircleGeometry(0.05, 12), M(0x335544, { metalness: .5, roughness: .1 }), sx * .08, 1.85, -.17).rotation.y = Math.PI;
        add(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 10), M(0x556655), 0, 1.7, -.3).rotation.x = Math.PI / 2;
        const strap = add(new THREE.BoxGeometry(0.06, 0.8, 0.5), M(0x1a120a), 0, 1.22, 0); strap.rotation.z = .6;
        add(new THREE.BoxGeometry(0.3, 0.26, 0.14), M(0x4a3a22), .32, .82, .1);
    } else if (skinType === 'scientist') {
        const coat = add(new THREE.CylinderGeometry(0.31, 0.36, 0.95, 14, 1, true), T(skinTex('top-scientist', P.scientist.top), { side: THREE.DoubleSide }), 0, 1.0, 0); coat.scale.z = .75;
        add(new THREE.BoxGeometry(0.08, 0.1, 0.01), M(0x2266cc), .12, 1.32, -.22);
        for (const c of [0xff2222, 0x2222ff]) add(new THREE.CylinderGeometry(0.01, 0.01, 0.1, 6), M(c), -.1 + (c & 0xff ? .02 : 0), 1.38, -.215);
        add(new THREE.TorusGeometry(0.05, 0.008, 6, 12), M(0x111111, { metalness: .8 }), -.07, 1.83, -.19); add(new THREE.TorusGeometry(0.05, 0.008, 6, 12), M(0x111111, { metalness: .8 }), .07, 1.83, -.19);
    }

    group.traverse(o => { if (o.isMesh) o.castShadow = graphics.shadows; });
    return group;
}

function loadLevel(level, customGrid = null, forcedMonster = null) {
    if (levelGroup) scene.remove(levelGroup);
    levelGroup = new THREE.Group(); scene.add(levelGroup);
    
    hideSpots = []; tapes = []; ceilingLights = [];
    let theme = (level - 1) % 4; 

    let bgColor = theme === 0 ? 0x110d05 : theme === 1 ? 0x050806 : theme === 2 ? 0x111111 : 0x050000;
    scene.background = new THREE.Color(bgColor); 
    scene.fog = new THREE.FogExp2(bgColor, theme === 0 ? 0.018 : 0.035); 
    
    let mazeSize;
    if (customGrid) { mazeSize = customGrid.length; maze = new MazeGenerator(mazeSize, customGrid); }
    else { mazeSize = 15 + Math.min(level * 2, 10); maze = new MazeGenerator(mazeSize); }

    const tubeMat = new THREE.MeshBasicMaterial({ color: theme === 2 ? 0xff0000 : 0xffffff });
    for (let y = 1; y < mazeSize; y += 3) {
        for (let x = 1; x < mazeSize; x += 3) {
            if (maze.grid[y][x] === 1) continue;
            const cx = x * CELL_SIZE + CELL_SIZE / 2;
            const cz = y * CELL_SIZE + CELL_SIZE / 2;
            const tube = new THREE.Mesh(new THREE.BoxGeometry(2, 0.1, 0.5), tubeMat);
            tube.position.set(cx, WALL_HEIGHT - 0.05, cz); levelGroup.add(tube);
            ceilingLights.push({ x: cx, z: cz });
        }
    }
    // Pool fijo de luces que sigue al jugador: decenas de PointLight hacían el juego muy lento.
    lightPool = [];
    for (let i = 0; i < LIGHT_POOL_SIZE; i++) {
        const pl = new THREE.PointLight(theme === 2 ? 0xff0000 : 0xfff8d7, 1.5, 12);
        pl.position.set(0, -50, 0); levelGroup.add(pl); lightPool.push(pl);
    }
    lightPoolTimer = 0;

    let wallTex = makeTex(theme === 1 ? 'forest' : theme === 2 ? 'industrial' : theme === 3 ? 'sewer' : 'wall1');
    let floorTex = makeTex(theme === 1 ? 'forest' : theme === 2 ? 'industrial' : theme === 3 ? 'sewer' : 'floor1');
    wallTex.repeat.set(1, 1); floorTex.repeat.set(mazeSize, mazeSize);
    
    let wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });
    let floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 1 });

    const floorGeo = new THREE.PlaneGeometry(mazeSize * CELL_SIZE, mazeSize * CELL_SIZE);
    const floor = new THREE.Mesh(floorGeo, floorMat); 
    floor.rotation.x = -Math.PI / 2; floor.position.set((mazeSize * CELL_SIZE) / 2, 0, (mazeSize * CELL_SIZE) / 2); 
    floor.receiveShadow = graphics.shadows; levelGroup.add(floor);
    
    const ceilingTex = makeTex(theme === 0 ? 'ceiling' : theme === 1 ? 'forest' : 'industrial');
    ceilingTex.repeat.set(mazeSize * 2, mazeSize * 2);
    const ceil = new THREE.Mesh(floorGeo, new THREE.MeshStandardMaterial({ map: ceilingTex, roughness: 1 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.set((mazeSize * CELL_SIZE) / 2, WALL_HEIGHT, (mazeSize * CELL_SIZE) / 2); 
    ceil.receiveShadow = graphics.shadows; levelGroup.add(ceil);

    const wallCells = [];
    for (let y = 0; y < mazeSize; y++) for (let x = 0; x < mazeSize; x++) {
        if (maze.grid[y][x] === 1) wallCells.push([x, y]);
    }
    const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE), wallMat, wallCells.length);
    const matrix = new THREE.Matrix4();
    wallCells.forEach(([x, y], i) => { matrix.makeTranslation(x * CELL_SIZE + CELL_SIZE / 2, WALL_HEIGHT / 2, y * CELL_SIZE + CELL_SIZE / 2); walls.setMatrixAt(i, matrix); });
    walls.castShadow = walls.receiveShadow = graphics.shadows;
    levelGroup.add(walls);

    player.x = CELL_SIZE * 1.5; player.z = CELL_SIZE * 1.5; player.isHidden = false;
    player.stamina = 100; player.exhausted = false;
    
    if(playerMesh) scene.remove(playerMesh);
    playerMesh = createPlayerMesh(getActiveSkin());
    configureFirstPersonAvatar(playerMesh);
    scene.add(playerMesh);

    if(isHost) {
        const monType = forcedMonster || getActiveMonster();
        monster = new Monster(scene, monType);
        monster.speed = 4.5 + level * 0.3;
        monster.setPosition((mazeSize - 4) * CELL_SIZE, (mazeSize - 4) * CELL_SIZE);
        monster.mesh.traverse(o => { if(o.isMesh && graphics.shadows) o.castShadow = true; });
    }

    const tapeMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3, metalness: 0.8 });
    for (let i = 0; i < 3; i++) {
        let tx, ty;
        do { tx = 1 + Math.floor(Math.random() * (mazeSize - 2)); ty = 1 + Math.floor(Math.random() * (mazeSize - 2)); } while (maze.grid[ty][tx] === 1 || (Math.hypot(tx, ty) < 6));
        const tapeGroup = new THREE.Group();
        const tapeBox = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.2, 1.8), tapeMat);
        tapeBox.castShadow = graphics.shadows;
        tapeGroup.add(tapeBox);
        tapeGroup.position.set(tx * CELL_SIZE + CELL_SIZE / 2, 0.5, ty * CELL_SIZE + CELL_SIZE / 2); 
        levelGroup.add(tapeGroup);
        tapes.push({ mesh: tapeGroup, taken: false });
    }

    exitPos.set((mazeSize - 2) * CELL_SIZE, 2, (mazeSize - 2) * CELL_SIZE);
    const doorGroup = new THREE.Group(); doorGroup.position.copy(exitPos);
    const doorBase = new THREE.Mesh(new THREE.BoxGeometry(2.5, 4.5, 0.3), new THREE.MeshStandardMaterial({color: 0x3a2e1a}));
    doorBase.position.y = -0.5; doorBase.rotation.y = Math.PI/2; doorBase.castShadow = graphics.shadows; doorGroup.add(doorBase);
    const spot1 = new THREE.SpotLight(0xffffff, 10, 10, Math.PI/4, 0.5, 1); spot1.position.set(0, 3, 2); spot1.target = doorBase;
    const spot2 = new THREE.SpotLight(0xffffff, 10, 10, Math.PI/4, 0.5, 1); spot2.position.set(0, 3, -2); spot2.target = doorBase;
    doorGroup.add(spot1); doorGroup.add(spot2); levelGroup.add(doorGroup);

    document.getElementById('level-ui').innerText = `NIVEL ${level}`;
    showMsg("Encuentra 3 cintas VHS");
}

function init(isClient) {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.rotation.order = 'YXZ';
    
    if (!renderer) renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('game-canvas'), antialias: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.shadowMap.enabled = graphics.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    flashlight = new THREE.SpotLight(0xfff4d8, 100, 60, Math.PI / 4, 0.65, 1.5);
    flashlight.castShadow = graphics.shadows;
    flashlight.shadow.mapSize.set(graphics.shadowSize, graphics.shadowSize);
    flashlight.shadow.bias = -0.0001;
    flashlight.shadow.normalBias = 0.08;
    flashlight.shadow.camera.near = 0.15;
    flashlight.shadow.camera.far = 60;
    flashlight.position.set(0, -0.08, -0.4);
    flashlight.target.position.set(0, -0.08, -10);
    camera.add(flashlight); camera.add(flashlight.target);
    scene.add(camera);
    scene.add(new THREE.HemisphereLight(0xfff4dd, 0x514830, 0.65));
    scene.add(new THREE.AmbientLight(0xffffff, 0.35));

    if(isClient) {
        maze = new MazeGenerator(15);
        scene.background = new THREE.Color(0x000000);
    } else {
        loadLevel(currentLevel); 
    }
    
    if (!controlsReady) {
        setupControls(); controlsReady = true;
        new ResizeObserver(onWindowResize).observe(renderer.domElement);
        window.addEventListener('resize', onWindowResize);
        window.visualViewport?.addEventListener('resize', onWindowResize);
        window.addEventListener('orientationchange', () => { resetInputs(); requestAnimationFrame(onWindowResize); setTimeout(onWindowResize, 300); });
        document.addEventListener('fullscreenchange', onWindowResize);
    }
    onWindowResize();
    isRunning = true;
    if (!loopStarted) { loopStarted = true; animate(performance.now()); }

}

function setupConnection() {
    conn.on('open', () => { conn.send({ type: 'init', skin: getActiveSkin() }); });
    conn.on('data', (data) => {
        if(data.type === 'move') {
            remoteData.x = data.x; remoteData.z = data.z; remoteData.rot = data.rot; remoteData.isHidden = data.isHidden;
            if(!remotePlayerMesh) {
                remotePlayerMesh = createPlayerMesh(data.skin);
                scene.add(remotePlayerMesh);
            }
        } else if (data.type === 'init') {
            if (remotePlayerMesh) scene.remove(remotePlayerMesh);
            remotePlayerMesh = createPlayerMesh(data.skin);
            scene.add(remotePlayerMesh);
        } else if (data.type === 'monsterSync' && !isHost) {
            if(!monster) monster = new Monster(scene, data.monster || getActiveMonster());
            monster.mesh.position.x = data.x; monster.mesh.position.z = data.z;
        } else if (data.type === 'tapeTaken') {
            const t = tapes[data.index]; 
            if(t && !t.taken) { t.taken = true; t.mesh.visible = false; }
        } else if (data.type === 'syncLevel' && !isHost) {
            currentLevel = data.level; loadLevel(currentLevel, data.grid, data.monster);
        }
    });
}

function resetInputs() {
    player.joyX = player.joyY = 0;
    Object.keys(keys).forEach(key => keys[key] = false);
    const knob = document.getElementById('joyKnob');
    if (knob) knob.style.transform = 'translate(-50%, -50%)';
    document.getElementById('sprintBtn')?.classList.remove('active');
    window.dispatchEvent(viewportReset);
}

function setupControls() {
    window.addEventListener('keydown', e => {
        if (e.key === 'Escape') togglePause();
        if (isPaused) return;

        if (e.key.toLowerCase() === 'w') keys.w = true; if (e.key.toLowerCase() === 's') keys.s = true;
        if (e.key.toLowerCase() === 'a') keys.a = true; if (e.key.toLowerCase() === 'd') keys.d = true;
        if (e.key === 'Shift') keys.shift = true; if (e.key.toLowerCase() === 'e' || e.key === ' ') tryHide();
    });
    window.addEventListener('keyup', e => {
        if (e.key.toLowerCase() === 'w') keys.w = false; if (e.key.toLowerCase() === 's') keys.s = false;
        if (e.key.toLowerCase() === 'a') keys.a = false; if (e.key.toLowerCase() === 'd') keys.d = false;
        if (e.key === 'Shift') keys.shift = false;
    });

    let locked = false;
    document.getElementById('game-canvas').addEventListener('click', () => { if (!locked && isRunning && !isPaused) renderer.domElement.requestPointerLock(); });
    document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === renderer.domElement; });
    document.addEventListener('mousemove', e => {
        if (!locked || !isRunning || isPaused) return;
        camera.rotation.y -= e.movementX * 0.0021; camera.rotation.x -= e.movementY * 0.0019;
        camera.rotation.x = Math.max(-1.2, Math.min(1.2, camera.rotation.x));
    });

    const joy = document.getElementById('joy'); const joyKnob = document.getElementById('joyKnob');
    let joyId = null, center = {x:0,y:0};
    joy.addEventListener('touchstart', e => {
        e.preventDefault(); if(isPaused) return; const t = e.changedTouches[0]; if (joyId !== null) return;
        joyId = t.identifier; const r = joy.getBoundingClientRect(); center = { x: r.left + r.width/2, y: r.top + r.height/2 };
    }, {passive:false});
    joy.addEventListener('touchmove', e => {
        e.preventDefault(); if(isPaused) return;
        for (const t of e.changedTouches) {
            if (t.identifier !== joyId) continue;
            let dx = t.clientX - center.x, dy = t.clientY - center.y;
            const max = 42, mag = Math.hypot(dx, dy);
            if (mag > max) { dx = dx/mag*max; dy = dy/mag*max; }
            joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
            player.joyX = dx / max; player.joyY = dy / max;
        }
    }, {passive:false});
    joy.addEventListener('touchend', e => {
        for (const t of e.changedTouches) if (t.identifier === joyId) { joyId = null; player.joyX = 0; player.joyY = 0; joyKnob.style.transform = 'translate(-50%, -50%)'; }
    });

    let lookId = null, lastX = 0, lastY = 0;
    window.addEventListener('game-viewport-reset', () => { joyId = null; lookId = null; });
    window.addEventListener('blur', resetInputs);
    joy.addEventListener('touchcancel', resetInputs);
    renderer.domElement.addEventListener('touchcancel', resetInputs);
    document.getElementById('sprintBtn').addEventListener('touchcancel', resetInputs);
    renderer.domElement.addEventListener('touchstart', e => {
        if (e.target.closest('#joy') || e.target.closest('#sprintBtn') || e.target.closest('#hideBtn') || e.target.closest('#pauseBtn')) return;
        e.preventDefault(); if(isPaused) return; const t = e.changedTouches[0];
        if (lookId === null) { lookId = t.identifier; lastX = t.clientX; lastY = t.clientY; }
    }, {passive:false});
    renderer.domElement.addEventListener('touchmove', e => {
        e.preventDefault(); if(isPaused) return;
        for (const t of e.changedTouches) {
            if (t.identifier === lookId) {
                camera.rotation.y -= (t.clientX - lastX) * 0.005; camera.rotation.x -= (t.clientY - lastY) * 0.004;
                camera.rotation.x = Math.max(-1.15, Math.min(1.15, camera.rotation.x));
                lastX = t.clientX; lastY = t.clientY;
            }
        }
    }, {passive:false});
    renderer.domElement.addEventListener('touchend', e => { for (const t of e.changedTouches) if (t.identifier === lookId) lookId = null; });

    document.getElementById('sprintBtn').addEventListener('touchstart', e => { e.preventDefault(); if(!isPaused) keys.shift = true; document.getElementById('sprintBtn').classList.add('active'); }, {passive:false});
    document.getElementById('sprintBtn').addEventListener('touchend', e => { e.preventDefault(); keys.shift = false; document.getElementById('sprintBtn').classList.remove('active'); });
    document.getElementById('hideBtn').addEventListener('touchstart', e => { e.preventDefault(); if(!isPaused) tryHide(); }, {passive:false});
}

function tryHide() {
    if (!player.isHidden) {
        for (const h of hideSpots) {
            if (Math.hypot(player.x - h.x, player.z - h.z) < h.radius) {
                player.lastX = player.x; player.lastZ = player.z; player.x = h.x; player.z = h.z; player.isHidden = true;
                document.getElementById('locker-overlay').style.display = 'block'; return;
            }
        }
    } else {
        player.x = player.lastX; player.z = player.lastZ; player.isHidden = false;
        document.getElementById('locker-overlay').style.display = 'none';
    }
}

let lastTime = 0;
function animate(time) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (time - lastTime) / 1000); lastTime = time;
    if (isRunning && !isPaused) {
        update(dt);
        lightPoolTimer -= dt;
        if (lightPoolTimer <= 0 && camera && lightPool.length) { lightPoolTimer = 0.25; updateLightPool(camera.position.x, camera.position.z); }
    }
    if(renderer && scene && camera) {
        renderer.render(scene, camera);
        renderer.domElement.dataset.sceneReady = 'true';
        if (isRunning && !isPaused && !document.hidden && QUALITY === 'AUTO') {
            const elapsed = time - sampleTime; sampleTime = time;
            if (elapsed > 0 && elapsed < 500) frameSamples.push(elapsed);
            if (frameSamples.length >= 180) {
                const average = frameSamples.reduce((a, b) => a + b, 0) / frameSamples.length;
                const next = adaptResolution(renderScale, average);
                frameSamples = [];
                if (next !== renderScale) { renderScale = next; onWindowResize(); }
            }
        } else { sampleTime = time; frameSamples = []; }
    }
}

function update(dt) {
    let moveX = player.joyX; let moveZ = player.joyY;
    if (keys.w) moveZ -= 1; if (keys.s) moveZ += 1; if (keys.a) moveX -= 1; if (keys.d) moveX += 1;
    const len = Math.hypot(moveX, moveZ); if (len > 1) { moveX /= len; moveZ /= len; }

    const isMoving = !player.isHidden && (moveX !== 0 || moveZ !== 0);
    let currentSpeed = WALK_SPEED;
    let isRunningNow = false;
    
    if (keys.shift && isMoving && !player.exhausted && player.stamina > 0) {
        currentSpeed = SPRINT_SPEED;
        player.stamina = Math.max(0, player.stamina - 25 * dt);
        if (player.stamina <= 0) player.exhausted = true;
        isRunningNow = true;
    } else {
        player.stamina = Math.min(100, player.stamina + 15 * dt);
        if (player.stamina > 30) player.exhausted = false;
    }
    
    const bat = document.getElementById('battery-fill');
    if (bat) {
        bat.style.width = player.stamina + '%';
        bat.style.background = player.exhausted ? '#ff2222' : (player.isHidden ? '#44aaff' : '#fff');
    }

    if (isMoving) {
        const forward = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(0, camera.rotation.y, 0));
        const right = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(0, camera.rotation.y, 0));
        const moveDir = forward.multiplyScalar(-moveZ).add(right.multiplyScalar(moveX));
        
        const vx = moveDir.x * currentSpeed * dt; const vz = moveDir.z * currentSpeed * dt;
        if (!collides(player.x + vx, player.z)) player.x += vx;
        if (!collides(player.x, player.z + vz)) player.z += vz;

        stepTimer += dt;
        const stepInterval = isRunningNow ? 0.28 : 0.45;
        if (stepTimer > stepInterval) { stepTimer = 0; playStep(isRunningNow); }
    }

    camera.position.set(player.x, 1.7, player.z);
    if(playerMesh) { playerMesh.position.set(player.x, 0, player.z); playerMesh.rotation.y = camera.rotation.y; }

    if (audioCtx && buzzGain && ceilingLights.length > 0) {
        let minDist = Infinity;
        for (let l of ceilingLights) {
            const d = Math.hypot(player.x - l.x, player.z - l.z);
            if (d < minDist) minDist = d;
        }
        if (minDist < 15) {
            const vol = Math.max(0, 1 - (minDist / 15)) * 0.4; 
            buzzGain.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.1);
        } else {
            buzzGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.1);
        }
    }

    if(conn && conn.open) conn.send({ type: 'move', x: player.x, z: player.z, rot: camera.rotation.y, isHidden: player.isHidden });

    if(remotePlayerMesh) {
        remotePlayerMesh.position.lerp(new THREE.Vector3(remoteData.x, 0, remoteData.z), 0.2);
        remotePlayerMesh.rotation.y = remoteData.rot; remotePlayerMesh.visible = !remoteData.isHidden;
    }

    tapes.forEach((t, i) => {
        if (!t.taken) {
            t.mesh.rotation.y += dt * 2; 
            if (Math.hypot(player.x - t.mesh.position.x, player.z - t.mesh.position.z) < 2) {
                t.taken = true; t.mesh.visible = false; 
                if(conn && conn.open) conn.send({ type: 'tapeTaken', index: i });
                showMsg("Cinta Recuperada"); 
            }
        }
    });

    if (isHost && tapes.every(t => t.taken) && Math.hypot(player.x - exitPos.x, player.z - exitPos.z) < 3) {
        currentLevel++;
        addPoints(50); 
        loadLevel(currentLevel);
        if(conn && conn.open) conn.send({ type: 'syncLevel', level: currentLevel, grid: maze.grid, monster: getActiveMonster() });
    }

    if(isHost && monster) {
        monster.update(dt, camera.position, new THREE.Vector3(0,0,-1).applyEuler(new THREE.Euler(0, camera.rotation.y, 0)), maze, player.isHidden);
        if(conn && conn.open) conn.send({ type: 'monsterSync', x: monster.mesh.position.x, z: monster.mesh.position.z, monster: monster.type });
        
        if (Math.hypot(player.x - monster.mesh.position.x, player.z - monster.mesh.position.z) < 1.8 && !player.isHidden) {
            player.x = CELL_SIZE * 1.5; player.z = CELL_SIZE * 1.5; player.isHidden = false;
            document.getElementById('locker-overlay').style.display = 'none';
        }
    } else if (!isHost && monster) {
        if (Math.hypot(player.x - monster.mesh.position.x, player.z - monster.mesh.position.z) < 1.8 && !player.isHidden) {
            player.x = CELL_SIZE * 1.5; player.z = CELL_SIZE * 1.5; player.isHidden = false;
            document.getElementById('locker-overlay').style.display = 'none';
        }
    }

    if(monster) {
        const distM = Math.hypot(player.x - monster.mesh.position.x, player.z - monster.mesh.position.z);
        updateHeartbeat(distM < 12 && !player.isHidden); 
    }
}

function showMsg(txt) {
    const m = document.getElementById('msg'); 
    if(m) { m.textContent = txt; m.classList.add('show'); setTimeout(() => m.classList.remove('show'), 2000); }
}

function onWindowResize() {
    if (!camera || !renderer) return;
    const bounds = renderer.domElement.getBoundingClientRect();
    const width = Math.max(1, Math.round(bounds.width));
    const height = Math.max(1, Math.round(bounds.height));
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const budgetRatio = Math.sqrt(2000000 / (width * height));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, graphics.pixelRatio, budgetRatio) * renderScale);
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);
}

window.addEventListener('game-quality-change', e => {
    QUALITY = e.detail; graphics = qualityProfile(QUALITY, device); renderScale = 1; frameSamples = [];
    if (!renderer || !scene) return;
    renderer.shadowMap.enabled = graphics.shadows;
    if (flashlight) {
        flashlight.castShadow = graphics.shadows;
        flashlight.shadow.mapSize.set(graphics.shadowSize, graphics.shadowSize);
        flashlight.shadow.map?.dispose(); flashlight.shadow.map = null;
    }
    scene.traverse(object => {
        if (!object.isMesh) return;
        object.castShadow = object !== playerMesh && graphics.shadows;
        object.receiveShadow = graphics.shadows;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
            const old = material.map;
            if (!old?.userData.kind) continue;
            const map = makeTex(old.userData.kind); map.repeat.copy(old.repeat);
            material.map = map; material.needsUpdate = true;
        }
    });
    if (playerMesh) configureFirstPersonAvatar(playerMesh);
    const retained = new Set();
    scene.traverse(object => {
        if (!object.isMesh) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => { if (material.map) retained.add(material.map); });
    });
    for (const [key, texture] of textureCache) {
        if (!retained.has(texture)) { texture.dispose(); textureCache.delete(key); }
    }
    onWindowResize();
});

// Local inspection hook: no account data or network actions.
if (location.hostname === 'localhost') window.__game = {
    get state() { return { player: { x: player.x, z: player.z }, cameraAspect: camera?.aspect, quality: QUALITY, textureSize: graphics.textureSize, renderScale, localAvatarVisible: playerMesh?.visible, localAvatarCastsShadow: playerMesh?.children.some(o => o.castShadow) }; },
    turn(yaw, pitch = 0) { if (camera) { camera.rotation.y = yaw; camera.rotation.x = pitch; } },
    pause() { isPaused = true; },
};
