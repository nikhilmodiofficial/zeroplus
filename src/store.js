// State, content index, private vault and sync. Everything works offline; sync is a bonus.
import * as E from './engine.js';
const KEY = 'zp-state-v1', VKEY = 'zp-vault-v1';
const API = 'https://pxiujtqmcqgnofrqfobg.supabase.co/rest/v1/rpc/', PUB = 'sb_publishable_zYmM8d2l3dSHwbmywrBupA_IaV7CuWy';

export const TREATS = [
  { id: 'free', n: 'Two guilt-free hours', cost: 150, k: 'chhota' }, { id: 'meetha', n: 'Something sweet', cost: 220, k: 'chhota' },
  { id: 'movie', n: 'Movie night', cost: 500, k: 'chhota' }, { id: 'bahar', n: 'Momos, thukpa or biryani', cost: 650, k: 'shaam' },
  { id: 'kitaab', n: 'A new book', cost: 1200, k: 'shaam' }, { id: 'show', n: 'Stand-up, concert or event', cost: 2500, k: 'bada' },
  { id: 'daytrip', n: 'Day trip', cost: 5000, k: 'bada' }, { id: 'weekend', n: 'Weekend trip', cost: 10000, k: 'bada' },
];
export const STREAK_TREATS = { 3: ['Movie night', 'Something sweet', 'Two guilt-free hours'], 7: ['Dinner out, your pick', 'A new book', 'An evening with friends'], 15: ['A live show or event', 'A full day off', 'That thing you’ve been eyeing'], 30: ['Day trip', 'Concert or a match', 'Weekend away'] };
export const GC = {'ai': '#74b5fe', 'pm': '#48cd91', 'career': '#19c4ef', 'story': '#fd879f', 'wisdom': '#d7ab28', 'sysd': '#b3a1fe', 'tech': '#14cbc3', 'phil': '#f59749', 'psych': '#eb8bd1', 'spirit': '#fd8e67', 'pod': '#96c257', 'tp': '#e3a42e'};
const SPARE = ['#08c8d8', '#d493f0', '#b7b839', '#fe8b83', '#93adfe', '#71c975', '#f39946'];

const def = () => ({ v: 1, at: 0, seed: Array.from(crypto.getRandomValues(new Uint8Array(9)), (x) => x.toString(36)).join(''), created: E.dayKey(), active: ['ai', 'pm'], mins: { ai: 30, pm: 25 }, tpMin: 20, goals: [], xm: [], added: [], prog: {}, days: {}, seen: {}, ledger: {}, redeemed: [], claims: {}, notes: [], gone: {}, likes: {}, later: {}, hist: [], no: {}, treats: TREATS, look: 'raat' });
export let S = def();
export const DEV = (() => { try { let d = localStorage.getItem('zp-dev'); if (!d) { d = Math.random().toString(36).slice(2, 8); localStorage.setItem('zp-dev', d); } return d; } catch { return 'x' + Math.random().toString(36).slice(2, 8); } })();
export let storageOk = true, broken = false;
const subs = new Set(); export const onChange = (f) => subs.add(f);

function valid(x) { return x && typeof x === 'object' && x.v === 1 && Array.isArray(x.active) && x.prog && x.days && x.ledger; }
export function normal(x) { const d = def(); const o = { ...d, ...x }; for (const k in d) if (o[k] == null || typeof o[k] !== typeof d[k] || Array.isArray(o[k]) !== Array.isArray(d[k])) o[k] = d[k]; if (!o.treats.length) o.treats = TREATS; return o; }
export function load() {
  try {
    const raw = localStorage.getItem(KEY); if (!raw) return;
    let x; try { x = JSON.parse(raw); } catch { x = null; }
    if (valid(x)) S = normal(x); else { localStorage.setItem(KEY + '-broken', raw); broken = true; const b = localStorage.getItem(KEY + '-backup'); try { const y = JSON.parse(b); if (valid(y)) S = normal(y); } catch {} }
  } catch { storageOk = false; }
}
let tSave = 0;
function write() { clearTimeout(tSave); tSave = 0; try { localStorage.setItem(KEY, JSON.stringify(S)); storageOk = true; } catch { storageOk = false; } }
export function save(quiet) { S.at = Date.now(); if (!tSave) tSave = setTimeout(write, 400); queueSync(); if (!quiet) subs.forEach((f) => f()); }
export const flush = () => { if (tSave) write(); };
export function backupDaily() { try { const k = KEY + '-backup-day', d = E.dayKey(); if (localStorage.getItem(k) !== d) { localStorage.setItem(KEY + '-backup', JSON.stringify(S)); localStorage.setItem(k, d); } } catch {} }
addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) { try { const x = JSON.parse(e.newValue); if (valid(x)) { S = normal(E.merge(S, x)); subs.forEach((f) => f()); } } catch {} } });
export function importState(txt) { const x = JSON.parse(txt); if (!valid(x)) throw new Error('bad'); S = normal(E.merge(S, normal(x))); save(); }

// ---------- content
export let cat = { goals: [], tracks: [] }; let vault = null; export let ht = null;
const items = new Map(); const trackById = new Map(); let byGoal = {};
export async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }
export async function loadCatalog() { cat = await getJSON('data/catalog.json'); readVaultCache(); index(); }
export const on = (f, id) => S[f][id] > 0;
export const flip = (f, id) => { S[f][id] = on(f, id) ? -Date.now() : Date.now(); if (f === 'no') index(); save(); return on(f, id); };
export const goals = () => [...cat.goals.map((g) => ({ ...g, m: [...g.m, ...S.xm.filter((x) => x.g === g.id)] })), ...S.goals.map((g) => ({ ...g, own: true, m: [...g.m, ...S.xm.filter((x) => x.g === g.id)] }))];
export const goal = (id) => goals().find((g) => g.id === id);
export const goalColor = (id) => GC[id] || S.goals.find((g) => g.id === id)?.c || '#8fa3c4';
export const spareColor = () => SPARE[S.goals.length % SPARE.length];
export function index() {
  items.clear(); trackById.clear(); byGoal = {};
  const all = [...cat.tracks, ...(vault?.tracks || [])]; const groups = {};
  for (const a of S.added) { const k = a.list ? `x-l-${a.list}` : `x-${a.g}-${a.m}`; (groups[k] ||= { id: k, g: a.g, m: a.m, n: a.list ? a.listName || 'Playlist' : 'Added by you', o: a.list ? 'seq' : 'pool', i: [], own: true }).i.push([a.u, a.t, a.s || 0, a.c || '', a.k, a.id]); }
  for (const t of [...all, ...Object.values(groups)]) { const v = { ...t, i: t.i.filter((x) => !(S.no[x[0]] > 0)) }; if (!v.i.length) continue; trackById.set(t.id, v); (byGoal[t.g] ||= []).push(v); for (const it of v.i) if (!items.has(it[0]) || t.own) items.set(it[0], { it, t: v }); }
}
export const tracksOf = (g) => byGoal[g] || [];
export const track = (id) => trackById.get(id);
export function find(id) {
  const x = items.get(id); if (x) return { id, title: S.prog[id]?.t || x.it[1], secs: E.duration(S, x.it), known: !!(S.prog[id]?.dur || x.it[2]), ch: x.it[3], art: x.it[4] === 1, g: x.t.g, t: x.t, it: x.it };
  const h = htById?.get(id); if (h) return { id, title: h[1], secs: S.prog[id]?.dur || 0, known: !!S.prog[id]?.dur, ch: h[2], art: false, g: 'tp', t: null, it: [id, h[1], 0, h[2]] };
  return null;
}
let htById = null, htP = null;
export function loadHT() { return (htP ||= getJSON('data/ht.json').then((d) => { ht = d; htById = new Map(d.v.map((v) => [v[0], v])); return d; }).catch((e) => { htP = null; throw e; })); }
export const htGet = (id) => htById?.get(id);
const hash = (s) => { let x = 0; for (const c of s) x = (Math.imul(x, 31) + c.codePointAt(0)) >>> 0; return x % 128; };
const shardP = {};
export async function details(id) { const n = hash(id); try { const d = await (shardP[n] ||= getJSON(`data/d/${n}.json`)); return d[id] || null; } catch { delete shardP[n]; return null; } }

// ---------- vault: AES-GCM, key from a password (PBKDF2). Once per device.
export const vaultOpen = () => !!vault; let syncKey = null;
function readVaultCache() { try { const v = JSON.parse(localStorage.getItem(VKEY)); if (v?.tracks) { vault = v; syncKey = v.sync; } } catch {} }
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export async function unlock(pw) {
  const v = await getJSON('data/vault.json'); const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(pw.trim()), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(v.salt), iterations: v.iter }, k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  let plain; try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(v.iv) }, key, b64(v.ct)); } catch { return false; }
  vault = JSON.parse(new TextDecoder().decode(plain)); syncKey = vault.sync; try { localStorage.setItem(VKEY, JSON.stringify(vault)); } catch {}
  index(); subs.forEach((f) => f()); sync(); return true;
}
export function lock() { flush(); try { localStorage.removeItem(VKEY); } catch {} vault = null; syncKey = null; status = 'off'; index(); subs.forEach((f) => f()); }

// ---------- sync
export let status = 'off'; let rev = 0, busy = false, dirty = false, tSync = 0, fails = 0;
const setStatus = (s) => { if (s !== status) { status = s; dispatchEvent(new CustomEvent('zp-sync')); } };
async function rpc(fn, body, keep) { const c = new AbortController(); const t = setTimeout(() => c.abort(), 15000); try { const r = await fetch(API + fn, { method: 'POST', headers: { apikey: PUB, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: c.signal, keepalive: !!keep }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); } }
function queueSync() { dirty = true; if (syncKey && !tSync) tSync = setTimeout(() => { tSync = 0; sync(); }, Math.min(300000, 12000 * 2 ** fails)); }
export async function sync() {
  if (!syncKey || busy) return; busy = true; setStatus('busy');
  try {
    const r = await rpc('zeroplus_pull', { k: syncKey }); if (!r) throw new Error('key'); rev = r.rev;
    if (valid(r.data)) { const before = JSON.stringify(S.days) + S.at; S = normal(E.merge(S, normal(r.data))); index(); if (before !== JSON.stringify(S.days) + S.at) subs.forEach((f) => f()); }
    for (let n = 0; n < 4; n++) {
      dirty = false; const w = await rpc('zeroplus_push', { k: syncKey, d: S, base_rev: rev });
      if (w.ok) { rev = w.rev; break; } if (w.error || n === 3) throw new Error(w.error || 'busy');
      rev = w.rev; if (valid(w.data)) { S = normal(E.merge(S, normal(w.data))); index(); }
    }
    write(); fails = 0; setStatus('ok');
  } catch { fails = Math.min(5, fails + 1); setStatus('fail'); dirty = true; } finally { busy = false; if (dirty) queueSync(); }
}
