// The watching room. Time counts only while the video is really playing in a visible tab.
let api = null;
export function loadYT() {
  return (api ||= new Promise((ok, no) => {
    if (window.YT?.Player) return ok(window.YT); const prev = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { prev?.(); ok(window.YT); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { s.remove(); api = null; no(new Error('net')); }; document.head.append(s);
    setTimeout(() => { if (!window.YT?.Player) { api = null; no(new Error('slow')); } }, 15000);
  }));
}
export async function mount(el, id, start, h, host = 'https://www.youtube-nocookie.com') {
  const YT = await loadYT(); if (!el.isConnected) return null;
  let p = null, ready = false, dead = false; const box = document.createElement('div'); el.replaceChildren(box);
  const slow = setTimeout(() => { if (!ready && !dead) h.fail('slow'); }, 20000);
  let sub = null; const again = async () => { dead = true; try { p.destroy(); } catch {} sub = await mount(el, id, start, h, 'https://www.youtube.com').catch(() => { h.fail('net'); return null; }); if (gone) sub?.destroy(); }; let gone = false; // some videos refuse the no-cookie player but allow the normal one
  p = new YT.Player(box, {
    host, videoId: id, width: '100%', height: '100%',
    playerVars: { autoplay: 1, start: Math.floor(start) || 0, rel: 0, modestbranding: 1, playsinline: 1, origin: location.origin, iv_load_policy: 3 },
    events: {
      onReady: () => { ready = true; clearTimeout(slow); if (dead) return p.destroy(); const f = p.getIframe?.(); if (f) f.title = 'Video'; h.ready?.(info()); },
      onStateChange: (e) => { if (!dead) h.state?.(e.data, info()); }, onError: (e) => { clearTimeout(slow); if (dead) return; if (host.includes('nocookie') && ![2, 100].includes(e.data)) again(); else h.fail(e.data); },
    },
  });
  const safe = (f, d) => { try { return ready ? f() ?? d : d; } catch { return d; } };
  const info = () => ({ dur: safe(() => p.getDuration(), 0), title: safe(() => p.getVideoData()?.title, ''), ch: safe(() => p.getVideoData()?.author, '') });
  const via = (k, own) => (...a) => (sub ? sub[k](...a) : own(...a));
  return {
    playing: via('playing', () => safe(() => p.getPlayerState() === 1, false)), pos: via('pos', () => safe(() => p.getCurrentTime(), 0)), rate: via('rate', () => safe(() => p.getPlaybackRate(), 1)), seek: via('seek', (t) => safe(() => { p.seekTo(t, true); p.playVideo(); })), pause: via('pause', () => safe(() => p.pauseVideo())), play: via('play', () => safe(() => p.playVideo())),
    destroy() { gone = true; dead = true; clearTimeout(slow); sub?.destroy(); try { p.destroy(); } catch {} },
  };
}
// read the ids of a public playlist through the player itself: no API key needed
export async function playlistIds(list) {
  const YT = await loadYT(); const d = document.createElement('div'); d.className = 'sr'; const b = document.createElement('div'); d.append(b); document.body.append(d);
  try {
    return await new Promise((ok, no) => {
      const to = setTimeout(() => no(new Error('slow')), 15000); let n = 0;
      const p = new YT.Player(b, { host: 'https://www.youtube-nocookie.com', width: 200, height: 200, playerVars: { listType: 'playlist', list, origin: location.origin }, events: { onReady: () => { const poll = setInterval(() => { const ids = p.getPlaylist?.(); if (ids?.length || ++n > 24) { clearInterval(poll); clearTimeout(to); ids?.length ? ok(ids) : no(new Error('empty')); } }, 400); }, onError: () => { clearTimeout(to); no(new Error('err')); } } });
    });
  } finally { d.remove(); }
}
export function parseLink(raw) {
  let u; try { u = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : 'https://' + raw.trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.') || u.username || u.password) return null; const h = u.hostname.replace(/^(www|m|music)\./, ''); const ok = (x) => /^[\w-]{11}$/.test(x || '') && x !== 'constructor';
  if (h === 'youtu.be' || h === 'youtube.com' || h === 'youtube-nocookie.com') {
    const id = h === 'youtu.be' ? u.pathname.slice(1, 12) : u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/) || [])[1]; const list = u.searchParams.get('list');
    if (ok(id)) return { kind: 0, id }; if (list && /^[\w-]{10,64}$/.test(list)) return { kind: 'list', list }; return null;
  }
  u.hash = ''; for (const k of [...u.searchParams.keys()]) if (/^utm_|^fbclid$|^gclid$/.test(k)) u.searchParams.delete(k);
  const words = (t) => { try { return decodeURIComponent(t); } catch { return t; } }; const slug = words((u.pathname.split('/').filter(Boolean).pop() || h).replace(/\.\w{2,5}$/, '').replace(/%(?![\da-f]{2})/gi, '')).replace(/[-_+]+/g, ' ').trim();
  return { kind: 1, id: u.href, host: h, guess: slug.charAt(0).toUpperCase() + slug.slice(1) };
}
export async function ytTitle(id) { for (const u of [`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`, `https://noembed.com/embed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`]) { try { const c = new AbortController(); setTimeout(() => c.abort(), 5000); const r = await fetch(u, { signal: c.signal }); const j = await r.json(); if (j.title) return { t: String(j.title).slice(0, 200), c: String(j.author_name || '').slice(0, 80) }; } catch {} } return null; }
