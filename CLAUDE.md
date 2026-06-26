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
- Scope all of the game's CSS under ONE unique class (game #1 uses `.jpp`).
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

## Yard / dog AI
- Obstacles must stay CONVEX. Always go through the existing helpers —
  `buildObstacles()` (which auto-merges any concave pocket into one capsule),
  `pickWaypoint()` / `randPoint()` for every path target, and the stuck watchdog
  (`tickStuck`) — so a dog can never get trapped. Never hand-place a raw waypoint.

## Mobile
- Pointer events only; canvases scaled by `devicePixelRatio`; `touch-action: none` on
  play surfaces; pause on `visibilitychange`; tap targets at least 44px.

## Before you say anything is done
- Run ALL FOUR scripts in `tests/` and they must ALL pass with 0 page errors:
  `cd tests && PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npm test`
  (see `tests/README.md`).
- When you add a mechanic, add or extend a test for it.

## Every change
- Bump the version in the footer of `index.html` AND add a `README.md` changelog entry.
