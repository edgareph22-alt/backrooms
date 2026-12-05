import * as THREE from 'three';

export class Monster {
    constructor(scene, type = 'smiler', isForest = false) {
        this.mesh = new THREE.Group();
        this.speed = 5.0;
        this.isFrozen = false;
        this.type = type;
        this.legs = [];
        
        this.buildMonster(type);
        scene.add(this.mesh);
    }

    // Todos los modelos miran hacia +Z (la dirección en la que avanza el monstruo).
    buildMonster(type) {
        const M = this.mesh, add = (geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
            const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); M.add(o); return o;
        };
        const S = (r, w = 24, h = 16) => new THREE.SphereGeometry(r, w, h);
        const C = (rt, rb, h, s = 12) => new THREE.CylinderGeometry(rt, rb, h, s);
        const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
        const glow = (c) => new THREE.MeshBasicMaterial({ color: c });
        const mat = (map, o = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.8, ...o });
        const tex = (key, w, h, draw) => monsterTex(key, w, h, draw);
        const eyes = (y, z, gap, r, c) => { add(S(r, 12, 8), glow(c), -gap, y, z); add(S(r, 12, 8), glow(c), gap, y, z); };

        if (type === 'balloon') {
            const face = tex('balloon', 512, 512, (g, w, h) => {
                const gr = g.createRadialGradient(w * .35, h * .3, 10, w / 2, h / 2, w * .6);
                gr.addColorStop(0, '#fff7a8'); gr.addColorStop(.4, '#ffd21a'); gr.addColorStop(1, '#b07800');
                g.fillStyle = gr; g.fillRect(0, 0, w, h);
                // la cara ocupa el centro del mapa UV (frente = +Z)
                g.fillStyle = '#111'; g.beginPath(); g.ellipse(w * .44, h * .4, 14, 22, 0, 0, 7); g.ellipse(w * .56, h * .4, 14, 22, 0, 0, 7); g.fill();
                g.strokeStyle = '#111'; g.lineWidth = 10; g.beginPath(); g.arc(w * .5, h * .45, 60, .25, Math.PI - .25); g.stroke();
            });
            add(S(1.4, 40, 30), mat(face, { roughness: .15, metalness: .05 }), 0, 3.4, 0, 1, 1.2, 1).rotation.y = -Math.PI / 2;
            add(new THREE.ConeGeometry(.2, .3, 12), mat(null, { color: 0xc89000 }), 0, 1.75, 0).rotation.x = Math.PI;
            add(C(.012, .012, 1.7, 4), glow(0xffffff), 0, .85, 0);
            add(B(.25, .15, .02), mat(null, { color: 0xf5f0e0 }), .05, .1, 0);
        }
        else if (type === 'cat') {
            const card = tex('cardboard', 256, 256, (g, w, h) => {
                g.fillStyle = '#a87a45'; g.fillRect(0, 0, w, h);
                for (let i = 0; i < w; i += 6) { g.fillStyle = i % 12 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.05)'; g.fillRect(i, 0, 3, h); }
                g.fillStyle = 'rgba(210,190,140,.85)'; g.fillRect(0, h * .45, w, 26);
                g.fillStyle = '#5a3b1a'; g.font = 'bold 28px sans-serif'; g.fillText('FRÁGIL', 60, 60);
                noise(g, w, h, 30);
            });
            const fur = tex('catfur', 128, 128, (g, w, h) => { g.fillStyle = '#2a2a2e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.strokeStyle = `rgba(${80 + Math.random() * 60|0},${80 + Math.random() * 60|0},90,.35)`; const x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 1, y + 5); g.stroke(); } });
            const cm = mat(card), fm = mat(fur, { roughness: 1 });
            add(B(2, 1.6, 2), cm, 0, .8, 0);
            const flap = add(B(2, .04, .9), cm, 0, 1.75, 1.3); flap.rotation.x = .6;
            add(S(.75), fm, 0, 1.9, 0, 1, .9, 1);
            add(S(.55), fm, 0, 2.7, .25);
            add(new THREE.ConeGeometry(.18, .4, 4), fm, -.3, 3.15, .2); add(new THREE.ConeGeometry(.18, .4, 4), fm, .3, 3.15, .2);
            eyes(2.78, .72, .2, .1, 0xc8ff00);
            add(S(.04, 8, 6), glow(0x000000), -.2, 2.78, .8, .4, 1.6, 1); add(S(.04, 8, 6), glow(0x000000), .2, 2.78, .8, .4, 1.6, 1);
            const tail = add(C(.06, .1, 1.4, 8), fm, .7, 2.0, -.6); tail.rotation.z = -.6;
        }
        else if (type === 'berserker') {
            const flesh = tex('flesh', 256, 256, (g, w, h) => {
                g.fillStyle = '#5e2620'; g.fillRect(0, 0, w, h); noise(g, w, h, 60);
                g.strokeStyle = 'rgba(30,0,0,.6)'; g.lineWidth = 2;
                for (let i = 0; i < 40; i++) { g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += Math.random() * 30 - 15; y += Math.random() * 30 - 15; g.lineTo(x, y); } g.stroke(); }
                for (let i = 0; i < 25; i++) { g.fillStyle = 'rgba(20,10,5,.5)'; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * 10, 0, 7); g.fill(); }
            });
            const fm = mat(flesh, { roughness: .7 }), metal = mat(null, { color: 0x555555, metalness: .9, roughness: .35 });
            add(C(.9, .7, 2.2, 14), fm, 0, 2.6, 0);
            add(S(.95), fm, -1, 3.5, 0, 1, .7, 1); add(S(.95), fm, 1, 3.5, 0, 1, .7, 1);
            add(S(.6), fm, 0, 4.1, .1);
            add(B(.8, .5, .2), metal, 0, 4.05, .65);
            for (let i = -3; i <= 3; i++) add(B(.04, .5, .05), mat(null, { color: 0x111111 }), i * .1, 4.05, .76);
            add(S(.13, 12, 8), glow(0xff1a00), .22, 4.3, .65);
            const pl = new THREE.PointLight(0xff2200, 1.5, 6); pl.position.set(.22, 4.3, 1); M.add(pl);
            const armL = add(C(.3, .22, 2, 10), fm, -1.3, 2.4, 0); armL.rotation.z = .25;
            const bat = new THREE.Group(); bat.position.set(1.4, 2.0, .4); bat.rotation.x = -.8; M.add(bat);
            const wood = new THREE.Mesh(C(.08, .2, 2.6, 10), mat(null, { color: 0x6b4a2b })); bat.add(wood);
            for (let i = 0; i < 10; i++) { const n = new THREE.Mesh(C(.015, .015, .4, 4), metal); n.position.set(0, .4 + Math.random() * .8, 0); n.rotation.set(Math.random() * 3, 0, Math.random() * 3); bat.add(n); }
            this.addLegs(fm, 1.5);
        }
        else if (type === 'skinny') {
            const skin = tex('pale', 256, 256, (g, w, h) => {
                g.fillStyle = '#d9d0c0'; g.fillRect(0, 0, w, h); noise(g, w, h, 25);
                g.strokeStyle = 'rgba(80,60,110,.35)'; g.lineWidth = 1.5;
                for (let i = 0; i < 30; i++) { g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += Math.random() * 16 - 8; y += 10; g.lineTo(x, y); } g.stroke(); }
                g.strokeStyle = 'rgba(90,70,60,.45)'; g.lineWidth = 4; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(w / 2, h * .2 + i * 18, 60, .3, Math.PI - .3); g.stroke(); }
            });
            const sm = mat(skin, { roughness: .6 });
            add(C(.32, .22, 2.2, 10), sm, 0, 3.0, 0);
            add(S(.42), sm, 0, 4.6, .05, .8, 1.35, .85);
            add(S(.1, 10, 8), glow(0x000000), -.14, 4.75, .36); add(S(.1, 10, 8), glow(0x000000), .14, 4.75, .36);
            add(S(.18, 12, 8), glow(0x050000), 0, 4.25, .3, 1, 1.8, .6);
            for (const s of [-1, 1]) {
                const a = add(C(.06, .05, 3.2, 6), sm, s * .45, 2.6, .2); a.rotation.z = s * .12;
                for (let f = 0; f < 3; f++) { const c = add(new THREE.ConeGeometry(.025, .3, 4), mat(null, { color: 0x2a2018 }), s * .62 + (f - 1) * .05, .9, .25); c.rotation.x = Math.PI; }
            }
            this.addLegs(sm, 1.9);
        }
        else if (type === 'dj') {
            const suit = tex('alien', 256, 256, (g, w, h) => {
                g.fillStyle = '#0b8fd6'; g.fillRect(0, 0, w, h);
                g.strokeStyle = 'rgba(120,255,255,.6)'; g.lineWidth = 2;
                for (let i = 0; i < 20; i++) { g.beginPath(); g.moveTo(0, i * 13); g.lineTo(w, i * 13 + 20); g.stroke(); }
                noise(g, w, h, 20);
            });
            const am = mat(suit, { roughness: .35, metalness: .3, emissive: 0x003355, emissiveIntensity: .4 });
            add(S(.8), am, 0, 2.3, 0, 1, 1.25, .9);
            add(S(.75), am, 0, 3.7, 0, 1, 1.2, 1);
            add(S(.22, 16, 10), glow(0x000000), -.28, 3.8, .62, 1, .7, .4); add(S(.22, 16, 10), glow(0x000000), .28, 3.8, .62, 1, .7, .4);
            const neon = new THREE.MeshStandardMaterial({ color: 0xff00cc, emissive: 0xff00cc, emissiveIntensity: 2 });
            const band = add(new THREE.TorusGeometry(.8, .06, 8, 24, Math.PI), mat(null, { color: 0x111111 }), 0, 3.9, 0); band.rotation.y = Math.PI / 2;
            add(C(.25, .25, .2, 16), neon, -.8, 3.7, 0).rotation.z = Math.PI / 2; add(C(.25, .25, .2, 16), neon, .8, 3.7, 0).rotation.z = Math.PI / 2;
            add(B(2, .9, .9), mat(null, { color: 0x1a1a1a, metalness: .5 }), 0, 1.0, 1.1);
            const vinyl = tex('vinyl', 128, 128, (g, w, h) => { g.fillStyle = '#080808'; g.fillRect(0, 0, w, h); g.strokeStyle = '#222'; for (let r = 10; r < 64; r += 3) { g.beginPath(); g.arc(64, 64, r, 0, 7); g.stroke(); } g.fillStyle = '#ff3366'; g.beginPath(); g.arc(64, 64, 14, 0, 7); g.fill(); });
            this.spin = [add(C(.38, .38, .04, 24), mat(vinyl, { roughness: .2 }), -.5, 1.48, 1.1), add(C(.38, .38, .04, 24), mat(vinyl, { roughness: .2 }), .5, 1.48, 1.1)];
            add(B(1.9, .05, .05), neon, 0, 1.1, 1.56);
            this.addLegs(am, 1.4);
        }
        else if (type === 'barista') {
            const apron = tex('apron', 256, 256, (g, w, h) => {
                g.fillStyle = '#2d5a3a'; g.fillRect(0, 0, w, h); noise(g, w, h, 20);
                for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(70,40,15,${.3 + Math.random() * .4})`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 6 + Math.random() * 18, 4 + Math.random() * 12, Math.random() * 3, 0, 7); g.fill(); }
            });
            const steel = tex('steel', 256, 64, (g, w, h) => { g.fillStyle = '#9aa0a6'; g.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * .15})`; g.fillRect(0, Math.random() * h, w, 1); } });
            const skin = mat(null, { color: 0xd4a27a, roughness: .7 });
            add(C(.6, .7, 1.8, 14), mat(null, { color: 0xeeeeee }), 0, 2.4, 0);
            add(C(.62, .72, 1.5, 14, 1), mat(apron), 0, 2.2, .02, 1, 1, 1);
            add(S(.55), skin, 0, 3.75, 0);
            add(S(.12, 10, 8), glow(0x000000), -.2, 3.85, .5); add(S(.12, 10, 8), glow(0x000000), .2, 3.85, .5);
            const smile = add(new THREE.TorusGeometry(.22, .04, 6, 16, Math.PI), glow(0x220000), 0, 3.6, .5); smile.rotation.z = Math.PI;
            add(C(.5, .55, .5, 16), mat(null, { color: 0xffffff }), 0, 4.35, 0);
            add(S(.6, 16, 10), mat(null, { color: 0xffffff }), 0, 4.65, 0, 1, .6, 1);
            add(B(2, 1.4, 1.2), mat(steel, { metalness: .85, roughness: .3 }), 0, .9, 1.2);
            add(B(.7, .8, .5), mat(null, { color: 0x222222, metalness: .6 }), .4, 2.0, 1.2);
            add(C(.12, .1, .2, 12), mat(null, { color: 0xffffff }), -.4, 1.7, 1.2);
            for (const x of [-.8, .8]) for (const z of [.7, 1.7]) add(C(.1, .1, .1, 12), mat(null, { color: 0x111111 }), x, .1, z).rotation.z = Math.PI / 2;
        }
        else if (type === 'cloak') {
            const cloth = tex('cloth', 256, 256, (g, w, h) => {
                g.fillStyle = '#16141a'; g.fillRect(0, 0, w, h);
                for (let i = 0; i < w; i += 4) { g.fillStyle = `rgba(255,255,255,${Math.random() * .04})`; g.fillRect(i, 0, 2, h); }
                for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(Math.random() * w, h - 30 - Math.random() * 40, 4 + Math.random() * 8, 70); }
                noise(g, w, h, 18);
            });
            const cm = mat(cloth, { roughness: 1, side: THREE.DoubleSide });
            add(new THREE.ConeGeometry(1.3, 4.2, 18, 1, true), cm, 0, 2.1, 0);
            add(S(.6, 18, 12, ), cm, 0, 4.25, 0, 1, 1.15, 1);
            add(S(.5, 16, 10), glow(0x000000), 0, 4.15, .2, 1, 1.1, .9);
            eyes(4.2, .62, .15, .06, 0xffcc66);
            const lantern = new THREE.Group(); lantern.position.set(.9, 2.3, .6); M.add(lantern);
            lantern.add(new THREE.Mesh(B(.3, .4, .3), new THREE.MeshStandardMaterial({ color: 0xffaa33, emissive: 0xff8800, emissiveIntensity: 2, transparent: true, opacity: .85 })));
            const top = new THREE.Mesh(new THREE.ConeGeometry(.22, .2, 4), mat(null, { color: 0x222222, metalness: .8 })); top.position.y = .3; lantern.add(top);
            this.lamp = new THREE.PointLight(0xffaa33, 3, 9); lantern.add(this.lamp);
        }
        else if (type === 'shadow') {
            const smoke = tex('smoke', 256, 256, (g, w, h) => {
                g.clearRect(0, 0, w, h);
                for (let i = 0; i < 60; i++) { const x = w / 2 + (Math.random() - .5) * w * .6, y = Math.random() * h, r = 20 + Math.random() * 50; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
            });
            const sm = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .92 });
            add(C(.35, .9, 3.4, 14), sm, 0, 2.2, 0); add(S(.55), sm, 0, 4.2, 0, 1, 1.2, 1);
            this.wisps = [];
            for (let i = 0; i < 6; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smoke, transparent: true, depthWrite: false })); sp.scale.set(3, 3, 1); sp.position.set((Math.random() - .5), 1.5 + i * .6, (Math.random() - .5)); M.add(sp); this.wisps.push(sp); }
            eyes(4.25, .5, .18, .07, 0xffffff);
        }
        else if (type === 'slender') {
            const suit = mat(tex('suit', 128, 256, (g, w, h) => { g.fillStyle = '#0c0c10'; g.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 8) { g.fillStyle = 'rgba(255,255,255,.025)'; g.fillRect(i, 0, 1, h); } noise(g, w, h, 10); }), { roughness: .7 });
            add(C(.45, .35, 2.4, 14), suit, 0, 4.0, 0);
            add(B(.3, 1.2, .05), glow(0xf2f2f2), 0, 4.5, .4);
            add(B(.1, .9, .06), glow(0x6a0000), 0, 4.4, .43);
            add(C(.1, .12, .4, 10), mat(null, { color: 0xf0f0f0 }), 0, 5.35, 0);
            add(S(.42), mat(null, { color: 0xf4f4f4, roughness: .4 }), 0, 5.8, 0, .85, 1.2, .9);
            for (const s of [-1, 1]) { const a = add(C(.09, .07, 3.6, 8), suit, s * .55, 3.5, 0); a.rotation.z = s * .1; add(S(.08, 8, 6), mat(null, { color: 0xf0f0f0 }), s * .73, 1.65, 0, 1, 2.5, 1); }
            this.tentacles = [];
            for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(C(.02, .07, 3.5, 6), suit); const piv = new THREE.Group(); piv.position.set(0, 4.6, -.3); t.position.y = 1.75; piv.add(t); piv.rotation.set(-.6 - Math.random() * .6, 0, (i - 2.5) * .45); M.add(piv); this.tentacles.push(piv); }
            this.addLegs(suit, 2.8, true);
        }
        else {
            // Sonriente: sombra con sonrisa y ojos brillantes
            const grin = tex('grin', 512, 256, (g, w, h) => {
                g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
                const cx = w / 2;
                g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 20;
                g.beginPath(); g.ellipse(cx - 90, 70, 42, 26, -.15, 0, 7); g.ellipse(cx + 90, 70, 42, 26, .15, 0, 7); g.fill();
                g.beginPath(); g.moveTo(cx - 190, 140); g.quadraticCurveTo(cx, 280, cx + 190, 140); g.quadraticCurveTo(cx, 200, cx - 190, 140); g.fill();
                g.shadowBlur = 0; g.strokeStyle = '#000'; g.lineWidth = 4;
                for (let x = cx - 175; x <= cx + 175; x += 22) { g.beginPath(); g.moveTo(x, 130); g.lineTo(x + 11, 230); g.stroke(); }
            });
            const black = new THREE.MeshBasicMaterial({ color: 0x000000 });
            add(S(1.2, 24, 16), black, 0, 3.2, 0, 1.1, 1, .9);
            const face = add(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshBasicMaterial({ map: grin, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 3.2, 1.1);
            face.renderOrder = 2;
            const smoke = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .6 });
            add(new THREE.ConeGeometry(1, 2.4, 12, 1, true), smoke, 0, 1.4, 0).rotation.x = Math.PI;
            const pl = new THREE.PointLight(0xffffff, .8, 4); pl.position.set(0, 3.2, 1.6); M.add(pl);
        }
    }

    addLegs(mat, height, two = false) {
        const legPositions = two ? [{ x: -.2, z: 0 }, { x: .2, z: 0 }] : [{ x: -.35, z: 0 }, { x: .35, z: 0 }];
        legPositions.forEach(pos => {
            const leg = new THREE.Group(); leg.position.set(pos.x, height, pos.z);
            const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, height, 8), mat);
            lower.position.y = -height / 2; leg.add(lower);
            this.mesh.add(leg); this.legs.push({ group: leg, lower: lower });
        });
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

    update(dt, playerPos, playerDir, maze, isPlayerHidden) {
        const dx = playerPos.x - this.mesh.position.x, dz = playerPos.z - this.mesh.position.z;
        const dist = Math.hypot(dx, dz) || 0.001;
        // Cualquier monstruo se congela mientras el jugador lo mira de frente.
        this.isFrozen = isLookedAt(playerDir, dx, dz, dist) && !isPlayerHidden;
        this.animate(dt);
        if (this.isFrozen) { this.mesh.rotation.y = Math.atan2(dx, dz); return; }
        if (isPlayerHidden || dist < 1.2) return;

        this.repath = (this.repath ?? 0) - dt;
        if (this.repath <= 0 || !this.target) { this.target = this.nextStep(maze, playerPos.x, playerPos.z); this.repath = 0.4; }
        if (!this.target) return;
        const tx = this.target.x - this.mesh.position.x, tz = this.target.z - this.mesh.position.z;
        const td = Math.hypot(tx, tz);
        if (td < 0.3) { this.target = null; return; }
        const step = Math.min(td, this.speed * dt);
        this.mesh.position.x += tx / td * step;
        this.mesh.position.z += tz / td * step;
        this.mesh.rotation.y = Math.atan2(tx, tz);
        if (this.legs.length > 0) {
            const time = performance.now() * 0.01;
            this.legs.forEach((leg, i) => { leg.lower.rotation.x = Math.sin(time + (i % 2 ? Math.PI : 0)) * 0.5; });
        }
    }

    animate(dt) {
        const t = performance.now() * 0.001;
        if (this.spin && !this.isFrozen) this.spin.forEach(v => v.rotation.y += dt * 6);
        if (this.lamp) this.lamp.intensity = 2.5 + Math.sin(t * 13) * .4 + Math.random() * .4;
        if (this.wisps) this.wisps.forEach((w, i) => { w.position.y = 1.5 + ((t * .4 + i * .6) % 3.6); w.material.rotation = t * .3 + i; });
        if (this.tentacles && !this.isFrozen) this.tentacles.forEach((p, i) => { p.rotation.x = -.9 + Math.sin(t * 2 + i) * .25; });
    }

    setPosition(x, z) { this.mesh.position.set(x, 0, z); }
}

// Mirar fijamente: el monstruo está cerca y dentro de un cono frente a la cámara.
export function isLookedAt(playerDir, dx, dz, dist, maxDist = 40, minDot = 0.65) {
    if (dist >= maxDist) return false;
    const len = Math.hypot(playerDir.x, playerDir.z) || 1;
    // dx,dz va del monstruo al jugador; el jugador lo mira cuando su vista apunta en sentido contrario.
    return -(playerDir.x * dx + playerDir.z * dz) / (len * dist) > minDot;
}

const texCache = new Map();
function monsterTex(key, w, h, draw) {
    if (texCache.has(key)) return texCache.get(key);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    texCache.set(key, t); return t;
}
export function noise(g, w, h, amt) {
    const d = g.getImageData(0, 0, w, h);
    for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - .5) * amt; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
    g.putImageData(d, 0, 0);
}
