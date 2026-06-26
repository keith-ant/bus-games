# CLAUDE.md — Bus Games

Rules for working in this repo. Keep them.

## One file
- The entire app is ONE file: `index.html`. No build step. No external assets, fonts,
  CDNs, or network calls. Keep it that way.
- The full add-a-game contract is the `HOW TO ADD A GAME (5 steps)` comment at the top
  of the `<script>` in `index.html`. Read it before touching anything.

## Adding a game
- Add a game ONLY via another `BusGames.register({ id, title, blurb, badge, bestKey,
  drawThumb, mount })` block, placed ABOVE the final `BusGames.init()` call.
- Scope all of the game's CSS under ONE unique class (game #1 uses `.jpp`,
  game #2 "Snapshot Jigsaw" uses `.snj`).
- Never modify another game's code. Never touch the menu DOM directly — the shell
  owns it.
- `mount(root, api)` must return `{ destroy() }` that cancels its rAF loop, removes
  every listener it added outside `root`, and disconnects its audio nodes. Increment
  `window.__BG_DEBUG.rafLoops` when the loop starts and decrement it in `destroy()`.

## ⚠️ Audio (do not regress v1.1)
- There is exactly ONE shared `AudioContext`: `api.audio.ctx`. NEVER create another —
  a second context starts `'suspended'` on iOS and is silent. Always connect through
  `api.audio.master`.
- NEVER remove or pause the hidden looping silent `<audio>` keep-alive
  (`BusGames.audio.keepEl`). It is what defeats the iPhone ring/silent hardware switch.
- NEVER make the audio unlock `pointerdown`/`touchstart`-only. It must include
  activation-bearing gestures: `touchend`, `pointerup`, `click`.
- Schedule sounds relative to `ctx.currentTime` at call time, after the ctx is running.

## ⚠️ Photos / privacy (game #2 — do not regress)
- **Photos NEVER leave the device.** This file must contain ZERO network code — no
  `fetch`, no `XMLHttpRequest`, no `sendBeacon`, no websockets, no remote URLs.
  `verify-jigsaw.js` asserts the source has none of those primitives.
- Picked photos go: `<input type=file accept="image/*" multiple>` (created inside the
  game root) → `createImageBitmap(file, {imageOrientation:'from-image'})` with an
  `<img>` + `URL.createObjectURL` fallback (always revoke the URL) → downscale so the
  long edge ≤ 1280 → re-encode to JPEG through a canvas (this strips ALL metadata,
  including GPS) → IndexedDB db **`busgames-snap`**, store `photos`.
- Every IndexedDB call must be wrapped: on any failure/block/timeout, fall back to an
  in-memory array for the session and TELL the user it didn't persist. A storage
  failure may never throw to the page or stop a round from starting.
- Always keep a one-tap "Remove all my photos" that clears that store.
- Never put a filename or any user string into `innerHTML` — `textContent` only.

## ⚠️ Motion permission (game #2 — do not regress)
- `DeviceMotionEvent.requestPermission()` / `DeviceOrientationEvent.requestPermission()`
  (iOS 13+) MUST be called synchronously inside the user's tap on the
  "Enable Tilt & Shake" pill — never on load, never outside a gesture.
- A "granted" that delivers no devicemotion event with non-null
  `accelerationIncludingGravity` within 1500 ms must be surfaced as
  **"Motion is blocked inside this page's frame"** (the claude.ai artifact iframe has
  no `allow="accelerometer; gyroscope"`, so this is the expected result there).
  Never leave a dead feature with no explanation; the 🔀 Shuffle button is the
  always-available fallback and the game must be 100% playable with zero sensors.
- Attach the `devicemotion` listener only while the game is mounted (and only after
  the player enables it); remove it in `destroy()`.

## Yard / dog AI
- Obstacles must stay CONVEX. Always go through the existing helpers —
  `buildObstacles()` (which auto-merges any concave pocket into one capsule),
  `pickWaypoint()` / `randPoint()` for every path target, and the stuck watchdog
  (`tickStuck`) — so a dog can never get trapped. Never hand-place a raw waypoint.

## Mobile
- Pointer events only; canvases scaled by `devicePixelRatio`; `touch-action: none` on
  play surfaces; pause on `visibilitychange`; tap targets at least 44px.

## Before you say anything is done
- Run ALL FIVE scripts in `tests/` and they must ALL pass with 0 page errors:
  `cd tests && PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npm test`
  (see `tests/README.md`).
- When you add a mechanic, add or extend a test for it.

## Every change
- Bump the version in the footer of `index.html` AND add a `README.md` changelog entry.
