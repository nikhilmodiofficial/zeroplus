// A goal drawn as a zero: one mark per real video or article. A dot is waiting, a plus is learned. Order runs clockwise from the top.
import { calm } from './fx.js';
export function layoutDots(n, ro, ri) {
  if (!n) return { P: [], s: 0 }; let s = Math.sqrt((Math.PI * (ro * ro - ri * ri)) / n); const rows = Math.max(1, Math.round((ro - ri) / s)); const dr = (ro - ri) / rows; const R = Array.from({ length: rows }, (_, i) => ri + dr * (i + 0.5)); const sum = R.reduce((a, b) => a + b, 0); let left = n; const C = R.map((r, i) => { const c = i === rows - 1 ? left : Math.min(left, Math.round((n * r) / sum)); left -= c; return c; });
  const P = []; C.forEach((c, i) => { for (let j = 0; j < c; j++) { const a = ((j + (i % 2 ? 0.5 : 0.02)) / c) * Math.PI * 2; P.push({ a, x: Math.sin(a) * R[i], y: -Math.cos(a) * R[i] }); } }); P.sort((p, q) => p.a - q.a); return { P, s: Math.min(dr, (2 * Math.PI * (sum / rows) * rows) / n, ro * 0.16) };
}
export const mix = (a, b, k) => { const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)); if (!/^#\w{6}$/.test(a)) a = '#44506a'; const A = h(a), B = h(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * k))})`; };
export function zeroMap(cv, items, color, { pick, over, pop = -1 } = {}) { // items: [{id, v}] where v is 0 waiting, 0..1 started, 1 learned
  const g = cv.getContext('2d'); let L, W = 0, raf = 0, m = null, k = 0, hot = -1, sec = null, t0 = performance.now(), intro = calm() ? 1 : 0; let ink, dim;
  const read = () => { dim = mix(getComputedStyle(cv).getPropertyValue('--dot').trim(), color, 0.38); ink = getComputedStyle(cv).color; };
  const size = () => { const r = cv.clientWidth; if (!r) return; const d = Math.min(devicePixelRatio || 1, 2); cv.width = cv.height = r * d; g.setTransform(d, 0, 0, d, (r * d) / 2, (r * d) / 2); W = r; L = layoutDots(items.length, r * 0.485, r * 0.335); read(); wake(); };
  const mark = (x, y, r, v) => { if (v >= 1) { const w = r * 0.62; g.fillRect(x - r, y - w / 2, r * 2, w); g.fillRect(x - w / 2, y - r, w, r * 2); } else { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } };
  function frame(t) {
    raf = 0; if (!cv.isConnected || !L) return; const el = (t - t0) / 1000; intro = calm() ? 1 : Math.min(1.35, el / 0.9); const target = m ? 1 : 0; k += (target - k) * 0.16; g.clearRect(-W, -W, W * 2, W * 2); const R = W * 0.085, base = Math.max(0.9, L.s * 0.24); let bh = -1, bd = 1e9;
    for (let i = 0; i < L.P.length; i++) {
      const p = L.P[i], it = items[i]; const e = Math.max(0, Math.min(1, (intro - (p.a / 6.283) * 0.55) / 0.4)); if (e <= 0) continue; const ease = 1 - (1 - e) ** 3; let x = p.x * (0.8 + 0.2 * ease), y = p.y * (0.8 + 0.2 * ease), z = ease; let v = it.v;
      if (m) { const dx = p.x - m.x, dy = p.y - m.y, d2 = dx * dx + dy * dy; if (d2 < bd) { bd = d2; bh = i; } const f = Math.exp(-d2 / (R * R)) * k; if (f > 0.01) { const d = Math.sqrt(d2) + 0.01; x += (dx / d) * f * L.s * 0.5; y += (dy / d) * f * L.s * 0.5; z *= 1 + f * 0.9; } }
      const on = v >= 1, inSec = !sec || (i >= sec[0] && i < sec[1]); g.globalAlpha = (inSec ? 1 : 0.22) * ease; g.fillStyle = it.c ? (on ? it.c : it.d) : on || v > 0 ? color : dim; let r = base * z * (on ? 1.75 : v > 0 ? 1.3 : 1); if (sec && inSec && !on) g.fillStyle = color; if (i === pop && !calm()) { const q = Math.max(0, Math.min(1, (el - 0.9) / 0.7)); r *= 1 + (1 - q) ** 2 * 7 * (el > 0.9 ? 1 : 0); if (el < 0.9) { v = 0; g.fillStyle = dim; r = base; } } if (i === hot && m) { g.fillStyle = ink; r *= 1.25; } mark(x, y, Math.min(r, L.s * (i === pop ? 6 : 0.75)), v);
    }
    g.globalAlpha = 1; if (m && bd > L.s * L.s * 2.2) bh = -1; if (bh !== hot) { hot = bh; over?.(hot < 0 ? null : items[hot]); cv.style.cursor = hot >= 0 && pick ? 'pointer' : ''; } if (intro < 1.35 && !calm() || Math.abs(target - k) > 0.01 || (pop >= 0 && el < 1.8 && !calm())) wake();
  }
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }
  cv.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); m = { x: ((e.clientX - r.left) / r.width - 0.5) * W, y: ((e.clientY - r.top) / r.height - 0.5) * W }; wake(); }); cv.addEventListener('pointerleave', () => { m = null; hot = -1; over?.(null); wake(); }); if (pick) cv.addEventListener('click', () => hot >= 0 && pick(items[hot]));
  const ro = new ResizeObserver(size); ro.observe(cv); return { focus(s) { sec = s; wake(); }, redraw() { read(); wake(); } };
}
