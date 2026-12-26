// Transcripts: reading pasted text or subtitle files, following the video, and highlights that become notes.
// The text is brought in by the owner and kept on his devices only: IndexedDB here, his own private row when signed in.

const STAMP = /^(?:(\d{1,2}):)?(\d{1,3}):(\d{2})(?:[.,]\d{1,3})?/;
const SPOKEN = /^(?:\d+\s*(?:hours?|minutes?|seconds?)(?:,\s*|\s+)?)+/i; // YouTube adds "1 minute, 5 seconds" for screen readers
const secs = (m) => (Number(m[1] || 0) * 3600) + Number(m[2]) * 60 + Number(m[3]);
const unspoken = (t, at) => { const m = t.match(SPOKEN); if (!m) return t; let n = 0; for (const [, v, u] of m[0].matchAll(/(\d+)\s*(hour|minute|second)/gi)) n += v * { h: 3600, m: 60, s: 1 }[u[0].toLowerCase()]; return Math.abs(n - at) < 1.5 ? t.slice(m[0].length) : t; }; // only when it repeats the time, so "2 minutes later" stays
const tidy = (t) => t.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, '’').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const NOISE = /^\[(?:music|applause|laughter|संगीत|[^\]]{0,14})\]$/i;

// → [[seconds, text], …] or null when it isn't a transcript
export function parse(raw) {
  const txt = String(raw || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'); if (!txt.trim() || txt.length > 4e6) return null;
  const out = []; let cur = null; const push = () => { if (cur) { const t = tidy(cur[1]); if (t && !NOISE.test(t)) out.push([Math.round(cur[0] * 10) / 10, t.slice(0, 600)]); } cur = null; };
  const subs = /-->/.test(txt);
  for (const line0 of txt.split('\n')) {
    let line = line0.trim(); if (!line) { if (subs) push(); continue; }
    if (subs) { if (line.includes('-->')) { push(); const m = line.match(STAMP); cur = m ? [secs(m), ''] : null; } else if (cur) cur[1] += ' ' + line; continue; }
    // "0:000 seconds" is a stamp glued to the spoken time
    const glued = line.match(/^((?:\d{1,2}:)?\d{1,3}:\d{2})(?=\d+\s*(?:hour|minute|second))/i); if (glued) line = glued[1] + ' ' + line.slice(glued[1].length);
    const m = line.match(STAMP);
    if (m && (line.length === m[0].length || /[\s\u00a0\-–|)\]]/.test(line[m[0].length]))) { push(); cur = [secs(m), line.slice(m[0].length).replace(/^[\s\-–|)\]]+/, '')]; cur[1] = unspoken(cur[1], cur[0]); continue; }
    if (cur) { if (!cur[1].trim() && !unspoken(line, cur[0]).trim()) continue; cur[1] += ' ' + line; }
  }
  push(); out.sort((a, b) => a[0] - b[0]);
  const L = out.filter((c, i) => !i || c[0] !== out[i - 1][0] || c[1] !== out[i - 1][1]).slice(0, 20000); // subtitle files often repeat a line
  return L.length >= 3 && L[L.length - 1][0] > 5 ? L : null;
}
// what arrives from storage or another device is checked again before it is shown
export const sane = (x) => { const l = Array.isArray(x?.l) ? x.l.filter((c) => Array.isArray(c) && Number.isFinite(c[0]) && c[0] >= 0 && typeof c[1] === 'string').map((c) => [c[0], c[1].slice(0, 600)]) : []; return l.length ? { l, ts: Number(x.ts) || 0 } : null; };

// captions come in scraps; read them as short paragraphs
export function groups(L) {
  const g = []; let from = 0;
  for (let i = 1; i <= L.length; i++) { const d = i < L.length ? L[i][0] - L[from][0] : 1e9; const end = /[.?!।]["’”)]?$/.test(L[i - 1][1]); if (i === L.length || d >= 26 || (d >= 12 && end) || (i < L.length && L[i][0] - L[i - 1][0] > 12)) { g.push([from, i - 1]); from = i; } }
  return g;
}
export function at(L, pos) { let a = 0, b = L.length - 1, r = -1; while (a <= b) { const m = (a + b) >> 1; if (L[m][0] <= pos + 0.15) { r = m; a = m + 1; } else b = m - 1; } return r; }

// a highlight is [first line, offset, last line, offset]
export function textOf(L, [i, a, j, b]) { if (!L[i] || !L[j] || j < i) return ''; if (i === j) return L[i][1].slice(a, b); return [L[i][1].slice(a), ...L.slice(i + 1, j).map((c) => c[1]), L[j][1].slice(0, b)].join(' '); }
export const fits = (L, n) => Array.isArray(n.r) && n.r.length === 4 && textOf(L, n.r).replace(/\s+/g, ' ').trim().slice(0, 40) === n.txt.slice(0, 40); // a different version of the text: keep the note, drop the marking
export function marksFor(L, i, notes) { // the parts of line i that are highlighted
  const len = L[i][1].length, cut = []; for (const n of notes) { const [p, a, q, b] = n.r; if (i < p || i > q) continue; const s = i === p ? a : 0, e = i === q ? b : len; if (e > s) cut.push([Math.max(0, s), Math.min(len, e), n.id]); }
  cut.sort((x, y) => x[0] - y[0]); const out = []; let k = 0; for (const [s, e, id] of cut) { const f = Math.max(s, k); if (e <= f) continue; if (f > k) out.push([k, f, '']); out.push([f, e, id]); k = e; } if (k < len) out.push([k, len, '']); return out;
}

// ---------- storage on this device
let dbp = null; const mem = new Map();
const db = () => (dbp ||= new Promise((ok, no) => { const r = indexedDB.open('zp-transcripts', 1); r.onupgradeneeded = () => r.result.createObjectStore('t'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked')); }).catch((e) => { dbp = null; throw e; }));
const run = async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('t', mode), q = f(t.objectStore('t')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); };
export async function read(id) { if (mem.has(id)) return mem.get(id); let v = null; try { v = sane(await run('readonly', (s) => s.get(id))); } catch {} if (v) mem.set(id, v); return v; }
export async function write(id, v) { mem.set(id, v); try { await run('readwrite', (s) => s.put(v, id)); return true; } catch { return false; } }
export async function drop(id) { mem.delete(id); try { await run('readwrite', (s) => s.delete(id)); } catch {} }

// Runs on youtube.com from the bookmarks bar: opens YouTube's own transcript panel and copies what it shows.
export const GRAB = `(async()=>{const w=t=>new Promise(r=>setTimeout(r,t)),q=()=>[...document.querySelectorAll('transcript-segment-view-model,ytd-transcript-segment-renderer')];const say=t=>{const d=document.createElement('div');d.textContent=t;d.style.cssText='position:fixed;z-index:99999;left:50%;bottom:32px;transform:translateX(-50%);background:#0a0f1a;color:#fff;font:600 16px system-ui;padding:14px 22px;border-radius:99px';document.body.append(d);setTimeout(()=>d.remove(),5000)};if(!/youtube\\.com$/.test(location.hostname))return say('Open the video on YouTube first.');if(!q().length){document.querySelector('#description-inline-expander #expand,tp-yt-paper-button#expand')?.click();await w(500);[...document.querySelectorAll('button')].find(b=>/show transcript/i.test((b.ariaLabel||'')+b.textContent))?.click();for(let i=0;i<24&&!q().length;i++)await w(250)}const t=q().map(s=>{const m=s.innerText.match(/(?:\\d+:)?\\d+:\\d\\d/);return m?m[0]+' '+s.innerText.slice(s.innerText.indexOf(m[0])+m[0].length).replace(/^\\s*(?:\\d+ (?:hours?|minutes?|seconds?)(?:, | )?)+\\n/i,'').replace(/\\s+/g,' ').trim():''}).filter(Boolean);if(!t.length)return say('This video has no transcript on YouTube.');try{await navigator.clipboard.writeText(t.join('\\n'));say('Transcript copied. Go back to ZeroPlus.')}catch(e){say('Click on the page once, then try again.')}})()`;
