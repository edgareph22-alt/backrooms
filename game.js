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

function createPlayerMesh(skinType) {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xffccaa, roughness: 0.8 });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 16), skinMat); head.position.y = 1.7; group.add(head);

    let bodyColor = 0x555555, hasBackpack = false, hasBriefcase = false, hasHelmet = false, hasSpikes = false;

    if (skinType === 'explorer') { bodyColor = 0x334433; hasBackpack = true; }
    else if (skinType === 'business') { bodyColor = 0x222233; hasBriefcase = true; }
    else if (skinType === 'tactical') { bodyColor = 0x556644; hasHelmet = true; }
    else if (skinType === 'survivor') { bodyColor = 0x553322; hasSpikes = true; }
    else if (skinType === 'scavenger') { bodyColor = 0x442211; hasSpikes = true; hasBriefcase = true; }
    else if (skinType === 'scientist') { bodyColor = 0xeeeeee; hasBackpack = true; }

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.2, 8), new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.9 })); body.position.y = 0.9; group.add(body);

    const legMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.8, 6), legMat); legL.position.set(-0.15, 0.4, 0); group.add(legL);
    const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.8, 6), legMat); legR.position.set(0.15, 0.4, 0); group.add(legR);

    if (hasBackpack) { const bp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.2), new THREE.MeshStandardMaterial({color: 0x4a3b22})); bp.position.set(0, 1.0, 0.3); group.add(bp); }
    if (hasBriefcase) { const bc = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 0.4), new THREE.MeshStandardMaterial({color: 0x221100})); bc.position.set(-0.4, 0.5, 0); group.add(bc); }
    if (hasHelmet) { const hm = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 16, 0, Math.PI*2, 0, Math.PI/2), new THREE.MeshStandardMaterial({color: 0x333333, metalness: 0.5})); hm.position.y = 1.75; group.add(hm); }
    if (hasSpikes) {
        const spMat = new THREE.MeshStandardMaterial({color: 0x777777, metalness: 0.8});
        const spL = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 4), spMat); spL.position.set(-0.4, 1.4, 0); spL.rotation.z = 0.5; group.add(spL);
        const spR = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 4), spMat); spR.position.set(0.4, 1.4, 0); spR.rotation.z = -0.5; group.add(spR);
    }

    group.traverse(o => { if(o.isMesh) o.castShadow = graphics.shadows; });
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
            const pl = new THREE.PointLight(theme === 2 ? 0xff0000 : 0xfff8d7, 1.5, 12);
            pl.position.set(cx, WALL_HEIGHT - 0.5, cz); levelGroup.add(pl);
            ceilingLights.push({ x: cx, z: cz });
        }
    }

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
    const budgetRatio = Math.sqrt(3000000 / (width * height));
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
