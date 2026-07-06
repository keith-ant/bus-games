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

### 3. Junie vs Ollie: Yard Chess

Real chess, played in the backyard, on a 6×6 board (scoped CSS class `.ych`). You play
Junie the black lab or Ollie the white goldendoodle; the other dog is the AI. The kings
are the dogs' heads, the queen is a hand-drawn 💩 with a tiny crown ("the most powerful
piece, obviously"), the rooks are tennis balls, the knights are squirrels and the pawns
are paw prints — Junie's pieces sit on dark walnut tokens, Ollie's on cream, so the side
is readable at a glance. Tap a piece to see every legal move as dots (rings on captures),
or just drag it. Three difficulties (🦴 Pup / 🦴🦴 Good Dog / 🦴🦴🦴 Top Dog), unlimited
Undo (which takes back the AI's reply *and* your move), a how-to-play screen with a
move diagram per piece, captured-piece trays, a per-difficulty W–L–D record, and an
unseen neighbor who grunts from over the fence so both dog-kings glance sideways.

**The rules are [Los Alamos chess](https://en.wikipedia.org/wiki/Los_Alamos_chess)** — a
real, balanced 6×6 mini-chess invented for the MANIAC I in 1956. Back rank `R N Q K N R`,
six pawns, **no bishops**, **no pawn double-step** (so no en passant), **no castling**,
and pawns promote to **Q/R/N only** (never a bishop). Everything else is standard chess:
check, pins, you may never leave your own king in check, checkmate, stalemate,
insufficient material (K vs K, K+N vs K), a 60-full-move no-progress rule ("Both dogs
got bored. Draw.") and threefold repetition.

**The rules engine is perft-verified.** A second, independently-written implementation
([`tests/perft-oracle.js`](tests/perft-oracle.js) — a 10×10 mailbox with a guard ring,
make/unmake, and legality by *full opponent-move enumeration*, itself double-checked
against an internal ray scan at every node) re-derives ground truth on every test run,
and `tests/verify-chess.js` requires the in-game engine to match it (and the hardcoded
regression values) **exactly**. The agreed perft from the Los Alamos start position
(`rnqknr/pppppp/6/6/PPPPPP/RNQKNR w - - 0 1`):

| depth | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| nodes | **10** | **100** | **1212** | **14332** | **191846** |

…plus exact agreement on 7 more hand-built positions (an absolute pin, a check that
must be blocked or evaded, a promotion, an only-king-moves position, a mate-in-0, a
stalemate, and a busy 4-knight middlegame).

**The AI** is an iterative-deepening negamax with alpha-beta pruning, MVV-LVA + killer-
move ordering, and a quiescence search on captures, over an evaluation of material +
6×6 piece-square tables + a mobility nudge + a small random jitter so games vary. It
runs entirely on the main thread (no Web Workers — the artifact frame's CSP can block
blob workers) as an **explicit-stack interpreter** that can pause at any node, so the
search is sliced through `setTimeout(0)` in ≤10 ms bursts and never blocks a frame:
`verify-chess.js` gates a full 1200 ms Top Dog search at < 80 ms per frame and measures
~17 ms (one vsync) in practice. Pup ≈ depth 2 with a 25% chance of a random — but never
mate-allowing — move; Good Dog gets a 350 ms budget; Top Dog gets 1200 ms, which on a
6×6 reaches real depth and is genuinely hard.

The engine + its debug API are exposed at `window.__BG_DEBUG.ych` while the game is
mounted (see `CLAUDE.md`).

### 4. Dog Pile

It is 2 AM (scoped CSS class `.dgp`). Top-down view of the bed — a Casper-style
mattress (quilted white top, light-grey border band, a tiny blank grey tag at the foot),
two pillows, a duvet with a folded-back edge, a nightstand with a glowing phone, and a
moonlit window parallelogram falling across it all. You are the sleeper on the left.
**Junie** (black lab, red collar) and **Ollie** (white goldendoodle, blue collar) keep
jumping on you; later nights dream up duplicates ("Junie²", "Ollie²").

- **Move by dragging anywhere** — the sleeper moves by your finger's *delta* (×1.15),
  so your finger never covers the action. Works with a mouse too. Clamped to the
  mattress (soft bump at the edge).
- **The leap is dodged by position, not reflexes:** an off-bed dog flashes "!", then
  leaps in an arc at *where you are heading* (it leads your velocity). While airborne
  its landing spot is telegraphed by a pulsing paw-print reticle that shrinks until
  touchdown — just don't be in it. A dog that misses trots after you (sleepily), can
  do ONE short secondary pounce, then gives up, circles three times in a corner and
  curls up as an obstacle before hopping off. 20% of the time a dog targets your
  partner instead ("…your turn").
- **The stick + temperature core:** a dog that lands on you ATTACHES (tail wagging,
  little hearts — they're thrilled). Each attached dog slows your drag (×0.72 each,
  floor ×0.35) and raises your body temperature (+0.10 °F/s for one, +0.26 for two,
  +0.48 for three). With no dogs on you, you cool back toward 98.6. **100.0 °F = you
  lose.** A big right-edge thermometer (red zone past 99.5, pulsing bulb), sweat, a
  reddening vignette and a temperature-tracked heartbeat layer sell the panic.
- **Shake them off by SCRIBBLING:** rapid back-and-forth strokes (≥4 direction
  reversals inside 700 ms) fill a WIGGLE meter; full = the top dog pops off with a
  "boof" (+ a tiny haptic), lands dazed for 1.5 s, then comes back for more. The first
  attach of a session slow-mos for a second and teaches it.
- **Nights are levels** (same UX as game #1's days): survive the moon-arc meter
  (~35 s, −1 s per night, floor 24 s) → sunrise, birds, a 7:00 alarm and a recap card
  with an escalating quip → "NIGHT N+1 →". Each night: dogs spawn faster, more of them
  at once (cap 4), they lead your movement better, chase faster, pounce more, and you
  cool slightly slower. Temperature resets each night; best night + best score persist
  (`dgp_best_night`, `dgp_best_score`).
- The unseen neighbor is STILL working out next door: every so often a muffled,
  wobbly "(through the wall)" grunt bubble slides in and every non-attached,
  non-airborne dog freezes for 1.2 s to listen — the mercy mechanic, exactly like
  game #1. When Ollie lands on you there's a 30% chance he explains himself:
  "I'M AM KEEPING YOU WARM".

While mounted the game publishes a live debug/tuning object at `window.__BG_DEBUG.dgp`
plus the hooks `dgpAttach()`, `dgpShake()`, `dgpEndNight()`, `dgpSetTemp(f)`,
`dgpGrunt()`, `dgpSpawnChaser()` and the perf gauge `__BG_DEBUG.dgpMaxFrameMs`
(all removed on destroy) — see `CLAUDE.md` and `tests/verify-dogpile.js`.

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

All six scripts must finish with 0 page errors.

## Changelog

### v1.6 — 2026-07-06 — Dog Pile
- **Game #4: Dog Pile** (scoped CSS class `.dgp`, one `BusGames.register()` block).
  Night-time top-down bed survival: Junie and Ollie relentlessly jump onto the humans.
  Relative-drag movement (the sleeper moves by the finger's delta ×1.15, clamped to the
  mattress with a soft edge bump; mouse works too), leaps that lead your velocity but
  telegraph their landing with a shrinking paw-print reticle, on-bed sleepy chases with
  one secondary pounce, corner-circling curl-ups that become obstacles, and a 20%
  "got your partner instead" breather.
- **The stick + temperature mechanic.** Attached dogs are drawn stacked on you, wagging,
  with hearts; each one slows your drag (×0.72 each, floor ×0.35) and heats you
  (+0.10/+0.26/+0.48 °F/s for 1/2/3 dogs). Cooling is −0.15 °F/s toward 98.6 (never
  below) with 0 attached. **100.0 °F ends the run** ("The dogs win. They always win.").
  Shake dogs off by scribbling: the detector needs ≥4 direction reversals inside 700 ms
  and ~0.7 s of vigorous input to fill the WIGGLE meter (tuning constants in the `WIG`
  object inside the game). The first attach of a session slow-mos and teaches it.
  Big right-edge thermometer (red zone past 99.5, pulsing bulb, numeric readout),
  sweat particles, a prerendered red vignette, and a heartbeat layer whose rate tracks
  the temperature and ducks out when you cool.
- **Nights are levels**, mirroring game #1's days: a moon-arc progress meter
  (35 s − 1 s/night, floor 24 s), a sunrise cutscene (birds + a flip-up 7:00 alarm),
  a "NIGHT N SURVIVED" recap with escalating quips, and per-night scaling of spawn
  interval, simultaneous dogs (1 → 4), leap lead accuracy, chase speed, pounce chance
  and cooling rate. Temperature resets each night. `dgp_best_night` / `dgp_best_score`
  persist via `api.save`.
- The neighbor gag continues: muffled "(through the wall)" grunt bubbles + a low-passed
  grunt synth; non-attached, non-airborne dogs freeze for 1.2 s. Ollie sometimes
  announces "I'M AM KEEPING YOU WARM". All SFX (flump, boof, dazed birdies, heartbeat,
  cooling sigh, morning birds/alarm, sad-trombone loss) are synthesized through the ONE
  shared `api.audio.master`.
- Perf: the bedroom is prerendered once per resize into an offscreen canvas, and the
  full-screen red-vignette / sunrise-wash gradients are prerendered too (blitted with
  `globalAlpha`, never re-filled per frame). `__BG_DEBUG.dgpMaxFrameMs` gates the worst
  rAF gap at < 80 ms with 4 dogs + particles (measured ~17 ms, one vsync).
- New `tests/verify-dogpile.js` (49 checks, 0 page errors): the new card + exactly one
  locked slot, a synthetic relative touch-drag (direction + never-out-of-bounds), the
  attach → strictly-rising temperature + slower max speed, the shake-off → strictly
  falling temperature floored at 98.6, a GENUINE rapid pointer scribble detaching a dog
  through the real wiggle detector, the neighbor bubble + dog freeze, the morning panel
  + NIGHT 2 strictly harder (`spawnInterval` ↓, `maxDogs` ↑), the 4-dog perf gate, the
  100.0 °F lose overlay + persisted bests, teardown/leak checks, and games #1–#3 still
  launching. Mounted-only debug hooks: `__BG_DEBUG.dgp` (live) + `dgpAttach`,
  `dgpShake`, `dgpEndNight`, `dgpSetTemp`, `dgpGrunt`, `dgpSpawnChaser`.
- The last "coming soon" slot became the real card; exactly one locked slot is re-added
  after it (the menu shows 4 real games + 1 locked). Existing-test changes: ONLY the
  real-card-count literals in `verify-jigsaw.js` and `verify-chess.js` (3 → 4).

### v1.5 — 2026-06-27 — Junie vs Ollie: Yard Chess
- **Game #3: Junie vs Ollie: Yard Chess.** Los Alamos chess (the real 1956 6×6 variant:
  back rank `R N Q K N R`, six pawns, no bishops, no pawn double-step / en passant, no
  castling, promotion to Q/R/N only) with all of standard chess on top: check, pins,
  checkmate, stalemate, insufficient material (K v K, K+N v K), the 60-full-move
  no-progress draw ("Both dogs got bored. Draw.") and threefold repetition.
- **The engine is PERFT-VERIFIED.** Ground truth comes from a SECOND, independent
  implementation written for the purpose, `tests/perft-oracle.js` (10×10 mailbox + guard
  ring, make/unmake, legality by full opponent-move enumeration, internally
  cross-checked against its own ray scan at every node — three legality routines in
  total). `tests/verify-chess.js` asserts the in-game engine matches it EXACTLY on
  perft(1..4) from the start position — **10, 100, 1212, 14332** (191846 at depth 5) —
  and on 7 more hand-built positions (pin, forced check evasion, promotion, only-king,
  mate, stalemate, busy middlegame). **Any rules change must re-derive these with
  `node tests/perft-oracle.js`.**
- Pieces & theme: the kings are Junie's black-lab head and Ollie's fluffy doodle head,
  the queen is a hand-drawn 💩 with a tiny gold crown, the rooks are tennis balls, the
  knights are squirrels, the pawns are paw prints — each piece type × side rendered
  ONCE into an offscreen canvas at the current square size (rebuilt on resize) and
  blitted, on dark-walnut (Junie) / cream (Ollie) round token bases. Lawn-and-paver
  board with faint a–f / 1–6 coordinates; the board flips so YOUR dog is at the bottom.
- Mobile board UX: tap-to-select with legal-move dots (rings on captures), tap-to-move,
  AND real drag-and-drop; a ~160 ms eased slide; last-move tint; a pulsing red square +
  a dog-whine when your king is in check; a tap-to-choose promotion popup; captured
  pieces pop into the capturer's tray (with a special toast for catching the 💩);
  unlimited Undo; a "Move N · your turn / Ollie is thinking…" status line; a setup
  screen (pick your dog + 🦴/🦴🦴/🦴🦴🦴 difficulty) and a how-to-play screen with a
  little move diagram per piece. Squares are ≥48 px logical on a 390 px phone.
- The AI: iterative-deepening negamax + alpha-beta + MVV-LVA/killer ordering +
  quiescence, with material + 6×6 PSTs + a mobility nudge + jitter. It is an
  **explicit-stack (non-recursive) interpreter time-sliced on the main thread** through
  `setTimeout(0)` with a per-256-step `performance.now()` check, so a single
  synchronous slice never exceeds ~10 ms and there are NO Web Workers. Pup ≈ depth 2 +
  a 25% non-blundering random move (a casual player can beat it); Good Dog 350 ms;
  Top Dog 1200 ms (genuinely hard on 6×6). A minimum 450 ms "thinking…" delay with an
  animated 🐾 keeps it feeling alive; backgrounding mid-search just re-arms the slice
  timer instead of losing the search.
- Flavor: the unseen neighbor still grunts ("HNNGH!" bubble at the board edge + the
  grunt synth) and BOTH dog-kings' eyes glance sideways for a beat.
- New `verify-chess.js` (87 checks, 0 page errors): the oracle-vs-engine-vs-hardcoded
  perft triple agreement, 14 rules unit positions, AI mate-in-1 found 9/9 at Good Dog,
  the AI taking a hanging queen, 20 full AI-vs-AI self-play games at Pup with EVERY
  move asserted legal before it is applied (1300+ moves, 0 illegal, 0 exceptions),
  the full UI flow (setup → tap → dots → move → AI reply → Undo → exact pre-move FEN →
  win overlay → W record persisted), a Top Dog frame-gap gate (< 80 ms; measured
  ~17 ms), and no rAF leaks across 4 launch/exit cycles. Also adds the engine debug API
  at `window.__BG_DEBUG.ych` (`state`, `fen`, `setFEN`, `legalMoves`, `move`, `result`,
  `perft`, `aiMove`, `selfTest`) while mounted, removed on destroy.
- The last "coming soon" slot became the real card; exactly one locked slot is re-added
  after it (the menu shows 3 real games + 1 locked). `verify-jigsaw.js`'s real-card
  count literal updated 2 → 3 (the only change to an existing test).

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
