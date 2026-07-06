# Bus Games — verification suite

Seven standalone Playwright scripts that load `../index.html` over `file://` in headless
Chromium (iPhone-ish viewport, touch enabled) and assert on the live page, plus one
pure-node oracle (`perft-oracle.js`) that needs no browser. Every script exits non-zero
on any failed check, any `pageerror`, or any `console.error`.
Screenshots and other artifacts are written to `tests/test-output/` (gitignored).

| Script | What it proves |
| --- | --- |
| `verify-bus-games.js` | Shell + registry: home screen, locked cards, launch/exit teardown (1 rAF loop, mounts === destroys over 6 cycles), scoring, best-score persistence, landscape sanity. |
| `verify-audio.js` | Exactly ONE shared AudioContext, lazy unlock on the first realistic tap, the silent keep-alive `<audio>`, mute toggle + persistence, and OfflineAudioContext renders proving the honk/grunt graphs make real signal. |
| `verify-day.js` | Days-as-levels: DAY 1 tuning, day-progress HUD, end-of-day dusk cutscene (survives `visibilitychange`), recap card, DAY 2 strictly harder, end-of-day whistle, best-day persistence. |
| `verify-pathing.js` | v1.3 dog pathing: chairs merge into ONE convex capsule, no hazard lands inside an obstacle, no dog ever sticks > 1.5 s, Ollie escapes when force-placed between the chairs, and the "I'M AM GUARDING THE HOUSE" gag + boof bark. |
| `verify-jigsaw.js` | v1.4 Snapshot Jigsaw (47 checks): the new card + exactly one locked slot, zero network primitives in the source, the first-run screen + hidden file input, the motion pill honestly reporting blocked/unsupported, a 12-piece dogs round, a REAL pointer drag that snaps + locks + plays the click, win + `snap_best_12` persistence, 5 clean launch/exit cycles (rafLoops stays 1), synthetic-devicemotion tilt (locked pieces never move) and shake-to-scramble, a 48-piece + physics perf gate (< 80 ms/frame), and the full photo pipeline via `setInputFiles` with 2 generated JPEGs. |
| `perft-oracle.js` | **NOT a Playwright test — the ground truth.** A second, INDEPENDENT implementation of Los Alamos chess (10×10 mailbox + guard ring, make/unmake, legality by FULL opponent-move enumeration, internally cross-checked against its own ray scan at EVERY node). `node perft-oracle.js` prints the perft table for the start position + 7 hand-built FENs; `node perft-oracle.js "<fen>" <depth>` prints a perft + divide for any position. Any rules change in game #3 must be re-derived through this file. |
| `verify-chess.js` | v1.5 Yard Chess (87 checks): the in-page engine's perft(1..4) must EQUAL the freshly-derived oracle numbers AND the hardcoded regression values on the Los Alamos start (**10, 100, 1212, 14332**) + 7 more positions; 14 rules unit positions (pin → 0 knight moves, check → only evasions, promotion → Q/R/N only and the chosen piece appears, mate-in-0, stalemate, K-vs-K + K+N-vs-K material draws, 60-move rule, threefold after exactly 8 shuffles); the AI finding 3 oracle-verified mate-in-1s 9/9 at Good Dog and taking a hanging queen; 20 full AI-vs-AI games at Pup (60 ms) with EVERY move asserted in `legalMoves()` before applying (0 illegal / 0 exceptions over 1300+ moves); the full UI flow (menu card → setup → Junie+Pup → START → 24 pieces → tap a pawn → dot count === engine count → tap a destination → AI reply < 5 s → Undo → exact pre-move FEN → tap-drag a capture → win overlay + `ych_w_pup` / `ych_wins` increment); a Top Dog frame-gap perf gate (`__BG_DEBUG.ychMaxFrameMs` < 80 ms); 4 clean launch/exit cycles; and games #1 + #2 still launching. |
| `verify-dogpile.js` | v1.6 Dog Pile (49 checks): the new card + exactly one locked slot (4 real cards); a synthetic relative TOUCH drag (down, N moves, up) that moves the sleeper in the drag direction and can never push it off the mattress; a real spawned leap with the paw-print reticle; forced attach → temperature strictly rising over 2.5 s + max drag speed dropped; `dgpShake()` → temperature strictly falling over 2.5 s and never below 98.6; a GENUINE ≥10-reversal pointer scribble that detaches a dog through the real wiggle detector (no debug shake); the neighbor's muffled "(through the wall)" DOM bubble + the non-attached-dog 1.2 s freeze (velocity ~0); `dgpEndNight()` → morning panel → NIGHT 2 strictly harder (`spawnInterval` ↓, `maxDogs` ↑); a 4-dog + particles 5 s perf gate (`__BG_DEBUG.dgpMaxFrameMs` < 80 ms, measured ~17 ms); the 100.0 °F lose overlay + `dgp_best_night` / `dgp_best_score` persistence; teardown (all `dgp*` hooks deleted, `rafLoops` stays 1 over repeated launch/exit); and games #1 #2 #3 still launching. |

## Setup (once)

Chromium is preinstalled at `/opt/pw-browsers` (revision 1194, which matches
`playwright@1.56.1` pinned in `package.json`). You only need the Playwright library:

```sh
cd tests
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install
```

## Run

All seven, in sequence (the one-liner — this is what was verified):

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
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node verify-chess.js
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node verify-dogpile.js
```

The chess perft oracle alone (no browser, no env var — prints the agreed perft table):

```sh
node perft-oracle.js
```

`PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers` is required: it points Playwright at the
preinstalled Chromium instead of trying to download one. A passing run ends with
`RESULT: CLEAN` / `RESULT: ALL CLEAN` and exit code 0.
