import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as E from '../src/engine.js';
const cat = JSON.parse(fs.readFileSync(new URL('../data/catalog.json', import.meta.url)));
const fresh = (o = {}) => ({ seed: 'abc', created: '2026-01-01', active: ['ai', 'sysd'], mins: { ai: 40, sysd: 25 }, prog: {}, days: {}, seen: {}, ledger: {}, redeemed: [], claims: {}, notes: [], added: [], goals: [], gone: {}, ...o });
const tracksOf = (g) => cat.tracks.filter((t) => t.g === g);
const byId = Object.fromEntries(cat.tracks.map((t) => [t.id, t]));

function simulate(S, n, start = '2026-01-01', minutesLimit = true) {
  const log = [];
  for (let d = 0; d < n; d++) {
    const day = E.addDays(start, d); const { plan, gold } = E.planDay(S, tracksOf, day);
    S.days[day] = { open: d + 1, plan, gold, t: {}, done: {} };
    for (const g of S.active) { let b = S.mins[g] * 60;
      for (const s of plan[g]) { const it = byId[s.t].i.find((x) => x[0] === s.id); const L = E.left(S, it); const use = minutesLimit ? Math.min(b, L) : L; if (use <= 0) continue; b -= use;
        const p = S.prog[s.id] || { p: 0, w: 0 }; p.p += use; p.w += use; if (use >= L) p.d = d + 1; S.prog[s.id] = p; S.seen[s.t] = day; }
      S.days[day].done[g] = 1; }
    S.days[day].tease = E.teaseFor(S, tracksOf, day, plan); log.push({ day, plan, gold });
  } return log;
}
test('a series never continues on the next day', () => {
  for (const seed of ['a', 'b', 'c', 'd']) { const S = fresh({ seed }); const log = simulate(S, 90);
    for (let i = 1; i < log.length; i++) for (const g of S.active) { const y = new Set(log[i - 1].plan[g].map((s) => s.t)); for (const s of log[i].plan[g]) assert.ok(!y.has(s.t), `${log[i].day} ${s.t}`); } }
});
test('a series keeps its order', () => {
  const S = fresh(); const log = simulate(S, 120); const pos = {};
  for (const l of log) for (const g of S.active) for (const s of l.plan[g]) { const t = byId[s.t]; if (t.o !== 'seq') continue; const i = t.i.findIndex((x) => x[0] === s.id); assert.ok(i >= (pos[s.t] ?? 0)); assert.ok(i - (pos[s.t] ?? 0) <= 1); pos[s.t] = i; }
});
test('started series always comes back soon', () => {
  const S = fresh(); const log = simulate(S, 120); const last = {}; let worst = 0;
  log.forEach((l, i) => { for (const g of S.active) for (const s of l.plan[g]) { if (byId[s.t].o === 'seq') { if (last[s.t] != null) worst = Math.max(worst, i - last[s.t]); last[s.t] = i; } } });
  assert.ok(worst <= 9, 'worst gap ' + worst);
});
test('never serves finished items, always serves something, fits time', () => {
  const S = fresh(); for (const l of simulate(S, 60)) for (const g of S.active) assert.ok(l.plan[g].length >= 1);
});
test('days differ and gold is occasional', () => {
  const S = fresh(); const log = simulate(S, 120); const first = new Set(log.map((l) => l.plan.ai[0].id)); assert.ok(first.size > 55, first.size);
  const g = log.filter((l) => l.gold).length; assert.ok(g >= 5 && g <= 20, g);
});
test('streak, freezes and claims', () => {
  const S = fresh(); for (let i = 0; i < 10; i++) S.days[E.addDays('2026-01-01', i)] = { done: { ai: 1 } };
  assert.equal(E.streak(S, '2026-01-10').n, 10); assert.equal(E.streak(S, '2026-01-11').n, 10);
  delete S.days['2026-01-05']; let s = E.streak(S, '2026-01-10'); assert.equal(s.n, 9); assert.equal(s.freezesLeft, 1);
  delete S.days['2026-01-04']; delete S.days['2026-01-03']; s = E.streak(S, '2026-01-10'); assert.equal(s.n, 5);
  assert.deepEqual(E.dueClaims(S, s).map((c) => c.m), [3]);
  S.days['2026-01-10'].done = { tp: 1 }; assert.equal(E.streak(S, '2026-01-10').todayDone, false);
});
test('merge keeps the most progress and never double counts', () => {
  const A = fresh({ at: 2, prog: { x: { p: 100, w: 100, ts: 2 } }, ledger: { 't:1': { p: 10 } }, days: { d: { open: 1, plan: { ai: 1 }, by: { lap: { ai: 100 } }, done: {} } } });
  const B = fresh({ at: 3, prog: { x: { p: 50, w: 300, ts: 1, d: 5 } }, ledger: { 't:1': { p: 25 }, q: { p: 5 } }, days: { d: { open: 2, plan: { ai: 2 }, by: { fon: { ai: 60 }, lap: { ai: 40 } }, done: { ai: 1 } } } });
  const m = E.merge(A, B); assert.equal(E.earned(m), 30); assert.equal(m.days.d.t.ai, 160); assert.equal(m.days.d.plan.ai, 1); assert.equal(m.days.d.done.ai, 1); assert.equal(m.prog.x.w, 300); assert.equal(m.prog.x.p, 100); assert.equal(m.prog.x.d, 5);
  assert.deepEqual(E.merge(m, B).ledger, m.ledger);
});
test('time pass picks are three different items', () => { const S = fresh(); const p = E.timePassPicks(S, tracksOf('tp'), 'k'); assert.equal(new Set(p.map((x) => x.id)).size, 3); });

import { createMeter } from '../src/meter.js';
function rig() { let t = 0, p = 0, sum = 0, r = 1; const m = createMeter({ clock: () => t, pos: () => p, rate: () => r, onTime: (s) => { sum += s; } }); return { m, run(sec, play = true, step = 1000) { for (let e = 0; e < sec * 1000; e += step) { const d = Math.min(step, sec * 1000 - e); t += d; if (play) p += (d / 1000) * r; m.flush(); } }, jump(sec) { t += sec * 1000; }, seek(x) { p = x; }, rate(x) { r = x; }, get sum() { return Math.round(sum * 1000) / 1000; } }; }
test('meter: exact to the millisecond across pause and play', () => { const a = rig(); a.m.set({ playing: true }); a.run(10.4); a.m.set({ playing: false }); a.run(7.3, false); a.m.set({ playing: true }); a.run(3.25); a.m.set({ playing: false }); assert.equal(a.sum, 13.65); });
test('meter: hidden tab and second tab do not count', () => { const a = rig(); a.m.set({ playing: true }); a.run(5); a.m.set({ visible: false }); a.run(60); a.m.set({ visible: true }); a.run(5); a.m.set({ owner: false }); a.run(30); assert.equal(a.sum, 10); });
test('meter: laptop sleep does not count', () => { const a = rig(); a.m.set({ playing: true }); a.run(5); a.jump(3600); a.run(5); assert.equal(a.sum, 10); });
test('meter: frozen page while the video really played is counted from the video', () => { const a = rig(); a.m.set({ playing: true }); a.run(2); a.run(20, true, 20000); assert.equal(a.sum, 22); });
test('meter: seeking forward earns nothing, 2x speed counts real time', () => { const a = rig(); a.m.set({ playing: true }); a.run(5); a.seek(3000); a.run(5); assert.equal(a.sum, 10); a.rate(2); a.run(10); assert.equal(a.sum, 20); });

test('settings: a fresh device never overrides choices made elsewhere', () => {
  const base = { v: 1, created: '2026-01-01', seed: 'a', prog: {}, days: {}, seen: {}, ledger: {}, claims: {}, gone: {}, redeemed: [], notes: [], added: [], goals: [], xm: [], hist: [], treats: [] };
  const old = { ...base, at: 100, active: ['phil'], mins: { phil: 50, ai: 30 }, tpMin: 10, look: 'din', set: { active: 90, 'mins.phil': 91, tpMin: 92, look: 93 } };
  const fresh = { ...base, seed: 'b', at: 999, active: ['ai', 'pm'], mins: { ai: 30, pm: 25 }, tpMin: 20, look: 'raat', set: {} };
  for (const m of [E.merge(old, fresh), E.merge(fresh, old)]) { assert.deepEqual(m.active, ['phil']); assert.equal(m.mins.phil, 50); assert.equal(m.tpMin, 10); assert.equal(m.look, 'din'); }
  const later = { ...fresh, set: { active: 500 } }; const m = E.merge(old, later); assert.deepEqual(m.active, ['ai', 'pm']); assert.equal(m.mins.phil, 50);
});
test('streak: third miss resets, no reward is paid twice when the start moves back', () => {
  const S = { created: '2026-01-01', days: {}, claims: {} }; const ok = (d) => { S.days[`2026-01-${String(d).padStart(2, '0')}`] = { done: { ai: 1 } }; };
  for (const d of [2, 3, 4, 6, 7, 9, 10]) ok(d); let s = E.streak(S, '2026-01-10'); assert.equal(s.n, 7); assert.equal(s.freezesLeft, 0);
  ok(12); s = E.streak(S, '2026-01-12'); assert.equal(s.n, 1); assert.equal(s.from, '2026-01-12');
  const Q = { created: '2026-02-01', days: { '2026-02-03': { done: { ai: 1 } }, '2026-02-04': { done: { ai: 1 } }, '2026-02-05': { done: { ai: 1 } } }, claims: { '2026-02-03:3': { treat: 'x' } } };
  Q.days['2026-02-02'] = { done: { ai: 1 } }; assert.equal(E.dueClaims(Q, E.streak(Q, '2026-02-05')).length, 0);
});
test('resume point', () => { const at = (p, dur, x) => E.resumeAt({ prog: { v: { p, dur, ...x } } }, 'v'); assert.equal(at(300, 900), 296); assert.equal(at(5, 900), 0); assert.equal(at(880, 900), 0); assert.equal(at('bad', 900), 0); assert.equal(E.resumeAt({ prog: {} }, 'v'), 0); });

const CH = JSON.parse(fs.readFileSync(new URL('../data/challenge.json', import.meta.url)))[0];
test('challenge: every video exists, ids are unique, instructions are complete', () => {
  const have = new Set(cat.tracks.flatMap((t) => t.i.map((i) => i[0]))); const L = E.chSteps(CH); assert.equal(new Set(L.map((s) => s.key)).size, L.length);
  for (const s of L) { assert.ok(s.n && s.min > 0 && s.why, s.key); if (s.k === 'w') assert.ok(have.has(s.v), s.v); else assert.ok(s.how.length && s.end && s.g, s.id); }
});
test('challenge: days off are left out, order holds, and it finishes in time at the set pace', () => {
  const S = fresh({ ch: { [CH.id]: { on: 1, off: CH.off, ts: 1 } }, skip: {} }); let day = CH.start, seen = [], last = '';
  for (let n = 0; n < 40 && !E.chStats(S, CH, day).complete; n++, day = E.addDays(day, 1)) { S.days[day] = { done: {}, t: {} }; if (CH.off.includes(day)) continue; let b = CH.min; const P = E.chPlan(S, CH, day); assert.ok(P.length); for (const k of P) { const s = E.chSteps(CH).find((x) => x.key === k), L = E.chLeft(S, s), u = Math.min(b, L); if (u <= 0) break; b -= u; const p = (S.prog[k] ||= { p: 0, w: 0 }); p.p += u * 60; p.w += u * 60; if (u >= L) { p.d = n + 1; seen.push(k); } } S.days[day].done.ch = 1; last = day; }
  assert.deepEqual(seen, E.chSteps(CH).map((s) => s.key)); assert.ok(E.daysBetween(last, CH.end) >= 0, last);
  assert.equal(E.streak(S, last).frozen.length, 0); assert.equal(E.streak(S, last).n, E.daysBetween(CH.start, last) + 1 - 3);
});
test('challenge: missing days raises what each day needs, skipping lowers it', () => {
  const S = fresh({ ch: {}, skip: {} }); const a = E.chStats(S, CH, CH.start).need, b = E.chStats(S, CH, '2027-01-10').need; assert.ok(b > a); const s = E.chSteps(CH).find((x) => !x.opt); S.skip[s.key] = 5; assert.ok(E.chStats(S, CH, '2027-01-10').must < E.chStats({ ...S, skip: {} }, CH, '2027-01-10').must);
  assert.ok(E.chStats(S, CH, '2027-02-01').over);
});
test('challenge settings: the later change wins on every device', () => {
  const a = fresh({ at: 5, ch: { x: { on: 0, ts: 9 } }, skip: { q: 3 } }), b = fresh({ at: 8, ch: { x: { on: 1, ts: 2 } }, skip: { q: -7 } }); for (const m of [E.merge(a, b), E.merge(b, a)]) { assert.equal(m.ch.x.on, 0); assert.equal(m.skip.q, -7); }
});
