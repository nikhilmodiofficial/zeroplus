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
// where to pick a video up: a few seconds before the last saved spot, or the start once it was all but finished
export const resumeAt = (S, id) => { const p = S.prog[id]; const at = Number(p?.p) || 0; return at > 10 && !(p.dur && at > p.dur * 0.93) ? Math.max(0, at - 4) : 0; };
export const isPartial = (S, id) => !isDone(S, id) && (S.prog[id]?.w || 0) > 45;
export const duration = (S, it) => S.prog[it[0]]?.dur || it[2] || 900;
export const left = (S, it) => {
  const p = S.prog[it[0]]; const d = duration(S, it);
  return Math.max(60, d - (p?.p || 0));
};

// last day a track was actually put in front of the person or watched
export function trackLast(S, id) { return S.seen[id] || null; }

export function trackStats(S, t) {
  let done = 0, dead = 0; for (const it of t.i) if (S.prog[it[0]]?.dead) dead++; else if (isDone(S, it[0])) done++; // a removed video is neither learned nor waiting
  return { done, total: t.i.length - dead, started: done > 0 || t.i.some((it) => isPartial(S, it[0])) };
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
export function streak(S, today) { // walked forward: a third miss in a month ends the run, a freeze is only spent while there is a run to save
  let n = 0, from = null, frozen = []; const used = {}; const off = restDays(S); const first = Object.keys(S.days).filter((k) => dayOk(S.days[k]) && daysBetween(k, today) >= 0).sort()[0];
  for (let k = first; k && daysBetween(k, today) >= 0; k = addDays(k, 1)) {
    if (dayOk(S.days[k])) { n++; from ||= k; continue; } if (k === today || !n || off.has(k)) continue;
    const m = k.slice(0, 7); if ((used[m] || 0) < FREEZES_PER_MONTH) { used[m] = (used[m] || 0) + 1; frozen.push(k); } else { n = 0; from = null; frozen = []; }
  }
  return { n, from, frozen, freezesLeft: FREEZES_PER_MONTH - (used[today.slice(0, 7)] || 0), todayDone: dayOk(S.days[today]) };
}
export function dueClaims(S, st) {
  if (!st.from) return [];
  const list = [...MILESTONES]; for (let x = 60; x <= st.n; x += 30) list.push(x);
  const had = (m) => Object.keys(S.claims).some((k) => { const [f, x] = k.split(':'); return +x === m && f >= st.from; }); // the start can move back when another device syncs: never pay twice
  return list.filter((m) => st.n >= m && !had(m)).map((m) => ({ key: `${st.from}:${m}`, m }));
}

// ---------- points: a ledger keyed by reason, so sync can merge without double counting
export const earned = (S) => Object.values(S.ledger).reduce((a, x) => a + x.p, 0);
export const spent = (S) => S.redeemed.reduce((a, x) => a + x.cost, 0);
export const balance = (S) => earned(S) - spent(S);
export function mystery(r) { return weighted([[8, 34], [12, 26], [20, 20], [35, 12], [60, 6], [120, 2]], (x) => x[1], r)[0]; }

// ---------- time is kept per device, so a phone and a laptop add up instead of overwriting each other
export function mergeBy(a = {}, b = {}) { const o = {}; for (const d of new Set([...Object.keys(a), ...Object.keys(b)])) { o[d] = { ...a[d] }; for (const g in b[d] || {}) o[d][g] = Math.max(o[d][g] || 0, b[d][g]); } return o; }
export function sumBy(by = {}) { const t = {}; for (const d in by) for (const g in by[d]) t[g] = (t[g] || 0) + by[d][g]; return t; }

// ---------- challenge: an ordered list of steps with an end date
export const chKey = (c, s) => (s.k === 'w' ? s.v : `ch:${c.id}:${s.id}`);
export const restDays = (S) => new Set(Object.values(S.ch || {}).flatMap((c) => c?.off || [])); // planned days off neither break a streak nor cost a freeze
export function chSet(S, c) { const o = S.ch?.[c.id] || {}; return { on: o.on ?? 1, end: o.end || c.end, off: o.off || c.off || [], min: o.min || c.min || 60, start: c.start }; }
export const chSteps = (c) => c.ph.flatMap((p) => p.s.map((s) => ({ ...s, ph: p.id, key: chKey(c, s) })));
export const chLeft = (S, s) => { const p = S.prog[s.key]; if (p?.d || p?.dead) return 0; const got = s.k === 'w' ? Math.max(p?.p || 0, 0) : p?.w || 0; return Math.max(5, Math.round(s.min - got / 60)); };
const skipped = (S, s) => S.skip?.[s.key] > 0;
export function chStats(S, c, today) {
  const o = chSet(S, c), L = chSteps(c), live = L.filter((s) => !skipped(S, s)); const open = live.filter((s) => chLeft(S, s) > 0); const mins = (x) => x.reduce((a, s) => a + chLeft(S, s), 0);
  const from = daysBetween(today, o.start) > 0 ? o.start : today; let days = 0, all = 0; for (let k = from; daysBetween(k, o.end) >= 0 && all < 400; k = addDays(k, 1), all++) if (!o.off.includes(k) && !(k === today && S.days[today]?.done?.ch)) days++;
  const must = mins(open.filter((s) => !s.opt)), extra = mins(open.filter((s) => s.opt)); const togo = Math.max(0, daysBetween(today, o.end)); const over = daysBetween(o.end, today) > 0;
  return { ...o, total: live.length, done: live.length - open.length, open, must, extra, left: must + extra, days, togo, over, complete: !open.length, offToday: o.off.includes(today), soon: daysBetween(today, o.start) > 0, need: Math.ceil(must / Math.max(1, days)), needAll: Math.ceil((must + extra) / Math.max(1, days)) };
}
// today's share: the next steps in order, up to the daily minutes. Order never changes.
export function chPlan(S, c, today, used = 0) {
  const o = chSet(S, c); let left = Math.max(0, o.min - used); const out = []; for (const s of chSteps(c)) { if (skipped(S, s) || !chLeft(S, s)) continue; if (out.length && left < Math.min(12, chLeft(S, s) * 0.5)) break; out.push(s.key); left -= chLeft(S, s); if (left <= 0) break; } return out;
}

export const SETTINGS = ['active', 'tpMin', 'look', 'treats'];
// ---------- merge two devices
export function merge(a, b) {
  if (!a) return b; if (!b) return a;
  const newer = (a.at || 0) >= (b.at || 0) ? a : b, older = newer === a ? b : a; const o = { ...older, ...newer };
  o.prog = { ...older.prog };
  for (const [k, v] of Object.entries(newer.prog)) {
    const p = o.prog[k]; if (!p) { o.prog[k] = v; continue; }
    const late = (v.ts || 0) >= (p.ts || 0) ? v : p;
    o.prog[k] = { ...p, ...v, p: late.p, ts: late.ts, w: Math.max(p.w || 0, v.w || 0) }; const far = Math.max(p.far || 0, v.far || 0); if (far) o.prog[k].far = far;
    const d = late.d === 0 ? 0 : p.d || v.d; if (d) o.prog[k].d = d; else delete o.prog[k].d;
  }
  o.days = { ...older.days };
  for (const [k, v] of Object.entries(newer.days)) {
    const p = o.days[k]; if (!p) { o.days[k] = v; continue; }
    const first = (p.open || Infinity) <= (v.open || Infinity) ? p : v; const by = mergeBy(p.by, v.by); const t = sumBy(by);
    o.days[k] = { ...p, ...v, plan: first.plan, gold: first.gold, tease: first.tease, chp: first.chp || p.chp || v.chp, open: first.open, by, t, done: { ...v.done, ...p.done }, box: { ...p.box, ...v.box } };
  }
  o.seen = { ...older.seen }; for (const k in newer.seen) if (!o.seen[k] || o.seen[k] < newer.seen[k]) o.seen[k] = newer.seen[k];
  o.ledger = { ...older.ledger }; for (const k in newer.ledger) if (!o.ledger[k] || o.ledger[k].p < newer.ledger[k].p) o.ledger[k] = newer.ledger[k];
  // on/off flags carry the time they changed: +ts is on, -ts is off, the latest change wins
  for (const f of ['likes', 'later', 'no', 'skip']) { const m = { ...(older[f] || {}) }; for (const [k, v] of Object.entries(newer[f] || {})) if (!m[k] || Math.abs(v) >= Math.abs(m[k])) m[k] = v; o[f] = m; }
  o.claims = { ...older.claims }; for (const [k, v] of Object.entries(newer.claims)) { const u = v.used || o.claims[k]?.used; o.claims[k] = u ? { ...v, used: u } : v; }
  o.hist = [...new Set([...(newer.hist || []), ...(older.hist || [])])].slice(0, 200);
  // each setting carries the time it was changed, so a fresh phone or a busy tab can never overwrite choices made elsewhere
  const x = newer.set || {}, y = older.set || {}; const pick = (f) => ((y[f] || 0) > (x[f] || 0) ? older : newer); for (const f of SETTINGS) o[f] = pick(f)[f]; o.mins = {}; for (const g of new Set([...Object.keys(older.mins || {}), ...Object.keys(newer.mins || {})])) o.mins[g] = pick('mins.' + g).mins?.[g] ?? newer.mins?.[g] ?? older.mins?.[g];
  o.set = { ...y }; for (const f in x) o.set[f] = Math.max(o.set[f] || 0, x[f]);
  o.ch = { ...older.ch }; for (const [k, v] of Object.entries(newer.ch || {})) if (!o.ch[k] || (v.ts || 0) >= (o.ch[k].ts || 0)) o.ch[k] = v;
  o.gone = { ...older.gone, ...newer.gone };
  { const m = new Map(); for (const c of [...(older.chs || []), ...(newer.chs || [])]) if (!o.gone[c.id] && (!m.has(c.id) || (c.ts || 0) >= (m.get(c.id).ts || 0))) m.set(c.id, c); o.chs = [...m.values()]; } // the latest edit of a challenge wins, whichever device made it
  for (const f of ['redeemed', 'notes', 'added', 'goals', 'xm']) {
    const m = new Map(); for (const x of [...(older[f] || []), ...(newer[f] || [])]) if (!o.gone[x.id] && !((m.get(x.id)?.e || 0) > (x.e || 0))) m.set(x.id, x); o[f] = [...m.values()];
  }
  o.created = a.created < b.created ? a.created : b.created; o.seed = a.created < b.created || (a.created === b.created && a.seed < b.seed) ? a.seed : b.seed;
  return o;
}
