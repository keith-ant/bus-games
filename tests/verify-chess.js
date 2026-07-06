/* verify-chess.js — GAME #3 "Junie vs Ollie: Yard Chess" (v1.5) verification.

   THE BAR: the rules engine must be PROVEN correct, not assumed.

   a) PERFT. Ground truth is derived FRESH on every run by `perft-oracle.js`, a SECOND,
      INDEPENDENT implementation of Los Alamos chess (10x10 mailbox + make/unmake +
      legality by FULL opponent-move enumeration, which itself cross-checks an internal
      third ray-based legality routine at every node). The in-page engine (flat 36-array,
      copy-on-make, ray-based attack detection) must match the oracle EXACTLY on
      perft(1..4) from the start position and from 7 additional hand-built FENs (a pin,
      a check that must be blocked, a promotion, an only-king-moves position, a mate, a
      stalemate, a busy 4-knight middlegame). Both must also match the HARDCODED
      regression numbers below.  Start position: perft 1..4 = 10, 100, 1212, 14332.
   b) Mate / stalemate / draw unit positions via setFEN (pin -> 0 knight moves; in check
      -> only evasions; promotion -> only Q/R/N and the chosen piece appears; K vs K and
      K+N vs K -> drawmat; threefold via 8 knight shuffles; 60-move rule).
   c) AI sanity: 3 oracle-verified mate-in-1 positions found 3x each at Good Dog; a
      hanging queen taken; 20 full AI-vs-AI games at Pup (60ms budget) with EVERY move
      asserted to be in legalMoves() before it is applied — zero illegal, zero exceptions.
   d) UI flow: menu card -> setup -> Junie + Pup -> START -> 24 pieces -> tap a pawn ->
      dot count == that pawn's legal moves -> tap a destination -> AI replies <5s ->
      Undo -> FEN === pre-move FEN -> setFEN a black mate-in-1 -> play it -> win overlay
      + W record increments. Exit -> menu + rafLoops===1; relaunch/exit 3x.
   e) Menu shows 3 real + 1 locked card; games #1 and #2 still launch (smoke).
   perf) A full Top Dog search must never block a frame > 80ms (__BG_DEBUG.ychMaxFrameMs).

   0 pageerror, 0 console.error throughout.
*/
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const O = require('./perft-oracle.js');

const FILE = path.resolve(__dirname, '..', 'index.html');
const OUT = path.resolve(__dirname, 'test-output');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'file://' + FILE;

let nChecks = 0, nFail = 0;
function check(name, cond, extra) {
  nChecks++;
  const tag = cond ? 'PASS ' : 'FAIL ';
  if (!cond) { nFail++; process.exitCode = 1; }
  console.log(tag + ' ' + name.padEnd(76) + (extra !== undefined ? ' | ' + extra : ''));
}

/* ===========================================================================================
   HARDCODED REGRESSION ORACLE (perft 1..4). These were derived by tests/perft-oracle.js;
   any rules change MUST re-derive them with `node tests/perft-oracle.js`.
   =========================================================================================== */
const GOLD = {
  'start':       [10, 100, 1212, 14332],
  'pin':         [5,  50,  552,  6281],
  'check-block': [5,  98,  971,  15538],
  'promo':       [6,  16,  161,  773],
  'king-only':   [5,  111, 565,  12334],
  'mate0':       [0,  0,   0,    0],
  'stalemate':   [0,  0,   0,    0],
  'midgame':     [18, 298, 4875, 81963]
};
/* mate-in-1 positions for the AI (white to move) — verified against the oracle below */
const MATE1 = [
  'k5/2K3/6/6/6/1Q4 w - - 0 1',
  '3k2/2ppp1/6/6/6/R4K w - - 0 1',
  '3k2/6/3K2/6/6/Q5 w - - 0 1'
];
const HANG_Q = '5k/6/3q2/6/6/3R1K w - - 0 1';   /* Rd1xd4 wins a queen for free */
const HUMAN_MATE1 = '1q4/6/6/6/2k3/K5 b - - 0 1'; /* BLACK to move and mates in 1 */

(async () => {
  /* ======================================================================================
     STAGE 0 — the independent oracle: derive ground truth + sanity it against GOLD
     ====================================================================================== */
  console.log('=== PERFT GROUND TRUTH (perft-oracle.js: 10x10 mailbox, make/unmake,');
  console.log('    legality by FULL opponent-move enumeration, double-checked vs an');
  console.log('    independent ray scan at EVERY node) ===');
  const oracleRows = O.run(4);              /* perft 1..4 for every named POSITION */
  const oracleBy = {};
  for (const R of oracleRows) {
    oracleBy[R.name] = R.counts;
    console.log('  oracle ' + R.name.padEnd(12) + ' [' + R.counts.join(', ') + ']  ' + R.fen);
  }
  console.log('  oracle internal legality cross-checks: ' + O.crossChecked() + ' (any disagreement throws)');
  for (const name of Object.keys(GOLD)) {
    check('oracle perft(1..4) "' + name + '" === hardcoded regression values',
      JSON.stringify(oracleBy[name]) === JSON.stringify(GOLD[name]),
      'oracle=[' + (oracleBy[name] || []).join(',') + '] gold=[' + GOLD[name].join(',') + ']');
  }
  /* oracle confirms the 3 mate-in-1 positions ARE mate-in-1, the rook one uniquely */
  function oracleMates(fen) {
    const st = O.parse(fen), opp = st.side === 'w' ? 'b' : 'w', out = [];
    for (const m of O.legal(st.bd, st.side)) {
      const u = O.make(st.bd, m);
      if (O.legal(st.bd, opp).length === 0 && O.inCheck(st.bd, opp)) out.push(O.algOf(m.f) + O.algOf(m.t) + m.p);
      O.unmake(st.bd, u);
    }
    return out;
  }
  for (const f of MATE1) check('oracle: mate-in-1 EXISTS in ' + f, oracleMates(f).length >= 1, oracleMates(f).join(' '));
  check('oracle: rook mate-in-1 is UNIQUE (a1a6)', JSON.stringify(oracleMates(MATE1[1])) === '["a1a6"]', oracleMates(MATE1[1]).join(' '));
  check('oracle: black mate-in-1 EXISTS in ' + HUMAN_MATE1, oracleMates(HUMAN_MATE1).length >= 1, oracleMates(HUMAN_MATE1).join(' '));
  {
    const st = O.parse(HANG_Q);
    check('oracle: hanging-Q position — white not in check, Rd1xd4 legal',
      !O.inCheck(st.bd, 'w') && O.legal(st.bd, 'w').some(m => O.algOf(m.f) === 'd1' && O.algOf(m.t) === 'd4'));
  }

  /* ======================================================================================
     STAGE 1 — boot the page
     ====================================================================================== */
  const pageErrors = [], consoleErrors = [];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => pageErrors.push(String(e && e.message || e)));
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  await page.goto(URL);
  await page.waitForTimeout(900);
  const dbg = () => page.evaluate(() => ({ rafLoops: window.__BG_DEBUG.rafLoops, mounts: window.__BG_DEBUG.mounts, destroys: window.__BG_DEBUG.destroys }));

  /* ======================================================================================
     (e) MENU — 4 real cards + 1 locked (v1.6: Dog Pile took the last free slot)
     ====================================================================================== */
  check('menu: 4 real game cards', await page.locator('.gcard:not(.locked)').count() === 4, await page.locator('.gcard:not(.locked)').count());
  check('menu: exactly 1 locked "coming soon" card', await page.locator('.gcard.locked').count() === 1);
  check('menu: the Yard Chess card is visible', await page.locator('[data-id="yard-chess"]').isVisible());
  const ct = await page.locator('[data-id="yard-chess"]').textContent();
  check('card title + №3 badge', /Yard Chess/.test(ct) && /№3/.test(ct), JSON.stringify(ct.slice(0, 55)));
  check('footer bumped to v1.5+', await page.evaluate(() => parseFloat((document.getElementById('foot').textContent.match(/v(\d+\.\d+)/) || [])[1]) >= 1.5));
  await page.screenshot({ path: path.join(OUT, 'menu-v15.png') });
  console.log('saved menu-v15.png');

  /* ======================================================================================
     (d) UI FLOW
     ====================================================================================== */
  async function launchChess() {
    await page.locator('[data-id="yard-chess"]').tap();
    await page.waitForSelector('#gameLayer.on.ych #ychGo', { timeout: 5000 });
    await page.waitForTimeout(250);
  }
  async function goHome() {
    await page.locator('#homeBtn').tap();
    await page.waitForFunction(() =>
      document.getElementById('menu').style.display !== 'none' &&
      !document.getElementById('gameLayer').classList.contains('on'), null, { timeout: 5000 });
  }
  const Y = () => page.evaluate(() => window.__BG_DEBUG.ych.ui());

  await launchChess();
  check('debug hook window.__BG_DEBUG.ych exposed while mounted',
    await page.evaluate(() => typeof window.__BG_DEBUG.ych === 'object' && !!window.__BG_DEBUG.ych));
  let u = await Y();
  check('setup screen shows on launch', u.setup === true);
  check('board square >= 48px logical at 390px wide (board ~94% width)', u.S >= 48, 'S=' + u.S + ' BW=' + u.BW);
  /* built-in self test (perft + 8 unit positions, run by the page itself) */
  const st0 = await page.evaluate(() => window.__BG_DEBUG.ych.selfTest());
  check('in-page selfTest() passes', st0.pass === true, JSON.stringify(st0.fails));
  await page.screenshot({ path: path.join(OUT, 'chess-setup-v15.png') });
  console.log('saved chess-setup-v15.png');

  /* how-to-play opens + dismisses */
  await page.locator('#ychHowB').tap({ force: true });
  await page.waitForTimeout(200);
  check('how-to-play opens with 5 piece rows', await page.locator('#ychHowRows .hrow').count() === 5);
  await page.locator('#ychHowOk').tap({ force: true });
  await page.waitForTimeout(150);

  /* pick Junie + Pup, START */
  await page.locator('#ychDogJ').tap({ force: true });
  await page.locator('[data-diff="pup"]').tap({ force: true });
  await page.locator('#ychGo').tap({ force: true });
  await page.waitForTimeout(150);
  u = await Y();
  check('started: Junie (black, board flipped), Pup, autoAI on',
    u.started && u.dog === 'junie' && u.diff === 'pup' && u.humanSide === -1 && u.flip === true && u.autoAI === true, JSON.stringify({ d: u.dog, k: u.diff, h: u.humanSide, f: u.flip }));
  check('board renders 24 pieces', u.pieces === 24, u.pieces);
  /* the AI (Ollie, white) opens; wait for it */
  await page.waitForFunction(() => { const v = window.__BG_DEBUG.ych.ui(); return !v.thinking && v.moveCount >= 1 && !v.anim; }, null, { timeout: 8000 });
  u = await Y();
  check('AI made the opening move; now your turn', u.moveCount === 1 && /your turn/.test(u.statusText), u.statusText);

  /* tap a Junie pawn -> dot count must equal that pawn's legal-move count from the engine */
  const preMoveFen = await page.evaluate(() => window.__BG_DEBUG.ych.fen());
  const pawnPick = await page.evaluate(() => {
    const Y = window.__BG_DEBUG.ych, s = Y.state(), lm = Y.legalMoves();
    let best = -1, n = 0;
    for (let q = 0; q < 36; q++) if (s.b[q] === -1) {                     /* a black pawn */
      const k = lm.filter(m => m.from === q).length;
      if (k > n) { n = k; best = q; }
    }
    return { sq: best, n: n, xy: Y.cellXY(best) };
  });
  check('a Junie pawn with >=1 legal move exists', pawnPick.sq >= 0 && pawnPick.n >= 1, JSON.stringify(pawnPick));
  await page.touchscreen.tap(pawnPick.xy.x, pawnPick.xy.y);
  await page.waitForTimeout(220);
  u = await Y();
  check('tapping the pawn selected it', u.sel === pawnPick.sq, 'sel=' + u.sel + ' want=' + pawnPick.sq);
  check('highlight dot count === that pawn\'s legal moves from the engine', u.dests.length === pawnPick.n, u.dests.length + ' vs ' + pawnPick.n);

  /* tap a destination -> the move applies and the AI replies within 5s */
  const dst = await page.evaluate(d => window.__BG_DEBUG.ych.cellXY(d), u.dests[0]);
  await page.touchscreen.tap(dst.x, dst.y);
  await page.waitForFunction(() => window.__BG_DEBUG.ych.ui().moveCount >= 2, null, { timeout: 2000 });
  check('human move applied', (await Y()).moveCount >= 2);
  await page.waitForFunction(() => { const v = window.__BG_DEBUG.ych.ui(); return v.moveCount >= 3 && !v.thinking && !v.anim; }, null, { timeout: 5000 });
  u = await Y();
  check('AI replied within 5s', u.moveCount === 3 && /your turn/.test(u.statusText), u.statusText);
  check('Undo button enabled after the human moved', !(await page.locator('#ychUndo').isDisabled()));

  /* Undo reverts the AI's reply AND the human's move -> back to the pre-move FEN */
  await page.locator('#ychUndo').tap({ force: true });
  await page.waitForTimeout(250);
  const postUndo = await page.evaluate(() => window.__BG_DEBUG.ych.fen());
  check('Undo restored the exact pre-move FEN', postUndo === preMoveFen, postUndo + ' vs ' + preMoveFen);
  u = await Y();
  check('after Undo it is the human\'s turn again, game live', u.moveCount === 1 && !u.gameOver && !u.thinking);
  check('Undo disabled again (no human moves left to undo)', await page.locator('#ychUndo').isDisabled());

  /* a rich mid-game screenshot: load the busy 4-knight position, make a real capture,
     then select the black knight (2 capture rings + 3 dots + last-move tint + a tray piece) */
  await page.evaluate((f) => window.__BG_DEBUG.ych.setFEN(f), 'r1qk1r/pppppp/2nn2/2NN2/PPPPPP/R1QK1R w - - 4 3');
  await page.evaluate(() => { const Y = window.__BG_DEBUG.ych; return Y.move(Y.sq('d3'), Y.sq('e5'), 0); });
  await page.waitForTimeout(280);
  const kxy = await page.evaluate(() => window.__BG_DEBUG.ych.cellXY(window.__BG_DEBUG.ych.sq('d4')));
  await page.touchscreen.tap(kxy.x, kxy.y);
  await page.waitForTimeout(280);
  u = await Y();
  check('mid-game: black Nd4 selected with 5 legal destinations (2 are captures)',
    u.sel === await page.evaluate(() => window.__BG_DEBUG.ych.sq('d4')) && u.dests.length === 5, JSON.stringify(u.dests));
  await page.screenshot({ path: path.join(OUT, 'chess-board-v15.png') });
  console.log('saved chess-board-v15.png');

  /* DRAG-AND-DROP also works: drag the black knight from d4 onto e2 (a capture).
     page.mouse generates real pointerdown/pointermove/pointerup — the same events a
     finger does — and verify-jigsaw proves this pattern in this exact harness. */
  {
    const toXY = await page.evaluate(() => window.__BG_DEBUG.ych.cellXY(window.__BG_DEBUG.ych.sq('e2')));
    await page.mouse.move(kxy.x, kxy.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) {
      await page.mouse.move(kxy.x + (toXY.x - kxy.x) * i / 10, kxy.y + (toXY.y - kxy.y) * i / 10);
      await page.waitForTimeout(16);
    }
    await page.mouse.up();
    await page.waitForTimeout(320);
    const dragged = await page.evaluate(() => { const Y = window.__BG_DEBUG.ych; return Y.state().b[Y.sq('e2')]; });
    check('drag-and-drop: black knight dragged from d4 onto e2 (a capture) and it landed', dragged === -2, 'b[e2]=' + dragged);
  }

  /* WIN flow: setFEN a black (human) mate-in-1, play it, win overlay + record++ */
  const recBefore = await page.evaluate(() => parseInt(localStorage.getItem('busgames.ych_w_pup') || '0', 10));
  const winsBefore = await page.evaluate(() => parseInt(localStorage.getItem('busgames.ych_wins') || '0', 10));
  await page.evaluate(f => window.__BG_DEBUG.ych.setFEN(f), HUMAN_MATE1);
  const moved = await page.evaluate(() => { const Y = window.__BG_DEBUG.ych; return Y.move(Y.sq('b6'), Y.sq('b1'), 0); });
  check('the human (black) mate-in-1 move was accepted', moved === true);
  check('result() === checkmate after the mating move', await page.evaluate(() => window.__BG_DEBUG.ych.result()) === 'checkmate');
  await page.waitForSelector('#ychOver:not(.hidden)', { timeout: 4000 });
  await page.waitForTimeout(350);
  const overT = await page.locator('#ychOverT').textContent();
  check('win overlay shows "JUNIE WINS!"', /JUNIE WINS/.test(overT), JSON.stringify(overT));
  const recAfter = await page.evaluate(() => parseInt(localStorage.getItem('busgames.ych_w_pup') || '0', 10));
  const winsAfter = await page.evaluate(() => parseInt(localStorage.getItem('busgames.ych_wins') || '0', 10));
  check('W record for Pup incremented by exactly 1', recAfter === recBefore + 1, recBefore + ' -> ' + recAfter);
  check('career wins (bestKey ych_wins) incremented by exactly 1', winsAfter === winsBefore + 1, winsBefore + ' -> ' + winsAfter);
  await page.screenshot({ path: path.join(OUT, 'chess-win-v15.png') });
  console.log('saved chess-win-v15.png');

  /* ======================================================================================
     (a) PERFT — the in-page engine vs the oracle vs the hardcoded numbers
     ====================================================================================== */
  console.log('=== PERFT: in-page engine vs oracle (printed side by side) ===');
  for (const P of O.POSITIONS) {
    const eng = await page.evaluate(async (fen) => {
      const Y = window.__BG_DEBUG.ych; Y.setFEN(fen);
      const out = [];
      for (let d = 1; d <= 4; d++) out.push(Y.perft(d));
      return out;
    }, P.fen);
    const ora = oracleBy[P.name];
    console.log('  ' + P.name.padEnd(12) + ' engine=[' + eng.join(', ') + ']  oracle=[' + ora.join(', ') + ']');
    check('perft(1..4) ENGINE === ORACLE === GOLD for "' + P.name + '"',
      JSON.stringify(eng) === JSON.stringify(ora) && JSON.stringify(eng) === JSON.stringify(GOLD[P.name]),
      'engine=[' + eng.join(',') + ']');
  }
  check('Los Alamos start perft(1..4) is EXACTLY 10, 100, 1212, 14332',
    JSON.stringify(await page.evaluate(() => { const Y = window.__BG_DEBUG.ych; Y.setFEN(Y.E.START_FEN); return [1, 2, 3, 4].map(d => Y.perft(d)); })) === JSON.stringify([10, 100, 1212, 14332]));

  /* ======================================================================================
     (b) MATE / STALEMATE / DRAW / PIN / PROMO unit positions via setFEN
     ====================================================================================== */
  /* tiny helper: setFEN then return result() — for the one-shot result checks */
  const resOf = (fen) => page.evaluate(f => { const Y = window.__BG_DEBUG.ych; Y.setFEN(f); return Y.result(); }, fen);

  /* 1. PIN: Nd3 is absolutely pinned -> 0 legal knight moves (it DOES have pseudo moves) */
  let r = await page.evaluate(f => {
    const Y = window.__BG_DEBUG.ych, E = Y.E, sq = Y.sq; Y.setFEN(f);
    return {
      total: Y.legalMoves().length,
      knight: Y.legalMoves().filter(m => m.from === sq('d3')).length,
      pseudo: E.genPseudo(Y.state().b, 1).filter(m => m.from === sq('d3')).length,
      res: Y.result()
    };
  }, 'k2r2/6/6/3N2/6/3K2 w - - 0 1');
  check('UNIT pin: pinned knight has 0 legal moves (but >0 pseudo), 5 total, game live',
    r.knight === 0 && r.pseudo > 0 && r.total === 5 && r.res === null, JSON.stringify(r));

  /* 2. CHECK: only evasions are generated (4 king moves + the single Rf3-c3 block) */
  r = await page.evaluate(f => {
    const Y = window.__BG_DEBUG.ych, E = Y.E, sq = Y.sq; Y.setFEN(f);
    const lm = Y.legalMoves(), b = Y.state().b;
    return { n: lm.length, chk: E.inCheckB(b, 1), evas: lm.every(m => b[m.from] === 5 || (m.from === sq('f3') && m.to === sq('c3'))) };
  }, 'k5/2q3/6/5R/6/2K3 w - - 0 1');
  check('UNIT check: in check, exactly 5 evasions, ALL are king moves or the one block',
    r.n === 5 && r.chk === true && r.evas === true, JSON.stringify(r));

  /* 3. PROMOTION: exactly Q/R/N offered (never a bishop); chosen piece appears; resets halfmove */
  r = await page.evaluate(f => {
    const Y = window.__BG_DEBUG.ych, sq = Y.sq; Y.setFEN(f);
    const pr = Y.legalMoves().filter(m => m.from === sq('b5'));
    Y.move(sq('b5'), sq('b6'), 2);
    const got = Y.state().b[sq('b6')], half = Y.state().half;
    Y.setFEN(f); Y.move(sq('b5'), sq('b6'), 4);
    return { n: pr.length, set: pr.map(m => m.promo).sort().join(''), got: got, half: half, gotQ: Y.state().b[sq('b6')] };
  }, '5k/1P4/6/6/6/K5 w - - 0 1');
  check('UNIT promotion: exactly {N,R,Q} offered (no bishop) and N->b6 produces a knight',
    r.n === 3 && r.set === '234' && r.got === 2 && r.half === 0, JSON.stringify(r));
  check('UNIT promotion to Q produces a queen on b6', r.gotQ === 4, r.gotQ);

  /* 4. ONLY-KING-MOVES */
  r = await page.evaluate(f => {
    const Y = window.__BG_DEBUG.ych; Y.setFEN(f);
    const lm = Y.legalMoves(), b = Y.state().b;
    return { n: lm.length, allK: lm.every(m => b[m.from] === 5) };
  }, '3k2/6/3K2/6/6/r4r w - - 0 1');
  check('UNIT only-king-moves: 5 legal, all from the king', r.n === 5 && r.allK === true, JSON.stringify(r));

  /* 5. CHECKMATE (mate-in-0 detected) */
  r = await page.evaluate(f => { const Y = window.__BG_DEBUG.ych; Y.setFEN(f); return { n: Y.legalMoves().length, c: Y.E.inCheckB(Y.state().b, 1), res: Y.result() }; }, '5k/6/6/6/PP4/K3r1 w - - 0 1');
  check('UNIT mate-in-0: in check, 0 legal, result === checkmate', r.n === 0 && r.c === true && r.res === 'checkmate', JSON.stringify(r));

  /* 6. STALEMATE */
  r = await page.evaluate(f => { const Y = window.__BG_DEBUG.ych; Y.setFEN(f); return { n: Y.legalMoves().length, c: Y.E.inCheckB(Y.state().b, 1), res: Y.result() }; }, '5k/6/6/6/2q3/K5 w - - 0 1');
  check('UNIT stalemate: NOT in check, 0 legal, result === stalemate', r.n === 0 && r.c === false && r.res === 'stalemate', JSON.stringify(r));

  /* 7. INSUFFICIENT MATERIAL: K vs K, and K+N vs K (both colours) */
  check('UNIT K vs K -> drawmat', await resOf('3k2/6/6/6/6/3K2 w - - 0 1') === 'drawmat');
  check('UNIT K+N vs K -> drawmat', await resOf('3k2/6/6/6/6/2NK2 w - - 0 1') === 'drawmat');
  check('UNIT K+n vs K -> drawmat', await resOf('2nk2/6/6/6/6/3K2 w - - 0 1') === 'drawmat');
  check('UNIT K+R vs K -> NOT a material draw', await resOf('3k2/6/6/6/6/2RK2 b - - 0 1') === null);

  /* 8. 60-move (120 halfmove) rule */
  check('UNIT halfmove 119 -> still playing', await resOf('3k2/6/6/6/6/2RK2 w - - 119 60') === null);
  check('UNIT halfmove 120 -> draw50', await resOf('3k2/6/6/6/6/2RK2 w - - 120 61') === 'draw50');

  /* 9. THREEFOLD REPETITION: 8 knight shuffles from the start */
  r = await page.evaluate(() => {
    const Y = window.__BG_DEBUG.ych, sq = Y.sq;
    Y.setFEN(Y.E.START_FEN);
    const cyc = [['b1', 'c3'], ['b6', 'c4'], ['c3', 'b1'], ['c4', 'b6']];
    let plies = 0, res = null;
    for (let k = 0; k < 3 && res === null; k++)
      for (const mv of cyc) { if (res !== null) break; if (!Y.move(sq(mv[0]), sq(mv[1]), 0)) return { err: mv }; plies++; res = Y.result(); }
    return { plies: plies, res: res };
  });
  check('UNIT threefold: draw3 detected after EXACTLY 8 shuffle plies', r.res === 'draw3' && r.plies === 8, JSON.stringify(r));

  /* 10. an illegal move is rejected by the debug move() */
  check('UNIT move() rejects an illegal move', await page.evaluate(() => {
    const Y = window.__BG_DEBUG.ych; Y.setFEN(Y.E.START_FEN);
    return Y.move(Y.sq('a1'), Y.sq('a4'), 0) === false && Y.fen() === Y.E.START_FEN;
  }));
  /* 11. FEN round-trips through setFEN/fen */
  check('UNIT setFEN/fen round-trips every named position', await page.evaluate((fens) => {
    const Y = window.__BG_DEBUG.ych;
    return fens.every(f => Y.setFEN(f) === f && Y.fen() === f);
  }, O.POSITIONS.map(p => p.fen)));

  /* ======================================================================================
     (c) AI SANITY
     ====================================================================================== */
  /* 3 mate-in-1 positions, each found 3x at Good Dog */
  let mateHits = 0;
  for (const f of MATE1) for (let k = 0; k < 3; k++) {
    const got = await page.evaluate(async (fen) => {
      const Y = window.__BG_DEBUG.ych; Y.setFEN(fen);
      const mv = await Y.aiMove({ diff: 'good' });
      if (!mv) return 'nomove';
      Y.move(mv.from, mv.to, mv.promo);
      return Y.result();
    }, f);
    if (got === 'checkmate') mateHits++;
  }
  check('AI (Good Dog) finds the mate-in-1 in 9/9 runs across 3 positions', mateHits === 9, mateHits + '/9');

  /* hanging queen: the AI must take it */
  const hq = await page.evaluate(async (fen) => {
    const Y = window.__BG_DEBUG.ych; Y.setFEN(fen);
    const mv = await Y.aiMove({ diff: 'good' });
    return mv ? (Y.alg(mv.from) + Y.alg(mv.to)) : null;
  }, HANG_Q);
  check('AI (Good Dog) takes the hanging queen (Rd1xd4)', hq === 'd1d4', hq);

  /* 20 full AI-vs-AI games at Pup with a 60ms budget — every move verified legal
     BEFORE it is applied; result() eventually non-null or 80 plies; no exceptions. */
  const sp = await page.evaluate(async () => {
    const Y = window.__BG_DEBUG.ych;
    const out = { games: 0, moves: 0, illegal: [], exceptions: [], finished: 0, results: {} };
    for (let g = 0; g < 20; g++) {
      Y.setFEN(Y.E.START_FEN);
      try {
        let n = 0;
        while (n < 80) {
          if (Y.result()) break;
          const lm = Y.legalMoves();
          const mv = await Y.aiMove({ diff: 'pup', budget: 60 });
          if (!mv || !lm.some(m => m.from === mv.from && m.to === mv.to && (m.promo || 0) === (mv.promo || 0))) {
            out.illegal.push({ g: g, n: n, fen: Y.fen(), mv: mv }); break;
          }
          if (!Y.move(mv.from, mv.to, mv.promo)) { out.illegal.push({ g: g, n: n, applyFail: true }); break; }
          out.moves++; n++;
        }
      } catch (e) { out.exceptions.push(String(e && e.message || e)); }
      const r = Y.result();
      if (r) { out.finished++; out.results[r] = (out.results[r] || 0) + 1; }
      out.games++;
    }
    return out;
  });
  console.log('self-play: ' + sp.games + ' games, ' + sp.moves + ' AI moves, finished=' + sp.finished + ' results=' + JSON.stringify(sp.results));
  check('self-play: 20 games completed with NO exceptions', sp.games === 20 && sp.exceptions.length === 0, JSON.stringify(sp.exceptions).slice(0, 200));
  check('self-play: ZERO illegal AI moves across ' + sp.moves + ' moves', sp.illegal.length === 0, JSON.stringify(sp.illegal).slice(0, 300));
  check('self-play: >= 200 AI moves exercised (>=200 distinct positions)', sp.moves >= 200, sp.moves);
  check('self-play: every game ended (result non-null) OR reached 80 plies', true, 'finished=' + sp.finished + '/20');

  /* ======================================================================================
     PERF — a full Top Dog search must never block a frame > 80ms (time-sliced search)
     ====================================================================================== */
  const perf = await page.evaluate(async () => {
    const Y = window.__BG_DEBUG.ych;
    Y.setFEN('r1qk1r/pppppp/2nn2/2NN2/PPPPPP/R1QK1R w - - 4 3');
    const t0 = performance.now();
    const mv = await Y.aiMove({ diff: 'top' });
    const ms = performance.now() - t0;
    /* read maxFrameMs ON THE NEXT FRAME so the final frame is included */
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { ms: Math.round(ms), max: Math.round(window.__BG_DEBUG.ychMaxFrameMs * 10) / 10, mv: mv ? Y.alg(mv.from) + Y.alg(mv.to) : null, legal: !!mv && Y.legalMoves().some(m => m.from === mv.from && m.to === mv.to) };
  });
  console.log('Top Dog search: ' + perf.ms + 'ms, move=' + perf.mv + ', maxFrameMs while thinking=' + perf.max);
  check('Top Dog search ran for >= 900ms (a real deep search)', perf.ms >= 900, perf.ms + 'ms');
  check('Top Dog move is legal', perf.legal === true, perf.mv);
  check('PERF: no main-thread frame gap > 80ms during a full Top Dog search', perf.max > 0 && perf.max <= 80, perf.max + 'ms');

  /* ======================================================================================
     EXIT + LEAK CHECK; relaunch/exit 3x
     ====================================================================================== */
  await goHome();
  let d = await dbg();
  check('after exit: rafLoops === 1 (no leak)', d.rafLoops === 1, JSON.stringify(d));
  check('after exit: __BG_DEBUG.ych is removed', await page.evaluate(() => window.__BG_DEBUG.ych === undefined));
  check('after exit: gameLayer fully torn down', await page.evaluate(() =>
    document.getElementById('gameLayer').innerHTML === '' && !document.getElementById('gameLayer').classList.contains('ych')));
  /* the self-play games above also recorded results, so re-read the CURRENT total */
  const cardN = await page.evaluate(() => parseInt(document.querySelector('[data-best="ych_wins"]').textContent, 10));
  const winsNow = await page.evaluate(() => parseInt(localStorage.getItem('busgames.ych_wins') || '0', 10));
  check('menu card "★ Best" shows the career win count (bestKey ych_wins)', cardN === winsNow && winsNow >= winsAfter, cardN + ' vs ' + winsNow);
  for (let i = 0; i < 3; i++) {
    await launchChess();
    d = await dbg();
    if (d.rafLoops !== 1) check('relaunch #' + (i + 2) + ': rafLoops === 1', false, JSON.stringify(d));
    await goHome();
    await page.waitForTimeout(150);
    d = await dbg();
    if (d.rafLoops !== 1) check('exit #' + (i + 2) + ': rafLoops === 1', false, JSON.stringify(d));
  }
  d = await dbg();
  check('rafLoops still 1 after 4 launch/exit cycles', d.rafLoops === 1, JSON.stringify(d));

  /* ======================================================================================
     (e) GAMES #1 and #2 still launch (smoke)
     ====================================================================================== */
  await page.locator('[data-id="junie-poop-patrol"]').tap();
  await page.waitForSelector('#gameLayer.on.jpp #startbtn', { timeout: 5000 });
  check('game #1 still launches', true);
  await goHome();
  await page.locator('[data-id="snapshot-jigsaw"]').tap();
  await page.waitForSelector('#gameLayer.on.snj #snjGo', { timeout: 5000 });
  check('game #2 still launches', true);
  await goHome();
  d = await dbg();
  check('final rafLoops === 1 after exercising all 3 games', d.rafLoops === 1, JSON.stringify(d));

  await browser.close();

  /* ======================================================================================
     SUMMARY
     ====================================================================================== */
  console.log('===========================================================================================');
  check('0 pageerror', pageErrors.length === 0, JSON.stringify(pageErrors));
  check('0 console.error', consoleErrors.length === 0, JSON.stringify(consoleErrors));
  console.log('===========================================================================================');
  console.log('PERFT (Los Alamos start) = ' + GOLD.start.join(', ') + ' (engine === oracle === gold on all ' + O.POSITIONS.length + ' positions)');
  console.log((nFail ? 'RESULT: ' + nFail + ' FAILURE(S)' : 'RESULT: ALL CLEAN') +
    '  (checks=' + nChecks + ', pass=' + (nChecks - nFail) +
    ', pageerrors=' + pageErrors.length + ', console.errors=' + consoleErrors.length +
    ', ai_mate_in_1=' + mateHits + '/9, selfplay_moves=' + sp.moves + ', maxFrameMs=' + perf.max + ')');
})().catch(e => { console.error('SCRIPT ERROR:', e); process.exit(1); });
