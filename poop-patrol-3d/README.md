# 💩 Poop Patrol 3D

A low-poly 3D remake of **Junie's Backyard: Poop Patrol** (Bus Games #1), built on
the [PlayCanvas](https://playcanvas.com) WebGL engine.

> **This is a separate, standalone app.** It is *not* part of the single-file
> `../index.html` arcade and is *not* bound by that file's "no external assets /
> zero network primitives" rules — see [Rules for this app](#rules-for-this-app).

## Play

Open [`index.html`](index.html) in any modern browser (desktop or mobile), or serve
the folder statically:

```sh
npx serve poop-patrol-3d
```

Tap the 💩 that Ollie leaves — and the 🟣 plums that fall from the tree — before
Junie the black lab gets to them. Poop = 10 pts, plum = 5 pts. Junie eats one → you
lose a 🦴. Three 🦴 and it's over. Survive the day timer and everything gets faster
tomorrow.

## What's in the box

| File | |
| --- | --- |
| `index.html` | The whole game: PlayCanvas scene + game logic + HUD, ~650 lines. |
| `playcanvas.min.js` | PlayCanvas engine **v1.73.5** (MIT), vendored so the game works offline. |
| `verify-3d.js` | Playwright smoke test (13 checks). |

## Scene

Everything is built procedurally from PlayCanvas primitive meshes (`box`, `sphere`,
`cylinder`, `capsule`, `cone`) — no external models, textures, or asset pipeline.

- 20 m × 16 m fenced yard, running-bond paver patio near the house, dirt strip
  under the plum tree back-right, picnic table + two Adirondack chairs.
- Two box-model dogs with a leg-trot cycle, tail wag, blob shadow, and a
  squat/hop pose.
- Real-time directional-light shadows; sky and sun colour drift toward dusk as the
  day timer runs out.
- Tap picking is done in **screen space** (each hazard's world position is projected
  through `camera.worldToScreen` and matched against the tap within a finger-sized
  radius) — no physics engine required.
- Camera auto-frames the yard for portrait vs. landscape aspect ratios.

The difficulty curve (`dayDiff(n)`) is the same shape as the 2D original: Ollie's
drop interval and the plum interval decay by ×0.82 per day, Junie's chase speed
climbs, and her lock-on delay shrinks.

A `window.__PP3D` debug hook is exposed for tests: `state()`, `start()`,
`forceHazard()`, `scoopAll()`, `screenPos(h)`, `tap(x,y)`, `dogs()`.

## Tests

Reuses the Playwright install from `../tests`:

```sh
cd tests && npm install          # once
cd ..
NODE_PATH=./tests/node_modules PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers \
  node poop-patrol-3d/verify-3d.js
```

Passing run ends with `RESULT: CLEAN (13 passed)` and drops screenshots in
`poop-patrol-3d/test-output/`.

## Rules for this app

Different from the root `CLAUDE.md` (which governs `../index.html` only):

- **May** ship extra files alongside `index.html` (the vendored engine, this README,
  the test).
- **May** contain code that references network APIs *inside the vendored engine* —
  the game itself makes no network calls.
- **Still** mobile-first: pointer/touch events only, `touch-action: none` on the
  canvas, ≥ 44 px tap targets, one Web Audio context unlocked on
  `touchend`/`pointerup`/`click`.
- **Still** no build step: open `index.html` and it runs.

## Changelog

### v1.0 — 2026-07-04
- Initial release: full 3D remake of Poop Patrol on PlayCanvas v1.73.5. Procedural
  low-poly yard, two animated dogs, poop + plum hazards, screen-space tap picking,
  days-as-levels with a dusk cutscene and recap card, best-score persistence
  (`localStorage` key `pp3d.best`), and a 13-check Playwright smoke test.
