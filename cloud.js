// Cuentas en la nube con Supabase (inicio de sesión + perfil guardado). Solo se activa si config.js tiene URL y clave.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const cloudEnabled = !!(SUPABASE_URL && SUPABASE_ANON_KEY);
let client = null, saveTimer = null;

async function sb() {
    if (!cloudEnabled) return null;
    if (!client) {
        const mod = await import('https://esm.sh/@supabase/supabase-js@2.45.4');
        client = mod.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
    }
    return client;
}

// El juego usa "usuario" + contraseña; Supabase pide un correo, así que se arma uno interno a partir del usuario.
const hex = (s) => Array.from(new TextEncoder().encode(s.trim().toLowerCase())).map(b => b.toString(16).padStart(2, '0')).join('');
const emailOf = (user) => `u${hex(user)}@minimini.game`;

function friendly(err) {
    const m = (err && err.message) || String(err);
    if (/Invalid login/i.test(m)) return 'Usuario o contraseña incorrectos.';
    if (/already registered|already been registered/i.test(m)) return 'El usuario ya existe.';
    if (/at least 6/i.test(m) || /weak/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres.';
    if (/Failed to fetch|network/i.test(m)) return 'Sin conexión con el servidor. Revisa tu internet.';
    return m;
}

export async function cloudSignUp(user, pass) {
    const c = await sb();
    const { error } = await c.auth.signUp({ email: emailOf(user), password: pass, options: { data: { username: user } } });
    if (error) throw new Error(friendly(error));
}

// Devuelve { data, isNew }: data = perfil guardado en la nube (o null si todavía no existe).
export async function cloudSignIn(user, pass) {
    const c = await sb();
    const { error } = await c.auth.signInWithPassword({ email: emailOf(user), password: pass });
    if (error) throw new Error(friendly(error));
    return loadProfile(c);
}

export async function cloudRestoreSession() {
    if (!cloudEnabled) return null;
    const c = await sb();
    const { data } = await c.auth.getSession();
    const u = data && data.session && data.session.user;
    if (!u) return null;
    const prof = await loadProfile(c);
    return { user: (u.user_metadata && u.user_metadata.username) || 'jugador', ...prof };
}

async function loadProfile(c) {
    const { data: u } = await c.auth.getUser();
    const id = u && u.user && u.user.id;
    if (!id) return { data: null, purchases: [] };
    const { data: row } = await c.from('profiles').select('data').eq('id', id).maybeSingle();
    const { data: buys } = await c.from('purchases').select('item').eq('user_id', id);
    return { data: row ? row.data : null, purchases: (buys || []).map(b => b.item) };
}

// Guarda el perfil (con una pequeña espera para no mandar cada cambio por separado).
export function cloudSave(data) {
    if (!cloudEnabled) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
        try {
            const c = await sb(); const { data: u } = await c.auth.getUser(); const id = u && u.user && u.user.id; if (!id) return;
            await c.from('profiles').upsert({ id, data, updated_at: new Date().toISOString() });
        } catch (e) { console.warn('No se pudo guardar en la nube', e); }
    }, 800);
}

export async function cloudSignOut() {
    if (!cloudEnabled) return;
    try { const c = await sb(); await c.auth.signOut(); } catch (e) { /* sin red */ }
}
