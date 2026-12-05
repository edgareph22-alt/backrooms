import { cloudEnabled, cloudSignUp, cloudSignIn, cloudSignOut, cloudRestoreSession, cloudSave } from './cloud.js';
import { PAYMENT_LINKS } from './config.js';

export let currentUser = null;
// Graphics can be chosen on every device; AUTO adapts without locking textures.
export let deviceQualityLock = 'AUTO';

// ===================== CUENTAS =====================
// Con config.js lleno, la cuenta vive en la nube (Supabase) y funciona en cualquier equipo.
// Sin configurar, queda en este navegador; para pasarla a otro equipo usa RESPALDAR / IMPORTAR CUENTA.
let cloudMode = false;
let cloudData = null;
const DEFAULT_DATA = () => ({ points: 0, skins: ["explorer"], activeSkin: "explorer", monsters: ["balloon", "cat"], activeMonster: "balloon" });
const readUsers = () => JSON.parse(localStorage.getItem('br_users') || '{}');
const normalize = (d) => ({ ...DEFAULT_DATA(), ...(d || {}) });
function getData() { return cloudMode ? cloudData : readUsers()[currentUser]; }
function setData(d) {
    if (cloudMode) { cloudData = d; cloudSave(d); return; }
    const users = readUsers(); users[currentUser] = d; localStorage.setItem('br_users', JSON.stringify(users));
}
function mergePurchases(data, purchases) {                       // compras con dinero real confirmadas en el servidor
    for (const item of purchases || []) if (SKINS[item] && !data.skins.includes(item)) data.skins.push(item);
    return data;
}

window.loginUser = async function() {
    const user = document.getElementById('username').value.trim();
    const pass = document.getElementById('password').value;
    if (!user || !pass) return alert("Llena todos los campos");

    if (cloudEnabled) {
        try {
            const res = await cloudSignIn(user, pass);
            let data = res.data;
            if (!data) {                                          // primera vez en la nube: si había cuenta local igual, se sube su progreso
                const local = readUsers()[user];
                data = normalize(local && local.password === pass ? local : null);
                delete data.password;
                cloudSave(data);
            }
            cloudMode = true; currentUser = user; cloudData = mergePurchases(normalize(data), res.purchases);
            localStorage.setItem('br_session', user);
            loadUserData();
        } catch (e) { alert(e.message); }
        return;
    }
    const users = readUsers();
    if (users[user] && users[user].password === pass) {
        cloudMode = false; currentUser = user;
        localStorage.setItem('br_session', user);
        loadUserData();
    } else {
        alert("Usuario o contraseña incorrectos.");
    }
};

window.registerUser = async function() {
    const user = document.getElementById('username').value.trim();
    const pass = document.getElementById('password').value;
    if (!user || !pass) return alert("Llena todos los campos");

    if (cloudEnabled) {
        if (pass.length < 6) return alert("La contraseña debe tener al menos 6 caracteres.");
        try { await cloudSignUp(user, pass); alert("Registrado con éxito. Iniciando sesión..."); await window.loginUser(); }
        catch (e) { alert(e.message); }
        return;
    }
    const users = readUsers();
    if (users[user]) return alert("El usuario ya existe.");
    users[user] = { password: pass, ...DEFAULT_DATA() };
    localStorage.setItem('br_users', JSON.stringify(users));
    alert("Registrado con éxito. Iniciando sesión...");
    window.loginUser();
};

window.logoutUser = async function() {
    if (cloudMode) await cloudSignOut();
    currentUser = null; cloudMode = false; cloudData = null;
    localStorage.removeItem('br_session');
    document.getElementById('mainMenu').style.display = 'none';
    document.getElementById('loginScreen').style.display = 'flex';
};

// --- Respaldo manual (para cuentas locales): se copia un código y se pega en el otro equipo ---
const encode = (obj) => btoa(unescape(encodeURIComponent(JSON.stringify(obj))));
const decode = (code) => JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
window.exportAccount = async function() {
    if (!currentUser) return;
    if (cloudMode) return alert("Tu cuenta ya está guardada en la nube: solo inicia sesión en el otro equipo.");
    const code = encode({ v: 1, user: currentUser, account: readUsers()[currentUser] });
    try { await navigator.clipboard.writeText(code); alert("Código copiado. Pégalo en el otro equipo con IMPORTAR CUENTA.\n\nGuárdalo en privado: incluye tu contraseña."); }
    catch (e) { prompt("Copia este código y pégalo en el otro equipo (IMPORTAR CUENTA):", code); }
};
window.importAccount = function() {
    const code = prompt("Pega aquí el código de tu cuenta (del botón RESPALDAR CUENTA):");
    if (!code) return;
    try {
        const o = decode(code);
        if (!o || !o.user || !o.account || !o.account.password) throw new Error('formato');
        const users = readUsers();
        if (users[o.user] && !confirm(`Ya existe "${o.user}" en este equipo. ¿Reemplazarlo con la cuenta importada?`)) return;
        users[o.user] = { ...DEFAULT_DATA(), ...o.account };
        localStorage.setItem('br_users', JSON.stringify(users));
        document.getElementById('username').value = o.user;
        alert(`Cuenta "${o.user}" importada. Ya puedes iniciar sesión.`);
    } catch (e) { alert("El código no es válido."); }
};

function loadUserData() {
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('mainMenu').style.display = 'flex';
    const data = getData();
    document.getElementById('pointsVal').innerText = data.points;
    document.getElementById('user-display').innerText = "User: " + currentUser + (cloudMode ? " ☁" : "");
    const backup = document.getElementById('backupBtn'); if (backup) backup.style.display = cloudMode ? 'none' : '';
    renderMonsterShop(data);
    renderSkinShop(data);
    setupQualityMenu();
}

window.addEventListener('load', async () => {
    const importBtn = document.getElementById('importBtn'); if (importBtn) importBtn.style.display = cloudEnabled ? 'none' : '';
    if (cloudEnabled) {
        try {
            const r = await cloudRestoreSession();
            if (r) { cloudMode = true; currentUser = r.user; cloudData = mergePurchases(normalize(r.data), r.purchases); loadUserData(); }
        } catch (e) { console.warn('No se pudo restaurar la sesión en la nube', e); }
        return;
    }
    const session = localStorage.getItem('br_session');
    const users = readUsers();
    if (session && users[session]) {
        document.getElementById('username').value = session;
        currentUser = session;
        loadUserData();
    }
});

// --- CONFIGURACIÓN DE CALIDAD ---
function setupQualityMenu() {
    const qLow = document.getElementById('btnLow');
    const qMed = document.getElementById('btnMedium');
    const qHigh = document.getElementById('btnHigh');
    
    qMed.classList.remove('locked', 'active'); qHigh.classList.remove('locked', 'active');
    qMed.disabled = false; qHigh.disabled = false;
    qHigh.innerText = "Alta";

    const saved = localStorage.getItem('br_quality') || 'AUTO';
    window.setQuality(saved);
}

window.setQuality = function(level) {
    if (!['AUTO', 'LOW', 'MEDIUM', 'HIGH'].includes(level)) return;
    
    localStorage.setItem('br_quality', level);
    document.querySelectorAll('.quality-btn').forEach(b => b.classList.remove('active'));
    if(level === 'LOW') document.getElementById('btnLow').classList.add('active');
    if(level === 'MEDIUM') document.getElementById('btnMedium').classList.add('active');
    if(level === 'HIGH') document.getElementById('btnHigh').classList.add('active');
    if(level === 'AUTO') document.getElementById('btnAuto').classList.add('active');
    window.dispatchEvent(new CustomEvent('game-quality-change', { detail: level }));
}

// --- MONSTRUOS (10 Criaturas) ---
const MONSTERS = {
    balloon: { name: "Globo Feliz", cost: 0, icon: "🎈" },
    cat: { name: "Gato Frágil", cost: 0, icon: "🐈" },
    smiler: { name: "Sonriente", cost: 100, icon: "😁" },
    skinny: { name: "Demacrado", cost: 200, icon: "👽" },
    dj: { name: "Alien DJ", cost: 300, icon: "🎧" },
    berserker: { name: "El Mutante", cost: 400, icon: "🧟" },
    barista: { name: "Barista Café", cost: 500, icon: "🍄" },
    cloak: { name: "El Caminante", cost: 600, icon: "👻" },
    shadow: { name: "Sombra", cost: 700, icon: "🌑" },
    slender: { name: "Slender", cost: 800, icon: "🕴️" },
    minimini: { name: "Mini Mini", cost: 900, icon: "🤡" },
    spiked: { name: "Acorazado", cost: 1000, icon: "🦔" }
};

function renderMonsterShop(data) {
    const list = document.getElementById('monsterList'); list.innerHTML = '';
    for (const [key, info] of Object.entries(MONSTERS)) {
        const card = document.createElement('div'); card.className = 'skin-card';
        let equippedText = data.activeMonster === key ? '✅ EQUIPADO' : 'EQUIPAR';
        let btnBg = data.activeMonster === key ? '#44ff44' : '#ffd23f';
        let btnText = data.monsters.includes(key) ? equippedText : `COMPRAR (${info.cost} pts)`;

        card.innerHTML = `<div class="card-icon">${info.icon}</div><p>${info.name}</p>`;
        const btn = document.createElement('button');
        btn.innerText = btnText;
        
        if (data.monsters.includes(key)) {
            btn.style.background = btnBg;
            btn.onclick = () => { data.activeMonster = key; saveData(data); renderMonsterShop(data); };
        } else {
            btn.onclick = () => {
                if (data.points >= info.cost) {
                    data.points -= info.cost; data.monsters.push(key); data.activeMonster = key;
                    saveData(data); document.getElementById('pointsVal').innerText = data.points; renderMonsterShop(data);
                } else { alert("No tienes suficientes puntos."); }
            };
        }
        card.appendChild(btn);
        if (info.premium && !data.skins.includes(key)) {
            const pay = document.createElement('button');
            pay.innerText = '💳 COMPRAR CON DINERO REAL'; pay.style.background = '#7b3fe4'; pay.style.color = '#fff'; pay.style.marginTop = '6px';
            pay.onclick = () => buyWithMoney(key);
            card.appendChild(pay);
            card.style.borderColor = '#ffb400';
            const tag = document.createElement('small'); tag.innerText = '⭐ PREMIUM'; tag.style.color = '#ffb400'; card.appendChild(tag);
        }
        list.appendChild(card);
    }
}

// Pago real: abre el enlace de pago configurado en config.js. La skin se desbloquea cuando el servidor registra la compra
// (tabla "purchases" de Supabase); el navegador NO puede desbloquearla por sí solo.
function buyWithMoney(key) {
    const link = PAYMENT_LINKS[key];
    if (!link) return alert("El pago con dinero real aún no está activado. Mientras tanto puedes comprarla con puntos.");
    if (!cloudEnabled) return alert("Para comprar con dinero real necesitas una cuenta en la nube (para que la compra te siga en cualquier equipo).");
    const url = new URL(link); url.searchParams.set('client_reference_id', currentUser);
    window.open(url.toString(), '_blank');
    alert("Después de pagar, vuelve aquí y vuelve a iniciar sesión: la skin aparecerá cuando se confirme tu pago.");
}

// --- SKINS (6 Personajes) ---
const SKINS = {
    explorer: { name: "Explorador", cost: 0, icon: "🎒" },
    business: { name: "Negocios", cost: 150, icon: "💼" },
    tactical: { name: "Táctica", cost: 300, icon: "🪖" },
    survivor: { name: "Superviviente", cost: 500, icon: "🛡️" },
    scavenger: { name: "Carroñero", cost: 600, icon: "🪓" },
    scientist: { name: "Científico", cost: 800, icon: "🥼" },
    robot: { name: "Centinela de Bronce", cost: 5000, icon: "🤖", premium: true, price: "dinero real" }   // premium: también se compra con dinero real
};

function renderSkinShop(data) {
    const list = document.getElementById('skinsList'); list.innerHTML = '';
    for (const [key, info] of Object.entries(SKINS)) {
        const card = document.createElement('div'); card.className = 'skin-card';
        let equippedText = data.activeSkin === key ? '✅ EQUIPADO' : 'EQUIPAR';
        let btnBg = data.activeSkin === key ? '#44ff44' : '#ffd23f';
        let btnText = data.skins.includes(key) ? equippedText : `COMPRAR (${info.cost} pts)`;

        card.innerHTML = `<div class="card-icon">${info.icon}</div><p>${info.name}</p>`;
        const btn = document.createElement('button');
        btn.innerText = btnText;
        
        if (data.skins.includes(key)) {
            btn.style.background = btnBg;
            btn.onclick = () => { data.activeSkin = key; saveData(data); renderSkinShop(data); };
        } else {
            btn.onclick = () => {
                if (data.points >= info.cost) {
                    data.points -= info.cost; data.skins.push(key); data.activeSkin = key;
                    saveData(data); document.getElementById('pointsVal').innerText = data.points; renderSkinShop(data);
                } else { alert("No tienes suficientes puntos."); }
            };
        }
        card.appendChild(btn); list.appendChild(card);
    }
}

function saveData(data) { setData(data); }

export function getActiveSkin() {
    if (!currentUser) return 'explorer';
    return (getData() || {}).activeSkin || 'explorer';
}
export function getActiveMonster() {
    if (!currentUser) return 'balloon';
    return (getData() || {}).activeMonster || 'balloon';
}
export function addPoints(amount) {
    if (!currentUser) return;
    const data = getData(); if (!data) return;
    data.points += amount; setData(data);
    const pointsElement = document.getElementById('pointsVal');
    if (pointsElement) pointsElement.innerText = data.points;
}
