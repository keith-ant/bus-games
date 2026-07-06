---
name: verify
description: Drive Bus Games (index.html) in a real headless mobile browser to verify a change end-to-end — launch a game from the menu, play it with real pointer input, capture screenshots and page errors. Use after any change to index.html; the Playwright suite in tests/ is CI, not verification.
---

# Verify Bus Games

The whole app is ONE file: `index.html`. There is no build. The surface is a mobile
browser page (`file://`), driven with real pointer input.

## Handle (works in this container)

Playwright + the preinstalled Chromium. NEVER run `playwright install`.

```js
const { chromium } = require('playwright');            // run from tests/ (deps installed)
const browser = await chromium.launch({
  executablePath: '/opt/pw-browsers/chromium',
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
});
const page = await ctx.newPage();
page.on('pageerror', e => ...); page.on('console', m => m.type() === 'error' && ...);
await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
```

Run the driver from `tests/` (that's where `node_modules/playwright` lives):
`cd tests && PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node <driver>.js`

## Driving the shell

- Menu card → `page.locator('[data-id="<game-id>"]').tap()`
  (ids: `junie-poop-patrol`, `snapshot-jigsaw`, `yard-chess`, `dog-pile`).
- Back to the menu → `page.locator('#homeBtn').tap()`.
- After exit assert `window.__BG_DEBUG.rafLoops === 1` and that the game's debug
  hooks are gone (each game removes its own `__BG_DEBUG.*` surface in `destroy()`).
- `page.mouse.*` and `page.touchscreen.tap` both reach the pointer-event handlers.
  For a synthetic touch DRAG, dispatch `PointerEvent`s with `pointerType:'touch'`
  on the game's canvas from `page.evaluate` (see `tests/verify-dogpile.js`).

## Per-game live state (mounted only)

- `__BG_DEBUG.jpp` (+ `__jpp` API) — game #1
- `__BG_DEBUG.snap*` — game #2
- `__BG_DEBUG.ych` — game #3 (chess engine: `fen()`, `move()`, `perft()`, …)
- `__BG_DEBUG.dgp` + `dgpAttach/dgpShake/dgpEndNight/dgpSetTemp/dgpGrunt/dgpSpawnChaser`
  — game #4

Use these to OBSERVE (read state, fast-forward a level). Drive the inputs for real.

## Flows worth driving after a change

1. Menu → launch the touched game → play it with real drags/taps → screenshot.
2. Rotate to landscape and back mid-play (`page.setViewportSize`).
3. Background/foreground: redefine `document.hidden` + dispatch `visibilitychange`,
   wait, un-hide. **Gotcha found this way:** the first resumed frame has `dt === 0`
   — any `x / dt` poisons state with NaN. Check positions/velocities stay finite.
4. Exit mid-action via `#homeBtn`; relaunch; `rafLoops` must stay 1.
5. `BusGames.audio.ctx.state === 'running'` and `keepEl` still present (ONE context).

## Gotchas

- Headless perf: `page.screenshot()` stalls the renderer for ~200 ms AFTER it
  returns — never take one inside a frame-time measurement window.
- The overlays with infinite CSS pulse animations are never "stable": tap with
  `{ force: true }`.
- Emoji `strokeText` on a canvas can stall ~200 ms the first time (color-emoji font
  rasterization). Games pre-warm their glyphs in `paintBG()`.
