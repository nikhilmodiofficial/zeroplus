# ZeroPlus

A personal learning portal. Every video or article is a dot. Finish it and it becomes a plus.

Static site: vanilla JavaScript, raw WebGL2, no framework, no tracking. Sign-in is optional, only for sync.

- `src/engine.js` plans the day. A series never continues on the very next day, and its order never breaks.
- `src/meter.js` counts time. Only real playback counts: not pauses, seeks, hidden tabs, sleep or a second tab.
- `src/store.js` keeps progress on the device, with a daily backup and optional sync through Google sign-in (`src/auth.js`).
- `src/zero.js` draws the ring on Today. `src/map.js` draws each goal.
- `data/vault.json` holds private playlists, encrypted with AES-GCM (PBKDF2, 900,000 rounds).

## Work on it

```
npm i
npm run build
npm test
```

## Credits

Library data: [HackerTube](https://hackertube.org), ODC-By 1.0. Icons: Lucide, ISC. Typeface: Anek by Ek Type, OFL 1.1.
