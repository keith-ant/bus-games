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
  game #2 "Snapshot Jigsaw" uses `.snj`, game #3 "Yard Chess" uses `.ych`,
  game #4 "Dog Pile" uses `.dgp`).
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

## Yard / dog AI (game #1)
- Obstacles must stay CONVEX. Always go through the existing helpers —
  `buildObstacles()` (which auto-merges any concave pocket into one capsule),
  `pickWaypoint()` / `randPoint()` for every path target, and the stuck watchdog
  (`tickStuck`) — so a dog can never get trapped. Never hand-place a raw waypoint.

## ⚠️ Yard Chess rules engine (game #3 — do not regress)
- The variant is **Los Alamos chess** (6×6, back rank `R N Q K N R`, six pawns,
  NO bishops, NO pawn double-step / en passant, NO castling, promotion to Q/R/N only).
  Everything else is standard chess (check, pins, mate, stalemate, K-vs-K and
  K+N-vs-K insufficient material, 60-full-move draw, threefold repetition).
- **The chess engine is PERFT-VERIFIED — any rules change MUST re-derive perft with
  `node tests/perft-oracle.js`** and update the hardcoded numbers in both
  `tests/verify-chess.js` (the `GOLD` table) and the `ORACLE_PERFT` constant inside
  game #3 in `index.html`. `perft-oracle.js` is a deliberately INDEPENDENT second
  implementation (10×10 mailbox, make/unmake, legality by full opponent-move
  enumeration) — never make it share code with the in-game engine, and never just
  copy a number from one into the other without re-running the oracle.
  Agreed ground truth from the start position: perft 1..4 = **10, 100, 1212, 14332**.
- The AI search MUST stay an explicit-stack interpreter, time-sliced on the main
  thread via `setTimeout(0)` with a `performance.now()` check every 256 steps.
  **NO Web Workers** — the claude.ai artifact frame's CSP can block blob workers.
  A single synchronous slice must never exceed ~12 ms (`verify-chess.js` gates a
  full Top Dog search at < 80 ms per frame via `__BG_DEBUG.ychMaxFrameMs`).
- While mounted, game #3 exposes its engine for testing at `window.__BG_DEBUG.ych`:
  `state()`, `fen()`, `setFEN(f)`, `legalMoves()`, `move(from,to,promo)`, `result()`,
  `perft(d)`, `aiMove(opts)` (returns a Promise), `selfTest()`, plus `sq`/`alg`,
  `cellXY(s)` (viewport centre of a square, for taps), `ui()`, `start(dog,diff)`, and
  the raw engine at `.E`. ALL of these must be deleted in `destroy()`.
  `__BG_DEBUG.ychMaxFrameMs` tracks the worst rAF gap while the AI is thinking.

## ⚠️ Dog Pile (game #4 — do not regress)
- The core loop is **relative drag** (the sleeper moves by the pointer's DELTA × 1.15,
  never teleports under the finger) + **stick-and-temperature**: attached dogs multiply
  max drag speed by 0.72 each (floor 0.35) and heat the player
  (+0.10 °F/s × n × (1 + 0.3(n−1))); with 0 attached the player cools by the night's
  `cool` rate toward 98.6 °F and may NEVER go below it. 100.0 °F ends the RUN.
  Temperature resets to 98.6 at the start of every night (it is unwinnable otherwise).
- **Wiggle (shake-off) detector tuning lives in ONE place**: the `WIG` constant inside
  game #4's `mount()` (`{AMP, WIN, REV_N, FILL, DECAY, IDLE}`): a stroke shorter than
  `AMP` css px is ignored; a direction reversal only arms the meter once `REV_N`
  reversals landed inside the `WIN` ms window; each armed reversal adds `FILL`
  (1.0 = shake-off); the meter decays at `DECAY`/s after `IDLE` ms without a reversal.
  `verify-dogpile.js` drives it with a REAL synthesized scribble — keep it passing.
- Per-night difficulty is the step function `nightDiff(n)`
  (`spawnInterval`, `maxDogs`, `lead`, `aimErr`, `chase`, `pounceCh`, `cool`, `airDur`)
  and `nightLen(n)`; night N+1 must stay STRICTLY harder in at least `spawnInterval`
  and `maxDogs` (the test asserts it).
- Perf: the bedroom background AND the two full-screen overlay gradients (hot red
  vignette, sunrise wash) are prerendered into offscreen canvases in `paintBG()` and
  only ever blitted with `globalAlpha` — never re-create/fill a full-screen gradient
  per frame (software rasterizers crawl). `__BG_DEBUG.dgpMaxFrameMs` (worst rAF gap)
  is gated at < 80 ms with 4 dogs + particles.
- While mounted, game #4 exposes at `window.__BG_DEBUG`:
  `.dgp` = a LIVE object refreshed every frame
  (`night, temp, attached, dogs[{name,state,x,y,vx,vy,frozen}], playerXY, state,
  spawnIn, spawnInterval, maxDogs, lead, chaseSpeed, coolRate, maxSpeed, bounds,
  wiggle, score, nightT, nightLen, peak, shakeoffs, dodges`), plus the hooks
  `dgpAttach()` (force-attach a dog), `dgpShake()` (complete a wiggle),
  `dgpEndNight()`, `dgpSetTemp(f)`, `dgpGrunt()` (force the neighbor),
  `dgpSpawnChaser()` (put a dog on the bed in 'chase'), and `dgpMaxFrameMs`.
  ALL of these must be deleted in `destroy()` (`verify-dogpile.js` asserts it).
- The neighbor freeze is the mercy mechanic (identical in spirit to game #1): on a
  grunt every non-attached, non-airborne dog gets `frozen = 1.2`; a frozen dog must
  not move (the test asserts velocity ≈ 0).

## Mobile
- Pointer events only; canvases scaled by `devicePixelRatio`; `touch-action: none` on
  play surfaces; pause on `visibilitychange`; tap targets at least 44px.

## Before you say anything is done
- Run ALL SEVEN scripts in `tests/` and they must ALL pass with 0 page errors:
  `cd tests && PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npm test`
  (see `tests/README.md`).
- When you add a mechanic, add or extend a test for it.

## Every change
- Bump the version in the footer of `index.html` AND add a `README.md` changelog entry.
