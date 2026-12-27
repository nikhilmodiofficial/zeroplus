// State, content index, private vault and sync. Everything works offline; sync is a bonus.
import * as E from './engine.js'; import * as A from './auth.js';
const KEY = 'zp-state-v1', VKEY = 'zp-vault-v1';
const API = 'https://pxiujtqmcqgnofrqfobg.supabase.co/rest/v1/rpc/';

export const TREATS = [
  { id: 'free', n: 'Two guilt-free hours', cost: 150, k: 'chhota' }, { id: 'meetha', n: 'Something sweet', cost: 220, k: 'chhota' },
  { id: 'movie', n: 'Movie night', cost: 500, k: 'chhota' }, { id: 'bahar', n: 'Momos, thukpa or biryani', cost: 650, k: 'shaam' },
  { id: 'kitaab', n: 'A new book', cost: 1200, k: 'shaam' }, { id: 'show', n: 'Stand-up, concert or event', cost: 2500, k: 'bada' },
  { id: 'daytrip', n: 'Day trip', cost: 5000, k: 'bada' }, { id: 'weekend', n: 'Weekend trip', cost: 10000, k: 'bada' },
];
export const STREAK_TREATS = { 3: ['Movie night', 'Something sweet', 'Two guilt-free hours'], 7: ['Dinner out, your pick', 'A new book', 'An evening with friends'], 15: ['A live show or event', 'A full day off', 'That thing you’ve been eyeing'], 30: ['Day trip', 'Concert or a match', 'Weekend away'] };
export const GC = {'ai': '#74b5fe', 'pm': '#48cd91', 'career': '#19c4ef', 'story': '#fd879f', 'wisdom': '#d7ab28', 'sysd': '#b3a1fe', 'tech': '#14cbc3', 'phil': '#f59749', 'psych': '#eb8bd1', 'spirit': '#fd8e67', 'pod': '#96c257', 'tp': '#e3a42e'};
const SPARE = ['#08c8d8', '#d493f0', '#b7b839', '#fe8b83', '#93adfe', '#71c975', '#f39946'];

const def = () => ({ v: 1, at: 0, seed: Array.from(crypto.getRandomValues(new Uint8Array(9)), (x) => x.toString(36)).join(''), created: E.dayKey(), active: ['ai', 'pm'], mins: { ai: 30, pm: 25 }, tpMin: 20, goals: [], xm: [], added: [], prog: {}, days: {}, seen: {}, ledger: {}, redeemed: [], claims: {}, notes: [], gone: {}, likes: {}, later: {}, hist: [], no: {}, skip: {}, ch: {}, chs: [], treats: TREATS, look: 'raat', set: {} });
export let S = def();
export const DEV = (() => { try { let d = localStorage.getItem('zp-dev'); if (!d) { d = Math.random().toString(36).slice(2, 8); localStorage.setItem('zp-dev', d); } return d; } catch { return 'x' + Math.random().toString(36).slice(2, 8); } })();
export let storageOk = true, broken = false;
const subs = new Set(); export const onChange = (f) => subs.add(f);

function valid(x) { return x && typeof x === 'object' && x.v === 1 && Array.isArray(x.active) && x.prog && x.days && x.ledger; }
// Everything that enters (saved state, a restored backup, another device) passes through here, so views can trust ids, numbers and links.
const ID = /^[\w-]{1,60}$/, num = (n, lo, hi, d = lo) => (Number.isFinite(+n) ? Math.min(hi, Math.max(lo, +n)) : d), str = (t, n = 300) => String(t ?? '').slice(0, n); const okItem = (u) => typeof u === 'string' && u !== 'constructor' && (/^[\w-]{11}$/.test(u) || /^ch:[\w-]{1,40}:[\w-]{1,40}$/.test(u) || (/^https?:\/\/[^\s"<>]+$/i.test(u) && u.length < 2000)); const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
function clean(o) {
  for (const k in o.set) o.set[k] = num(o.set[k], 0, 9e15, 0); for (const k in o.prog) { const p = o.prog[k]; if (!okItem(k) || !p || typeof p !== 'object') { delete o.prog[k]; continue; } for (const f of ['p', 'w', 'ts', 'dur', 'far', 'd']) if (f in p) p[f] = num(p[f], 0, 9e15, 0); if (p.t) p.t = str(p.t, 200); }
  o.active = [...new Set(o.active.filter((g) => ID.test(g)))].slice(0, 2); o.mins = Object.fromEntries(Object.entries(o.mins).filter(([g]) => ID.test(g)).map(([g, m]) => [g, num(m, 5, 240, 25)])); o.tpMin = num(o.tpMin, 0, 240, 20);
  const mini = (m) => ID.test(m?.id) && { ...m, id: m.id, n: str(m.n, 60) }; o.goals = o.goals.filter((g) => ID.test(g?.id)).map((g) => ({ ...g, n: str(g.n, 60), c: /^#[\da-f]{6}$/i.test(g.c) ? g.c : '#8fa3c4', m: (Array.isArray(g.m) ? g.m : []).map(mini).filter(Boolean) })); o.xm = o.xm.filter((m) => ID.test(m?.g)).map(mini).filter(Boolean);
  o.added = o.added.filter((a) => a && okItem(str(a.u, 2000)) && ID.test(a.g) && ID.test(a.m || 'extra') && ID.test(a.id)).map((a) => ({ ...a, t: str(a.t), c: str(a.c, 100), s: num(a.s, 0, 360000), k: a.k ? 1 : 0, ...(a.list ? { list: str(a.list, 70).replace(/[^\w-]/g, ''), listName: str(a.listName, 120) } : {}) }));
  o.treats = o.treats.filter((t) => ID.test(t?.id)).map((t) => ({ ...t, n: str(t.n, 60), cost: Math.round(num(t.cost, 1, 1e6, 100)), k: /^\w{1,12}$/.test(t.k) ? t.k : 'chhota' })); for (const k in o.ledger) { const x = o.ledger[k]; if (!x || typeof x !== 'object') delete o.ledger[k]; else { x.p = num(x.p, -1e6, 1e6, 0); x.ts = num(x.ts, 0, 9e15, 0); } }
  const dk = (x) => /^\d{4}-\d\d-\d\d$/.test(x); for (const k in o.ch) { const c = o.ch[k]; if (!ID.test(k) || !c || typeof c !== 'object') { delete o.ch[k]; continue; } o.ch[k] = { on: c.on === 0 ? 0 : 1, ts: num(c.ts, 0, 9e15, 0), ...(dk(c.end) ? { end: c.end } : {}), ...(c.min ? { min: num(c.min, 15, 480, 60) } : {}), ...(Array.isArray(c.off) ? { off: [...new Set(c.off.filter(dk))].slice(0, 20) } : {}) }; }
  const stp = (s) => ({ k: 'wms'.includes(s.k) && s.k?.length === 1 ? s.k : 'm', ...(s.k === 'w' ? { v: s.v } : { id: s.id }), n: str(s.n, 200) || 'Step', min: Math.round(num(s.min, 5, 600, 30)), g: ID.test(s.g) ? s.g : 'career', ...(s.opt ? { opt: 1 } : {}), ...Object.fromEntries(['why', 'end', 'ask', 'q'].filter((f) => s[f]).map((f) => [f, str(s[f], 1200)])), ...(Array.isArray(s.how) ? { how: s.how.slice(0, 12).map((h) => str(h, 500)) } : {}) });
  o.chs = o.chs.filter((c) => ID.test(c?.id) && (c.base || (dk(c.start) && dk(c.end) && Array.isArray(c.ph)))).map((c) => (c.base ? { id: c.id, base: 1, ts: num(c.ts, 0, 9e15, 0) } : { id: c.id, ts: num(c.ts, 0, 9e15, 0), n: str(c.n, 60), goal: str(c.goal, 400), start: c.start, end: c.end, min: num(c.min, 15, 480, 60), off: (Array.isArray(c.off) ? c.off : []).filter(dk).slice(0, 20), ph: c.ph.slice(0, 12).map((p, i) => ({ id: ID.test(p?.id) ? p.id : 'p' + i, n: str(p?.n, 60) || 'Steps', ...(dk(p?.by) ? { by: p.by } : {}), s: (Array.isArray(p?.s) ? p.s : []).slice(0, 80).filter((s) => s && (s.k === 'w' ? /^[\w-]{11}$/.test(s.v) : ID.test(s.id))).map(stp) })) })).filter((c) => c.base || c.ph.length);
  o.hist = o.hist.filter((h) => typeof h === 'string' && okItem(h)); o.redeemed = o.redeemed.filter((r) => ID.test(r?.id)).map((r) => ({ ...r, n: str(r.n, 60), cost: num(r.cost, 0, 1e6, 0), ts: num(r.ts, 0, 9e15, 0) })); const secs = (m) => { for (const g in m || {}) if (!ID.test(g)) delete m[g]; else m[g] = num(m[g], 0, 90000, 0); }; for (const k in o.days) { const d = o.days[k]; if (!/^\d{4}-\d\d-\d\d$/.test(k) || !d || typeof d !== 'object') { delete o.days[k]; continue; } if (!isObj(d.t)) d.t = {}; secs(d.t); if ('by' in d && !isObj(d.by)) delete d.by; for (const v in d.by || {}) { if (!isObj(d.by[v])) delete d.by[v]; else secs(d.by[v]); }
    for (const f of ['done', 'box']) { if (!isObj(d[f])) d[f] = {}; for (const g in d[f]) if (!ID.test(g)) delete d[f][g]; else d[f][g] = num(d[f][g], 0, 9e15, 0); } const picks = (L) => (Array.isArray(L) ? L.filter((q) => isObj(q) && okItem(q.id)) : []);
    if (!isObj(d.plan)) d.plan = {}; for (const g in d.plan) if (!ID.test(g)) delete d.plan[g]; else d.plan[g] = picks(d.plan[g]); if ('tp' in d) d.tp = picks(d.tp); if ('tpn' in d) d.tpn = num(d.tpn, 0, 1e6, 0); if (d.tease && !(isObj(d.tease) && okItem(d.tease.id) && ID.test(d.tease.g))) delete d.tease; if ('chp' in d) d.chp = Array.isArray(d.chp) ? d.chp.filter(okItem) : []; if ('open' in d) d.open = num(d.open, 0, 9e15, 0); }
  for (const f of ['likes', 'later', 'no', 'skip']) for (const k in o[f]) if (!okItem(k)) delete o[f][k]; else o[f][k] = num(o[f][k], -9e15, 9e15, 0); for (const k in o.seen) if (!dk(o.seen[k])) delete o.seen[k]; for (const k in o.claims) { const c = o.claims[k]; if (!isObj(c)) delete o.claims[k]; else o.claims[k] = { treat: str(c.treat, 80), ts: num(c.ts, 0, 9e15, 0), ...(c.used ? { used: num(c.used, 0, 9e15, 1) } : {}) }; } if (!dk(o.created)) o.created = E.dayKey(); o.at = num(o.at, 0, 9e15, 0); o.seed = str(o.seed, 80);
  o.notes = o.notes.filter((n) => ID.test(n?.id)).map((n) => ({ ...n, id0: str(n.id0, 2000), ...(n.e ? { e: num(n.e, 0, 9e15, 0) } : {}), ts: num(n.ts, 0, 9e15, 0), at: num(n.at, 0, 1e6, 0), txt: str(n.txt, 4000), title: str(n.title), ...(Array.isArray(n.r) && n.r.length === 4 ? { r: n.r.map((x) => Math.round(num(x, 0, 1e6, 0))) } : { r: undefined }) })); if (!o.treats.length) o.treats = TREATS; return o;
}
const strip = (x) => JSON.parse(JSON.stringify(x), (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v));
const fields = (o) => [...E.SETTINGS.map((f) => [f, o[f]]), ...Object.entries(o.mins).map(([g, m]) => ['mins.' + g, m])].map(([f, v]) => [f, JSON.stringify(v)]);
let snap = {}; const snapAll = () => { snap = Object.fromEntries(fields(S)); }; const stamp = () => { for (const [f, v] of fields(S)) if (snap[f] !== v) { (S.set ||= {})[f] = Date.now(); snap[f] = v; } };
export function normal(x) { x = strip(x); const d = def(); const o = { ...d, ...x }; if (!x.set) { const b = Object.fromEntries(fields(d)); o.set = {}; try { for (const [f, v] of fields({ ...d, ...x })) if (b[f] !== v) o.set[f] = 1; } catch {} } /* saved before settings carried times: anything he changed outranks a default */ for (const k in d) if (o[k] == null || typeof o[k] !== typeof d[k] || Array.isArray(o[k]) !== Array.isArray(d[k])) o[k] = d[k]; return clean(o); }
export function load() {
  try {
    const raw = localStorage.getItem(KEY); if (!raw) return;
    let x; try { x = JSON.parse(raw); } catch { x = null; }
    if (valid(x)) S = normal(x); else { localStorage.setItem(KEY + '-broken', raw); broken = true; const b = localStorage.getItem(KEY + '-backup'); try { const y = JSON.parse(b); if (valid(y)) S = normal(y); } catch {} }
  } catch { storageOk = false; } finally { snapAll(); }
}
let tSave = 0;
function write() { clearTimeout(tSave); tSave = 0; try { localStorage.setItem(KEY, JSON.stringify(S)); storageOk = true; } catch { if (storageOk) { storageOk = false; dispatchEvent(new CustomEvent('zp-full')); } } }
export function save(quiet) { S.at = Date.now(); stamp(); if (!tSave) tSave = setTimeout(write, 400); queueSync(); if (!quiet) subs.forEach((f) => f()); }
export const flush = () => { if (tSave) write(); };
export function backupDaily() { try { const k = KEY + '-backup-day', d = E.dayKey(); if (localStorage.getItem(k) !== d) { localStorage.setItem(KEY + '-backup', JSON.stringify(S)); localStorage.setItem(k, d); } } catch {} }
addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) { try { const x = JSON.parse(e.newValue); if (valid(x)) { S = normal(E.merge(S, normal(x))); snapAll(); index(); subs.forEach((f) => f()); } } catch {} } });
export function importState(txt) { const x = JSON.parse(txt); if (!valid(x)) throw new Error('bad'); S = normal(E.merge(S, normal(x))); snapAll(); save(); }

// ---------- content
let built = []; export let cat = { goals: [], tracks: [] }; let vault = null; export let ht = null;
const items = new Map(); const trackById = new Map(); let byGoal = {};
export async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }
export async function loadCatalog() { cat = await getJSON('data/catalog.json'); try { built = await getJSON('data/challenge.json'); } catch { built = []; } readVaultCache(); index(); }
// ---------- challenges: the ones that ship with ZeroPlus, then his own. One leads Today at a time.
export const isBuilt = (id) => built.some((c) => c.id === id);
export const challenges = () => { const mine = new Map(S.chs.filter((c) => !c.base).map((c) => [c.id, c])); return [...built.map((c) => mine.get(c.id) || c), ...[...mine.values()].filter((c) => !isBuilt(c.id))]; }; // an edited copy keeps the same id, so progress stays attached
export const edited = (id) => isBuilt(id) && S.chs.some((c) => c.id === id && !c.base);
export const putCh = (c) => { S.chs = [...S.chs.filter((x) => x.id !== c.id), { ...c, ts: Date.now() }]; save(true); };
export const challenge = (id) => challenges().find((c) => c.id === id);
export function lead() { const k = E.dayKey(); return challenges().find((c) => { const x = E.chStats(S, c, k); return x.on && !x.complete && !x.over && !x.soon; }) || null; }
export const setCh = (id, v) => { const c = challenge(id); if (!c) return; const { start, ...o } = E.chSet(S, c); S.ch[id] = { ...o, ...v, ts: Date.now() }; save(true); };
export function step(key) { for (const c of challenges()) { const s = E.chSteps(c).find((x) => x.key === key); if (s) return { c, s }; } return null; }
export const on = (f, id) => S[f][id] > 0;
export const flip = (f, id) => { S[f][id] = on(f, id) ? -Date.now() : Date.now(); if (f === 'no') index(); save(); return on(f, id); };
export const goals = () => [...cat.goals.map((g) => ({ ...g, m: [...g.m, ...S.xm.filter((x) => x.g === g.id)] })), ...S.goals.map((g) => ({ ...g, own: true, m: [...g.m, ...S.xm.filter((x) => x.g === g.id)] }))];
export const goal = (id) => goals().find((g) => g.id === id);
export const goalColor = (id) => GC[id] || S.goals.find((g) => g.id === id)?.c || '#8fa3c4';
export const spareColor = () => SPARE[S.goals.length % SPARE.length];
export function index() {
  for (const c of built) if (!S.ch[c.id]) S.ch[c.id] = { on: 1, ts: 1, off: c.off || [] }; // its days off are known to the streak from the start
  items.clear(); trackById.clear(); byGoal = {};
  const all = [...cat.tracks, ...(vault?.tracks || [])]; const groups = {};
  const real = new Set(goals().map((g) => g.id)); for (const a0 of S.added) { const a = real.has(a0.g) ? a0 : { ...a0, g: 'tp', m: 'extra' }; /* its goal was deleted elsewhere: Time Pass keeps it */ const k = a.list ? `x-l-${a.list}` : `x-${a.g}-${a.m}`; (groups[k] ||= { id: k, g: a.g, m: a.m, n: a.list ? a.listName || 'Playlist' : 'Added by you', o: a.list ? 'seq' : 'pool', i: [], own: true }).i.push([a.u, a.t, a.s || 0, a.c || '', a.k, a.id]); }
  for (const t of [...all, ...Object.values(groups)]) { const v = { ...t, i: t.i.filter((x) => !(S.no[x[0]] > 0)) }; if (!v.i.length) continue; trackById.set(t.id, v); (byGoal[t.g] ||= []).push(v); for (const it of v.i) if (!items.has(it[0]) || t.own) items.set(it[0], { it, t: v }); }
}
export const tracksOf = (g) => byGoal[g] || [];
export const track = (id) => trackById.get(id);
export function find(id) {
  const x = items.get(id); if (x) return { id, title: S.prog[id]?.t || x.it[1], secs: E.duration(S, x.it), known: !!(S.prog[id]?.dur || x.it[2]), ch: x.it[3], art: x.it[4] > 0, lab: x.it[4] === 2, /* 2: a problem set, done only when he ticks it */ g: x.t.g, t: x.t, it: x.it };
  if (id.startsWith('ch:')) { const q = step(id); return q && { id, title: q.s.n, secs: q.s.min * 60, known: true, ch: q.s.k === 's' ? 'Say it' : 'Make it', art: true, step: q.s, chal: q.c, g: goal(q.s.g) ? q.s.g : 'career', t: null, it: [id, q.s.n, q.s.min * 60, ''] }; }
  const h = htById?.get(id); if (h) return { id, title: h[1], secs: S.prog[id]?.dur || 0, known: !!S.prog[id]?.dur, ch: h[2], art: false, g: 'tp', t: null, it: [id, h[1], 0, h[2]] };
  return null;
}
let htById = null, htP = null;
export function loadHT() { return (htP ||= getJSON('data/ht.json').then((d) => { ht = d; htById = new Map(d.v.map((v) => [v[0], v])); return d; }).catch((e) => { htP = null; throw e; })); }
export function pool() { // [id, title, by, topics, score, type, dated, words, year, votes, kind]; kind: 0 HackerTube, 1 article, 2 added by him
  if (!ht) return []; const L = ht.v.filter((v) => !(S.no[v[0]] > 0)), have = new Set(ht.v.map((v) => v[0])); const x = []; for (const t of tracksOf('tp')) for (const i of t.i) { if (have.has(i[0]) && !t.own) continue; if (have.has(i[0])) { const k = L.findIndex((v) => v[0] === i[0]); if (k >= 0) L[k] = Object.assign([...L[k]], { 10: 2 }); continue; } have.add(i[0]); x.push([i[0], i[1], i[3] || '', [], t.own ? 30 : 12, -1, 0, t.n.toLowerCase(), 0, 0, t.own ? 2 : 1]); } return [...x, ...L];
}
export const htGet = (id) => htById?.get(id);
const hash = (s) => { let x = 0; for (const c of s) x = (Math.imul(x, 31) + c.codePointAt(0)) >>> 0; return x % 128; };
const shardP = {};
export async function details(id) { const n = hash(id); try { const d = await (shardP[n] ||= getJSON(`data/d/${n}.json`)); return d[id] || null; } catch { delete shardP[n]; return null; } }

// ---------- vault: AES-GCM, key from a password (PBKDF2). Once per device.
export const vaultOpen = () => !!vault;
function readVaultCache() { try { const v = JSON.parse(localStorage.getItem(VKEY)); if (v?.tracks) vault = v; } catch {} }
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export async function unlock(pw) {
  const v = await getJSON('data/vault.json'); const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(pw.trim()), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(v.salt), iterations: v.iter }, k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  let plain; try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(v.iv) }, key, b64(v.ct)); } catch { return false; }
  vault = JSON.parse(new TextDecoder().decode(plain)); try { localStorage.setItem(VKEY, JSON.stringify(vault)); } catch {}
  index(); subs.forEach((f) => f()); return true;
}
export function lock() { flush(); try { localStorage.removeItem(VKEY); } catch {} vault = null; index(); subs.forEach((f) => f()); }

// ---------- sync: one row per signed-in person. Pull, merge, push; if another device got there first, merge again.
export let status = A.user() ? 'busy' : 'off'; let rev = 0, busy = false, dirty = false, tSync = 0, fails = 0; const OWNER = 'zp-owner';
const setStatus = (s) => { if (s !== status) { status = s; dispatchEvent(new CustomEvent('zp-sync')); } };
async function rpc(fn, body) {
  for (let n = 0; ; n++) {
    const t = await A.access(n > 0); if (!t) throw new Error('signed out'); const c = new AbortController(), to = setTimeout(() => c.abort(), 15000);
    try { const r = await fetch(API + fn, { method: 'POST', headers: { apikey: A.PUB, authorization: 'Bearer ' + t, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: c.signal }); if (r.status === 401 && !n) continue; if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(to); }
  }
}
function queueSync() { dirty = true; if (A.user() && !tSync) tSync = setTimeout(() => { tSync = 0; sync(); }, Math.min(300000, 12000 * 2 ** fails)); }
function claim(id) { // a different Google account never inherits this device's progress; the old state is kept aside
  let o = null; try { o = localStorage.getItem(OWNER); } catch {} if (o === id) return; if (o) { try { localStorage.setItem(KEY + '-' + o, JSON.stringify(S)); } catch {} let x = null; try { x = JSON.parse(localStorage.getItem(KEY + '-' + id)); } catch {} S = valid(x) ? normal(x) : def(); for (const k of [KEY + '-backup', KEY + '-backup-day', KEY + '-broken', VKEY, 'zp-draft', 'zp-note', 'zp-clock', 'zp-away']) try { localStorage.removeItem(k); } catch {} vault = null; snapAll(); index(); write(); subs.forEach((f) => f()); } try { localStorage.setItem(OWNER, id); } catch {}
}
const take = (d) => { if (!valid(d)) return; const a = JSON.stringify(S); const m = normal(E.merge(S, normal(d))); if (JSON.stringify(m) !== a) { S = m; snapAll(); index(); subs.forEach((f) => f()); } };
let pulled = null, lastPull = 0; // before a video opens, the newest position from the other device is fetched, but never waited on for long
export const freshen = (ms = 2500) => (!A.user() || Date.now() - lastPull < 15000 || navigator.onLine === false ? Promise.resolve() : Promise.race([(busy || sync(), pulled), new Promise((r) => setTimeout(r, ms))]));
export async function sync() {
  const u = A.user(); if (!u) return setStatus('off'); if (busy) { dirty = true; return; } busy = true; let got; pulled = new Promise((r) => { got = r; }); setStatus('busy'); claim(u.id);
  try {
    const r = await rpc('zeroplus_my_pull', {}); if (A.user()?.id !== u.id) return; rev = r.rev; take(r.data); lastPull = Date.now(); got();
    for (let n = 0; n < 5; n++) { dirty = false; const w = await rpc('zeroplus_my_push', { d: S, base_rev: rev }); if (w.ok) { rev = w.rev; break; } if (n === 4) throw new Error('contended'); rev = w.rev; take(w.data); }
    write(); fails = 0; setStatus('ok');
  } catch { fails = Math.min(5, fails + 1); setStatus(A.user() ? 'fail' : 'out'); dirty = true; } finally { got(); busy = false; if (dirty && A.user()) queueSync(); }
}
export const user = A.user, canSignIn = A.canSignIn, signIn = A.signIn, finishSignIn = A.finish; export async function signOut() { flush(); clearTimeout(tSync); tSync = 0; await A.signOut(); lock(); setStatus('off'); }
