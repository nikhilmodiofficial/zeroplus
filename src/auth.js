// Google sign-in, only for sync. Google sends back a signed ID token; Supabase checks it and gives a session. No client secret, no outside script.
const URL_ = 'https://pxiujtqmcqgnofrqfobg.supabase.co/auth/v1/', KEY = 'zp-auth', PEND = 'zp-auth-pending';
export const PUB = 'sb_publishable_zYmM8d2l3dSHwbmywrBupA_IaV7CuWy';
const CLIENT = document.querySelector('meta[name=google-client]')?.content || ''; export const canSignIn = () => !!CLIENT;
const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }; const put = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch {} };
let s = get(KEY), gen = 0; export const user = () => (s?.refresh ? { id: s.id, email: s.email } : null);
addEventListener('storage', (e) => { if (e.key === KEY) { s = get(KEY); if (!s) gen++; dispatchEvent(new CustomEvent('zp-auth')); } });
const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join(''); const home = () => location.origin + location.pathname.replace(/index\.html$/, '');
export async function signIn() {
  const nonce = rnd(), state = rnd(); const h = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce))), (b) => b.toString(16).padStart(2, '0')).join('');
  put(PEND, { nonce, state, back: location.hash, at: Date.now() }); if (!get(PEND)) throw new Error('storage');
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: CLIENT, redirect_uri: home(), response_type: 'id_token', scope: 'openid email', nonce: h, state, prompt: 'select_account' }));
}
const revoke = (a) => fetch(URL_ + 'logout?scope=local', { method: 'POST', keepalive: true, headers: { apikey: PUB, authorization: 'Bearer ' + a } }).catch(() => {});
async function token(grant, body) {
  const born = gen;   const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
  try {
    const r = await fetch(URL_ + 'token?grant_type=' + grant, { method: 'POST', headers: { apikey: PUB, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: c.signal }); const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token || !j.refresh_token || !j.user?.id) throw Object.assign(new Error('auth'), { refused: r.status >= 400 && r.status < 500 && r.status !== 429 });
    if (born !== gen) { revoke(j.access_token); throw new Error('signed out'); } // he signed out while this was on its way: it must not sign him back in
    s = { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, id: j.user.id, email: j.user.email || '' }; put(KEY, s); return s;
  } finally { clearTimeout(t); }
}
export async function finish() { // runs before the router: null when this load is not a return from Google
  const q = new URLSearchParams(location.hash.slice(1)); if (!q.has('state') || !(q.has('id_token') || q.has('error'))) return null; const p = get(PEND); put(PEND, null);
  const back = /^#\/[\w/%.-]*$/.test(p?.back || '') ? p.back : '#/'; history.replaceState(null, '', location.pathname + location.search + back); // the token never stays in the address bar or history
  if (!p || p.state !== q.get('state') || Date.now() - p.at > 900000) return 'bad'; if (q.has('error')) return q.get('error') === 'access_denied' ? 'cancel' : 'bad';
  try { await token('id_token', { provider: 'google', id_token: q.get('id_token'), nonce: p.nonce }); return 'ok'; } catch { return 'bad'; }
}
let busy = null; async function refresh() {
  const run = async () => { s = get(KEY) || s; if (!s) return null; if (s.exp - Date.now() > 60000) return s.access; try { return (await token('refresh_token', { refresh_token: s.refresh })).access; } catch (e) { if (e.refused) { s = null; put(KEY, null); dispatchEvent(new CustomEvent('zp-auth')); } throw e; } };
  return (busy ||= (navigator.locks ? navigator.locks.request('zp-auth', run) : run()).finally(() => { busy = null; })); // one tab refreshes at a time
}
export const access = async (force) => { if (!s) return null; if (force) s.exp = 0, put(KEY, s); return s.exp - Date.now() > 60000 ? s.access : refresh(); };
export async function signOut() { const a = s?.access; gen++; s = null; put(KEY, null); if (a) revoke(a); }
