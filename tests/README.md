# Bus Games — verification suite

Five standalone Playwright scripts that load `../index.html` over `file://` in headless
Chromium (iPhone-ish viewport, touch enabled) and assert on the live page. Every script
exits non-zero on any failed check, any `pageerror`, or any `console.error`.
Screenshots and other artifacts are written to `tests/test-output/` (gitignored).

| Script | What it proves |
| --- | --- |
| `verify-bus-games.js` | Shell + registry: home screen, locked cards, launch/exit teardown (1 rAF loop, mounts === destroys over 6 cycles), scoring, best-score persistence, landscape sanity. |
| `verify-audio.js` | Exactly ONE shared AudioContext, lazy unlock on the first realistic tap, the silent keep-alive `<audio>`, mute toggle + persistence, and OfflineAudioContext renders proving the honk/grunt graphs make real signal. |
| `verify-day.js` | Days-as-levels: DAY 1 tuning, day-progress HUD, end-of-day dusk cutscene (survives `visibilitychange`), recap card, DAY 2 strictly harder, end-of-day whistle, best-day persistence. |
| `verify-pathing.js` | v1.3 dog pathing: chairs merge into ONE convex capsule, no hazard lands inside an obstacle, no dog ever sticks > 1.5 s, Ollie escapes when force-placed between the chairs, and the "I'M AM GUARDING THE HOUSE" gag + boof bark. |
| `verify-jigsaw.js` | v1.4 Snapshot Jigsaw (47 checks): the new card + exactly one locked slot, zero network primitives in the source, the first-run screen + hidden file input, the motion pill honestly reporting blocked/unsupported, a 12-piece dogs round, a REAL pointer drag that snaps + locks + plays the click, win + `snap_best_12` persistence, 5 clean launch/exit cycles (rafLoops stays 1), synthetic-devicemotion tilt (locked pieces never move) and shake-to-scramble, a 48-piece + physics perf gate (< 80 ms/frame), and the full photo pipeline via `setInputFiles` with 2 generated JPEGs. |

## Setup (once)

Chromium is preinstalled at `/opt/pw-browsers` (revision 1194, which matches
`playwright@1.56.1` pinned in `package.json`). You only need the Playwright library:

```sh
cd tests
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install
```

## Run

All five, in sequence (the one-liner — this is what was verified):

```sh
cd tests && PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npm test
```

Or one at a time, from `tests/`:

```sh
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node verify-bus-games.js
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node verify-audio.js
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node verify-day.js
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node verify-pathing.js
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node verify-jigsaw.js
```

`PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers` is required: it points Playwright at the
preinstalled Chromium instead of trying to download one. A passing run ends with
`RESULT: CLEAN` / `RESULT: ALL CLEAN` and exit code 0.
