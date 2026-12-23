// Small motion helpers. Every one of them has a still version for reduced motion.
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const $ = (q, r = document) => r.querySelector(q); export const $$ = (q, r = document) => [...r.querySelectorAll(q)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function countUp(el, to, ms = 900) {
  const from = Number(el.dataset.v || 0); el.dataset.v = to; if (calm() || from === to) { el.textContent = to.toLocaleString('en-IN'); return; }
  const t0 = performance.now(); const f = (t) => { if (Number(el.dataset.v) !== to || !el.isConnected) return; const k = Math.min(1, (t - t0) / ms); el.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 4)).toLocaleString('en-IN'); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f);
}
export function flap(el, n) {
  const s = String(n); if (el.dataset.s === s) return; const old = el.dataset.s || s.replace(/./g, '0'); el.dataset.s = s;
  el.innerHTML = [...s].map((c) => `<span class="flap"><span>${c}</span></span>`).join('');
  if (calm()) return; [...el.children].forEach((x, i) => { if (old[i] !== s[i] || old.length !== s.length) x.firstChild.animate([{ transform: 'rotateX(-92deg)' }, { transform: 'rotateX(14deg)', offset: 0.7 }, { transform: 'none' }], { duration: 460, delay: i * 90, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' }); });
}
export function burst(x, y, colors, n = 46) {
  if (calm()) return; const c = document.createElement('canvas'); c.className = 'burst'; c.width = innerWidth; c.height = innerHeight; (document.querySelector('dialog[open]') || document.body).append(c); const g = c.getContext('2d');
  const P = Array.from({ length: n }, () => { const a = Math.random() * 6.283, v = 5 + Math.random() * 11; return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 5, r: 3 + Math.random() * 6, c: colors[Math.floor(Math.random() * colors.length)], s: Math.random() * 6 }; });
  const t0 = performance.now(); const f = (t) => { const k = (t - t0) / 1300; g.clearRect(0, 0, c.width, c.height); if (k >= 1) { c.remove(); return; } g.globalAlpha = 1 - k ** 3; for (const p of P) { p.vy += 0.42; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.r * (1 - k * 0.5), 0, 7); g.fill(); } requestAnimationFrame(f); }; requestAnimationFrame(f);
}
export function cover(x, y, color) {
  const v = $('#cover'); v.style.background = color; v.style.setProperty('--x', x + 'px'); v.style.setProperty('--y', y + 'px'); v.hidden = false; const R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  if (calm()) return { in: Promise.resolve(), out() { v.hidden = true; } };
  const at = (r) => `circle(${r}px at ${x}px ${y}px)`; const a = v.animate([{ clipPath: at(0) }, { clipPath: at(R) }], { duration: 620, easing: 'cubic-bezier(.7,0,.6,1)', fill: 'forwards' });
  return { in: Promise.race([a.finished, new Promise((r) => setTimeout(r, 900))]), out() { const b = v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, fill: 'forwards' }); const end = () => { v.hidden = true; a.cancel(); b.cancel(); }; b.onfinish = end; setTimeout(end, 700); } };
}
export function magnetic(el) { if (calm() || !matchMedia('(hover:hover)').matches) return; el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); el.style.translate = `${(e.clientX - r.left - r.width / 2) * 0.16}px ${(e.clientY - r.top - r.height / 2) * 0.26}px`; }); el.addEventListener('pointerleave', () => { el.style.translate = ''; }); }
export function tilt(e) { const c = e.target.closest?.('[data-tilt]'); if (!c || calm()) return; const r = c.getBoundingClientRect(); c.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -7}deg`); c.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 9}deg`); }
export function hold(el, ms, done) {
  let t = 0; const start = (e) => { if (el.disabled || (e.button > 0)) return; el.classList.add('holding'); clearTimeout(t); t = setTimeout(() => { stop(); done(el); }, ms); }; const stop = () => { clearTimeout(t); el.classList.remove('holding'); };
  el.style.setProperty('--hold', ms + 'ms'); el.addEventListener('pointerdown', start); for (const n of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) el.addEventListener(n, stop);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (!e.repeat) start({ button: 0 }); } }); el.addEventListener('keyup', stop);
  // screen readers fire a bare click with no pointer: treat it as confirmed
  el.addEventListener('click', (e) => { if (e.detail === 0 && e.isTrusted && !e.pointerType) done(el); });
}
let tToast = 0;
export function toast(msg, act) { const t = $('#toast'); clearTimeout(tToast); t.innerHTML = `<span>${esc(msg)}</span>${act ? `<button class="link" data-act="${act[1]}" data-id="${esc(act[2] || '')}">${esc(act[0])}</button>` : ''}`; t.classList.add('on'); tToast = setTimeout(() => t.classList.remove('on'), act ? 7000 : 4200); }
export const fmt = (s) => { s = Math.round(s); if (!s) return ''; const m = Math.round(s / 60); return m < 1 ? 'under 1 min' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
export const clock = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600); return `${h ? h + ':' : ''}${String(Math.floor(s / 60) % 60).padStart(h ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`; };
