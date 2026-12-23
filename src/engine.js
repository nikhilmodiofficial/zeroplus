// ZeroPlus engine: pure functions, no DOM. Decides what is served each day.
// Rule from the owner: a series keeps its order and its progress, but the next part
// never turns up the very next day. It always comes back within MAX_GAP days.

export const MAX_GAP = 5;
export const FREEZES_PER_MONTH = 2;
export const MILESTONES = [3, 7, 15, 30];
const ROLL_HOUR = 4; // a "day" ends at 4 am, so late nights still count

export function dayKey(ts = Date.now()) {
  const d = new Date(ts - ROLL_HOUR * 3600e3);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const toUTC = (k) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const addDays = (k, n) => new Date(toUTC(k) + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 864e5);

export function rng(seed) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
    const t = (h ^= h >>> 16) >>> 0; return t / 4294967296;
  };
}
export function weighted(list, w, r) {
  const total = list.reduce((s, x) => s + w(x), 0);
  if (!(total > 0)) return list[Math.floor(r() * list.length)];
  let x = r() * total;
  for (const it of list) { x -= w(it); if (x <= 0) return it; }
  return list[list.length - 1];
}

export const isDone = (S, id) => !!S.prog[id]?.d || !!S.prog[id]?.dead;
export const isPartial = (S, id) => !isDone(S, id) && (S.prog[id]?.w || 0) > 45;
export const duration = (S, it) => S.prog[it[0]]?.dur || it[2] || 900;
export const left = (S, it) => {
  const p = S.prog[it[0]]; const d = duration(S, it);
  return Math.max(60, d - (p?.p || 0));
};

// last day a track was actually put in front of the person or watched
export function trackLast(S, id) { return S.seen[id] || null; }

export function trackStats(S, t) {
  let done = 0; for (const it of t.i) if (isDone(S, it[0])) done++;
  return { done, total: t.i.length, started: done > 0 || t.i.some((it) => isPartial(S, it[0])) };
}

export function nextItem(S, t, r, avoid = new Set()) {
  if (t.o === 'seq') { const n = t.i.find((it) => !isDone(S, it[0])); return n && !avoid.has(n[0]) ? n : null; }
  const open = t.i.filter((it) => !isDone(S, it[0]) && !avoid.has(it[0]));
  if (!open.length) return null;
  const part = open.filter((it) => isPartial(S, it[0]));
  if (part.length && r() < 0.7) return part[0];
  // earlier items in a pool are the better ones, so lean to them without being predictable
  return weighted(open.map((it, i) => ({ it, w: 1 / Math.sqrt(1 + i / 4) })), (x) => x.w, r).it;
}

export function pickFor(S, tracks, day, minutes, r, opt = {}) {
  const avoid = new Set(opt.avoid || []); const out = []; const usedTracks = new Set(opt.avoidTracks || []);
  const live = tracks.filter((t) => t.i.some((it) => !isDone(S, it[0]) && !avoid.has(it[0])));
  const openSeq = live.filter((t) => t.o === 'seq' && trackStats(S, t).started).length;
  let budget = minutes * 60;
  const yMini = opt.yesterdayMini;
  for (let n = 0; n < 3 && budget > (n ? 360 : 0); n++) {
    let c = live.filter((t) => !usedTracks.has(t.id));
    const fresh = c.filter((t) => { const l = trackLast(S, t.id); return !opt.rest?.has(t.id) && (!l || daysBetween(l, day) >= 2); });
    if (fresh.length) c = fresh; // yesterday's series rests today
    else if (n || opt.extra) break;
    if (!c.length) break;
    const due = c.filter((t) => trackStats(S, t).started && trackLast(S, t.id) && daysBetween(trackLast(S, t.id), day) >= MAX_GAP && t.o === 'seq');
    const from = due.length ? due : c;
    let slot = null; const tries = new Set();
    while (!slot && tries.size < from.length) {
      const rest = from.filter((t) => !tries.has(t.id));
      const t = weighted(rest, (t) => {
        const s = trackStats(S, t); let w = 1;
        if (t.o === 'seq') w = s.started ? 3 : openSeq >= 3 ? 0.12 : 1.5; else w = t.id.includes('articles') ? 0.7 : t.id.includes('hackernewsfav') ? 0.3 : 1.2; // own playlists first
        if (t.m === yMini) w *= 0.5;
        return w;
      }, r);
      tries.add(t.id);
      const it = nextItem(S, t, r, avoid);
      if (!it) continue;
      if (n && left(S, it) > budget * 1.6 && tries.size < from.length) continue;
      slot = { t: t.id, id: it[0] };
      usedTracks.add(t.id); avoid.add(it[0]); budget -= Math.min(left(S, it), budget);
    }
    if (!slot) break;
    out.push(slot);
  }
  return out;
}

export function planDay(S, tracksOf, day) {
  const r = rng(`${S.seed}|${day}`);
  const y = S.days[addDays(day, -1)];
  const plan = {};
  for (const g of S.active) {
    const yt = y?.plan?.[g]?.[0]?.t; const ts = tracksOf(g);
    const pin = y?.tease && y.tease.g === g && !isDone(S, y.tease.id) && ts.find((t) => t.id === y.tease.t) ? y.tease : null;
    const opt = { yesterdayMini: ts.find((t) => t.id === yt)?.m, rest: new Set((y?.plan?.[g] || []).map((s) => s.t)) };
    if (pin) {
      const it = ts.find((t) => t.id === pin.t).i.find((x) => x[0] === pin.id);
      const restMin = (S.mins[g] * 60 - left(S, it)) / 60;
      plan[g] = [{ t: pin.t, id: pin.id }];
      if (restMin > 6) plan[g].push(...pickFor(S, ts, day, restMin, r, { ...opt, extra: true, avoid: [pin.id], avoidTracks: [pin.t] }).slice(0, 2));
    } else plan[g] = pickFor(S, ts, day, S.mins[g], r, opt);
  }
  const recentGold = Object.entries(S.days).some(([k, d]) => d.gold && daysBetween(k, day) < 6 && k !== day);
  const firstEver = !Object.values(S.days).some((d) => d.open); return { plan, gold: firstEver || (!recentGold && r() < 0.16) };
}

// tomorrow's hint: something from a track that is not being served today
export function teaseFor(S, tracksOf, day, plan) {
  const r = rng(`${S.seed}|tease|${day}`); const g = S.active[Math.floor(r() * S.active.length)];
  if (!g) return null;
  const today = new Set((plan[g] || []).map((s) => s.t));
  const c = tracksOf(g).filter((t) => !today.has(t.id) && !(S.seen[t.id] && daysBetween(S.seen[t.id], day) < 1));
  while (c.length) { const t = c.splice(Math.floor(r() * c.length), 1)[0]; const it = nextItem(S, t, r); if (it) return { g, t: t.id, id: it[0] }; }
  return null;
}

export function timePassPicks(S, tracks, salt, n = 3) {
  const r = rng(`${S.seed}|tp|${salt}`); const out = []; const seen = new Set();
  const big = tracks.filter((t) => t.i.length);
  for (let k = 0; k < 40 && out.length < n; k++) {
    const t = weighted(big, (t) => (t.id.includes('articles') ? 1 : t.id.startsWith('tp-ht') ? 4 : 2), r);
    const it = nextItem(S, t, r, seen);
    if (it && !seen.has(it[0])) { seen.add(it[0]); out.push({ t: t.id, id: it[0] }); }
  }
  return out;
}

// ---------- streak: derived from days, so it can never drift
export const dayOk = (d) => !!d && Object.keys(d.done || {}).some((g) => g !== 'tp');
export function streak(S, today) {
  const start = S.created; let n = 0, k = today, from = null; const frozen = []; const used = {};
  let pending = [];
  if (!dayOk(S.days[k])) k = addDays(k, -1);
  while (daysBetween(start, k) >= 0) {
    if (dayOk(S.days[k])) { n++; from = k; frozen.push(...pending); pending = []; }
    else {
      const m = k.slice(0, 7); used[m] = (used[m] || 0) + 1;
      if (used[m] > FREEZES_PER_MONTH) break;
      pending.push(k);
    }
    k = addDays(k, -1);
  }
  const mUsed = frozen.filter((f) => f.slice(0, 7) === today.slice(0, 7)).length;
  return { n, from, frozen, freezesLeft: FREEZES_PER_MONTH - mUsed, todayDone: dayOk(S.days[today]) };
}
export function dueClaims(S, st) {
  if (!st.from) return [];
  const list = [...MILESTONES]; for (let x = 60; x <= st.n; x += 30) list.push(x);
  return list.filter((m) => st.n >= m && !S.claims[`${st.from}:${m}`]).map((m) => ({ key: `${st.from}:${m}`, m }));
}

// ---------- points: a ledger keyed by reason, so sync can merge without double counting
export const earned = (S) => Object.values(S.ledger).reduce((a, x) => a + x.p, 0);
export const spent = (S) => S.redeemed.reduce((a, x) => a + x.cost, 0);
export const balance = (S) => earned(S) - spent(S);
export function mystery(r) { return weighted([[8, 34], [12, 26], [20, 20], [35, 12], [60, 6], [120, 2]], (x) => x[1], r)[0]; }

// ---------- time is kept per device, so a phone and a laptop add up instead of overwriting each other
export function mergeBy(a = {}, b = {}) { const o = {}; for (const d of new Set([...Object.keys(a), ...Object.keys(b)])) { o[d] = { ...a[d] }; for (const g in b[d] || {}) o[d][g] = Math.max(o[d][g] || 0, b[d][g]); } return o; }
export function sumBy(by = {}) { const t = {}; for (const d in by) for (const g in by[d]) t[g] = (t[g] || 0) + by[d][g]; return t; }

// ---------- merge two devices
export function merge(a, b) {
  if (!a) return b; if (!b) return a;
  const newer = (a.at || 0) >= (b.at || 0) ? a : b, older = newer === a ? b : a; const o = { ...older, ...newer };
  o.prog = { ...older.prog };
  for (const [k, v] of Object.entries(newer.prog)) {
    const p = o.prog[k]; if (!p) { o.prog[k] = v; continue; }
    const late = (v.ts || 0) >= (p.ts || 0) ? v : p;
    o.prog[k] = { ...p, ...v, p: late.p, ts: late.ts, w: Math.max(p.w || 0, v.w || 0) };
    const d = late.d === 0 ? 0 : p.d || v.d; if (d) o.prog[k].d = d; else delete o.prog[k].d;
  }
  o.days = { ...older.days };
  for (const [k, v] of Object.entries(newer.days)) {
    const p = o.days[k]; if (!p) { o.days[k] = v; continue; }
    const first = (p.open || Infinity) <= (v.open || Infinity) ? p : v; const by = mergeBy(p.by, v.by); const t = sumBy(by);
    o.days[k] = { ...p, ...v, plan: first.plan, gold: first.gold, tease: first.tease, open: first.open, by, t, done: { ...v.done, ...p.done }, box: { ...p.box, ...v.box } };
  }
  o.seen = { ...older.seen }; for (const k in newer.seen) if (!o.seen[k] || o.seen[k] < newer.seen[k]) o.seen[k] = newer.seen[k];
  o.ledger = { ...older.ledger }; for (const k in newer.ledger) if (!o.ledger[k] || o.ledger[k].p < newer.ledger[k].p) o.ledger[k] = newer.ledger[k];
  // on/off flags carry the time they changed: +ts is on, -ts is off, the latest change wins
  for (const f of ['likes', 'later', 'no']) { const m = { ...(older[f] || {}) }; for (const [k, v] of Object.entries(newer[f] || {})) if (!m[k] || Math.abs(v) >= Math.abs(m[k])) m[k] = v; o[f] = m; }
  o.claims = { ...older.claims, ...newer.claims }; o.gone = { ...older.gone, ...newer.gone };
  for (const f of ['redeemed', 'notes', 'added', 'goals', 'xm']) {
    const m = new Map(); for (const x of [...(older[f] || []), ...(newer[f] || [])]) if (!o.gone[x.id]) m.set(x.id, x); o[f] = [...m.values()];
  }
  o.created = a.created < b.created ? a.created : b.created; o.seed = a.created < b.created || (a.created === b.created && a.seed < b.seed) ? a.seed : b.seed;
  return o;
}
