# 🚌 Bus Games — powered by Claude

*made on the ride to work*

A tiny personal arcade of mobile HTML5 mini-games that all live in **one self-contained
file**: [`index.html`](index.html). No build step, no bundler, no external assets, no
network calls — open the file (or serve it statically) and play. A small `BusGames`
shell provides the game registry, routing, one shared Web Audio context (with an iOS
silent-switch keep-alive), and namespaced `localStorage`. Play the live page here:
<https://claude.ai/code/artifact/06b051c9-22c6-47bb-8e58-6725520c1c09>

## Games

### 1. Junie's Backyard: Poop Patrol

Top-down backyard (paver patio, dirt strip and plum tree top-right, picnic table, two
Adirondack chairs, the house along the bottom). Junie the black lab auto-chases the
poops left by Ollie the white goldendoodle — and the plums dropping from the tree —
and you tap to scoop them first. 3 lives; days are levels, each ending with a
"called inside for the night" dusk cutscene before a harder tomorrow. An unseen
neighbor grunts through workouts over the right fence (it distracts Junie), and Ollie
occasionally hops onto the picnic table to announce "I'M AM GUARDING THE HOUSE".

### 2. Snapshot Jigsaw

A real interlocking jigsaw cut from **your own photos** (scoped CSS class `.snj`).
Tap "📷 Choose photos" to open the native picker (on iOS that's the Photos sheet —
open your ❤️ Favorites album and multi-select); each round picks a random one. Or play
the built-in fallback: Junie & Ollie sitting in the paver yard under the plum tree,
drawn in pure canvas. Easy 3×4 · Medium 4×6 · Hard 6×8, with real bezier tongue-and-blub
edges, drag-to-snap, a 12% ghost guide, and a confetti bloom on the last piece.

**Privacy:** photos never leave the device. Zero network code; each photo is decoded,
downscaled (long edge ≤ 1280) and re-encoded through a canvas (which strips all EXIF /
GPS metadata) and stored only in this browser's IndexedDB (`busgames-snap`). One tap on
"Remove all my photos" wipes it. If storage is blocked or partitioned (private mode,
sandboxed iframes), it falls back to in-memory for the session and says so.

**Motion:** "📱 Enable Tilt & Shake" requests `DeviceMotionEvent.requestPermission()`
(iOS 13+) inside the tap. With tilt on, loose pieces slide like a tray; a shake
scrambles them. The pill honestly reports `unsupported`, `denied`, and
`blocked-by-frame` (a "granted" with no real events within 1.5 s — what happens inside
a cross-origin iframe without `allow="accelerometer; gyroscope"`). Without sensors the
🔀 Shuffle button does the same scramble and the game is 100% playable.

## How to add a game

Everything lives in `index.html`. The authoritative steps, from the
`HOW TO ADD A GAME` comment block at the top of the `<script>`:

> **HOW TO ADD A GAME (5 steps)**
>
> 1. Pick an id and a best-score key, e.g. `id:'rad-racer'`, `bestKey:'bg_best_radracer'`.
>    Add any CSS your game needs to the `<style>` block above, scoped under one unique
>    class (game #1 uses `.jpp`) so nothing leaks into the shell or other games.
> 2. Below the shell block (and ABOVE the final `BusGames.init()` call) add:
>    `BusGames.register({ id, title, blurb, badge, bestKey, drawThumb, mount });`
>    The shell builds the card, routes taps, shows the floating 🏠 button, and
>    refreshes "★ Best" from localStorage — you never touch the menu DOM.
> 3. `drawThumb(ctx, w, h, t)` paints the card's little animated thumbnail every frame
>    (`t` = seconds). Fill the whole w×h; DPR scaling is already applied by the shell.
> 4. `mount(root, api)` must build ALL of its DOM inside `root`, run its own rAF loop,
>    and return `{ destroy() }` which: cancels the loop, removes every listener it added
>    outside `root` (window/document/visualViewport), and disconnects its audio nodes.
>    Bump `window.__BG_DEBUG.rafLoops` ++ when your loop starts and -- in destroy so
>    leaks are detectable. The `api` you get:
>    - `api.exit()` → tear this game down and return to the menu
>    - `api.audio.ctx` → the ONE shared AudioContext (unlocked by the shell on the
>      first touchend/pointerup/click anywhere). NEVER create your own AudioContext —
>      a second context starts 'suspended' on iOS and is silent. Always route through
>      `api.audio.master`.
>    - `api.audio.master` → GainNode to connect to (global mute lives here)
>    - `api.audio.muted` → boolean; `api.audio.toggle()` flips global mute
>    - `api.audio.noise()` → shared 1s white-noise AudioBuffer
>    - `api.save(k,v)` / `api.load(k)` → namespaced localStorage (`"busgames."+k`)
>    - `api.toast(msg)` → shell-level toast
> 5. Write your high score through `api.save(bestKey, n)`. The card's "★ Best" line
>    reads the exact same key, so it updates the moment the player comes home.
>    (v1.2) Optionally also register `bestDayKey:'bg_bestday_yourgame'` and save the
>    deepest level/day you reached to it — the card then shows "★ Best: N · Day M".

## Running the tests

See [`tests/README.md`](tests/README.md). The one-liner:

```sh
cd tests && PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npm test
```

All five scripts must finish with 0 page errors.

## Changelog

### v1.4 — 2026-06-26 — Snapshot Jigsaw
- **Game #2: Snapshot Jigsaw.** A real mobile jigsaw cut from the player's own photos
  (or the built-in Junie & Ollie picture). Each interior edge is a randomized classic
  tongue/blub of 3 cubic beziers; every piece is clipped + bevelled + outlined into its
  OWN offscreen canvas exactly once at cut time (a baked soft shadow too), so the rAF
  loop only ever `drawImage()`s — no per-frame clipping, no `shadowBlur`.
- Photos: native `<input type="file" accept="image/*" multiple>` picker → decode with
  `createImageBitmap({imageOrientation:'from-image'})` (EXIF honoured, `<img>` fallback)
  → downscale to ≤ 1280px → JPEG → IndexedDB `busgames-snap`. **Nothing is ever
  uploaded** (the page has zero network code) and the re-encode strips all metadata.
  "Remove all my photos" clears the store. Blocked/ephemeral storage degrades to
  in-memory for the session, with an honest message — it can never break the game.
- Tilt & shake: `DeviceMotionEvent.requestPermission()` from the user gesture, a
  low-passed gravity vector (with `screen.orientation` mapping) driving a damped,
  wall-bouncing, softly-separating piece sim, and a high-passed shake detector that
  scrambles. The pill distinguishes unsupported / denied / **blocked-by-frame**
  (granted but no events — the cross-origin-iframe case), and the 🔀 Shuffle button is
  the sensorless fallback.
- The first "coming soon" slot became the real card; exactly one locked slot remains.
- New `verify-jigsaw.js` (47 checks): the card, the privacy stance (zero network
  primitives in the source), the file input + a real `setInputFiles` photo round, a
  real pointer drag that snaps and locks, win + best-time persistence, no rAF leaks
  over 5 launch/exit cycles, synthetic devicemotion tilt + shake, and a 48-piece
  + physics perf gate (no frame > 80 ms).
- Existing tests: the locked-card count in `verify-bus-games.js` follows the menu
  (2 → 1) and the version assertion in `verify-pathing.js` accepts v1.3+.

### v1.3 — 2026-06-26
- Fixed Ollie getting trapped between the two chairs: obstacles are now circles or
  capsules, `buildObstacles()` auto-merges any concave pocket into one convex capsule,
  every waypoint is validated against inflated obstacles, and a stuck watchdog nudges
  any dog that stalls for ~1s.
- Picnic table added (a real obstacle for dogs and hazard spawns) and the Adirondack
  chairs recolored from teal to warm wood.
- Ollie's guard gag: every so often he hops onto the picnic table, announces
  "I'M AM GUARDING THE HOUSE", then hops back down — with a new "boof" bark routed
  through the one shared audio master.
- New `verify-pathing.js` proves the convex merge, the no-stick guarantee, the forced
  worst-case escape, and the guard gag.

### v1.2 — 2026-06-26
- The yard now looks like the real one, in pure canvas-2D: running-bond paver patio,
  dirt strip + plum tree top-right, two Adirondack chairs, and the house along the
  bottom — all prerendered once into an offscreen background canvas.
- Days are levels: a run is a sequence of DAYS with per-day tuning in `dayDiff(n)`,
  an end-of-day "called in for the night" dusk cutscene (skippable, can't soft-lock on
  `visibilitychange`), a recap card, and a sunrise into the next, harder day.
- Lives and score carry across days; new `bg_bestday_junie` key so the menu card shows
  "★ Best: N · Day M".
- New `verify-day.js` drives a full day → dusk → recap → DAY 2 cycle.

### v1.1 — 2026-06-26
- Fixed "completely silent on iPhone": the shell now plays a hidden looping *silent*
  `<audio>` keep-alive on the first gesture, which flips Safari's audio session to
  "playback" so the ring/silent hardware switch no longer mutes Web Audio.
- Robust `audio.unlock()`: bound to activation-bearing gestures (`touchend`,
  `pointerup`, `click`, `keydown` — not just `pointerdown`), awaits `resume()`, and
  re-resumes on every gesture and `visibilitychange` (covers iOS `'interrupted'`).
- Sound state is visible: the 🔊 button pulses with a "tap for sound" hint until
  unlocked, a toast appears if the browser blocks audio, and gains were bumped so
  "very quiet" can't read as "silent" on a phone speaker.
- New `verify-audio.js` (22 checks): exactly one AudioContext, keep-alive alive, and
  OfflineAudioContext renders proving the sfx graphs make real signal.

### v1.0 — 2026-06-26
- Initial release: the `BusGames` single-file shell (registry, routing, one shared
  AudioContext, namespaced localStorage) plus game #1, **Junie's Backyard: Poop Patrol**.
- `verify-bus-games.js` Playwright check for launch/exit teardown, scoring, and
  best-score persistence.
