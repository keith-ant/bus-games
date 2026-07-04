---
name: verify
description: Drive Poop Patrol 3D end-to-end in headless Chromium and observe the running game.
---

# Verifying Poop Patrol 3D

Surface is a browser page (WebGL canvas + HTML overlay). Drive it with the
Playwright already installed under `../tests/node_modules`.

## Run the smoke test

```sh
cd <repo-root>
NODE_PATH=./tests/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers \
  node poop-patrol-3d/verify-3d.js
```

Passing = `RESULT: CLEAN (13 passed)`. Screenshots land in
`poop-patrol-3d/test-output/`.

## Drive it yourself

For anything the smoke test doesn't cover, launch a page at
`file://…/poop-patrol-3d/index.html`, viewport 390×780 @2×, `hasTouch:true`,
`args:['--use-gl=swiftshader']`. Then:

- `page.locator('#startbtn').tap({force:true})` — the button pulses so
  Playwright's stability check needs `force`.
- `page.touchscreen.tap(x, y)` — real canvas taps.
- `window.__PP3D` is the debug hook: `state()`, `firstHazard()`,
  `screenPos(h)`, `forceHazard()`, `scoopAll()`, `dogs()`.
- Wait for a natural hazard with
  `page.waitForFunction(() => __PP3D.state().hazards > 0)`, project it with
  `__PP3D.screenPos(__PP3D.firstHazard())`, then `touchscreen.tap` there.
- Landscape: `page.setViewportSize({width:812,height:390})` then screenshot.

## Gotchas

- The vendored `playcanvas.min.js` must sit next to `index.html`; the game
  shows an "ENGINE FAILED TO LOAD" card if it's missing.
- Headless Chromium logs SwiftShader / ReadPixels *warnings* — those are
  expected, only `console.error` counts as a failure.
