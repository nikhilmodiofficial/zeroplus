// Exact watch time. Counts wall-clock time between real state changes, not per poll.
// Sources of error it removes: buffering, hidden tabs, sleep, stalled timers, two tabs at once.
export function createMeter({ clock = () => performance.now(), pos, rate = () => 1, onTime }) {
  let playing = false, visible = true, owner = true, from = null, p0 = 0;
  const active = () => playing && visible && owner;
  function flush() {
    if (from === null) return 0; const t = clock(); let s = (t - from) / 1000; from = t; const p = pos(); const moved = (p - p0) / (rate() || 1); p0 = p;
    // a gap longer than the tick means the machine slept or the page froze: trust the video, not the clock
    if (s > 3.5) s = Math.min(s, Math.max(0, moved)); if (s > 0) onTime(s); return s;
  }
  function set(ch) { flush(); if ('playing' in ch) playing = ch.playing; if ('visible' in ch) visible = ch.visible; if ('owner' in ch) owner = ch.owner; if (active()) { if (from === null) { from = clock(); p0 = pos(); } } else from = null; }
  return { set, flush, get on() { return from !== null; } };
}
