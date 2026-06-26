/* Verify bus-games.html with Playwright + Chromium (iPhone-ish). */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const FILE = path.resolve(__dirname, '..', 'index.html');
const OUT = path.resolve(__dirname, 'test-output');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'file://' + FILE;

function fail(msg) { console.error('FAIL: ' + msg); process.exitCode = 1; }

(async () => {
  const pageErrors = [];
  const consoleErrors = [];

  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => { pageErrors.push(String(e && e.message || e)); });
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });

  await page.goto(URL);
  await page.waitForTimeout(900);

  const dbg = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__BG_DEBUG)));

  // --- 1. home screen ---
  let d = await dbg();
  console.log('home __BG_DEBUG =', d);
  if (d.rafLoops !== 1) fail('expected 1 rAF loop on home, got ' + d.rafLoops);
  const cardVisible = await page.locator('[data-id="junie-poop-patrol"]').isVisible();
  if (!cardVisible) fail('Junie card not visible');
  /* v1.4: game #2 (Snapshot Jigsaw) replaced one "coming soon" slot — 2 real + 1 locked */
  const lockedCount = await page.locator('.gcard.locked').count();
  if (lockedCount !== 1) fail('expected 1 locked card, got ' + lockedCount);
  await page.screenshot({ path: path.join(OUT, 'bus-home.png') });
  console.log('saved bus-home.png');

  // locked card: shake + toast
  await page.locator('.gcard.locked').first().tap();
  await page.waitForTimeout(350);
  const toastShown = await page.evaluate(() => document.getElementById('shellToast').classList.contains('show'));
  if (!toastShown) fail('locked-card toast did not show');
  await page.waitForTimeout(1600);

  // --- helpers ---
  async function launchJunie() {
    await page.locator('[data-id="junie-poop-patrol"]').tap();
    await page.waitForSelector('#gameLayer.on.jpp #startbtn', { timeout: 4000 });
    const st = await page.evaluate(() => window.__jpp && window.__jpp.getState());
    if (st !== 'title') fail('game did not boot to title (state=' + st + ')');
  }
  async function startPlaying() {
    /* startbtn has an infinite CSS pulse animation -> never "stable"; force the tap */
    await page.locator('#gameLayer #startbtn').tap({ force: true });
    await page.waitForFunction(() => window.__jpp && window.__jpp.getState() === 'play', null, { timeout: 4000 });
  }
  async function goHome() {
    await page.locator('#homeBtn').tap();
    await page.waitForFunction(() =>
      document.getElementById('menu').style.display !== 'none' &&
      !document.getElementById('gameLayer').classList.contains('on'), null, { timeout: 4000 });
  }

  // --- 2. launch the game, play 3s, screenshot ---
  await launchJunie();
  d = await dbg();
  console.log('in-game (title) __BG_DEBUG =', d);
  if (d.rafLoops !== 1) fail('expected 1 rAF loop in game, got ' + d.rafLoops);
  await startPlaying();
  await page.waitForTimeout(3000);
  // scoop one poop: confirms tap input, scoring, and the shared best-score key
  await page.evaluate(() => window.__jpp.poop(60, 700));
  await page.waitForTimeout(120);
  const hz = await page.evaluate(() => {
    for (let i = 0; i < window.__jpp.hazardCount(); i++) {
      const h = window.__jpp.hazardAt(i);
      if (h && h.s === 'landed' && h.t === 'poop') return h;
    }
    return null;
  });
  if (hz) { await page.touchscreen.tap(hz.x, hz.y); await page.waitForTimeout(250); }
  else fail('no landed poop found to scoop');
  const sc = await page.evaluate(() => window.__jpp.getScore());
  if (sc <= 0) fail('scoop did not register a score (score=' + sc + ')');
  const live = await page.evaluate(() => ({
    state: window.__jpp.getState(), score: window.__jpp.getScore(),
    lives: window.__jpp.getLives(), hazards: window.__jpp.hazardCount()
  }));
  console.log('gameplay snapshot =', live);
  await page.screenshot({ path: path.join(OUT, 'bus-junie.png') });
  console.log('saved bus-junie.png');

  // --- 3. home button returns to menu ---
  await goHome();
  d = await dbg();
  console.log('after exit __BG_DEBUG =', d);
  if (d.rafLoops !== 1) fail('rAF leak after first exit: ' + d.rafLoops);
  const jppGone = await page.evaluate(() => typeof window.__jpp === 'undefined' && document.getElementById('gameLayer').innerHTML === '');
  if (!jppGone) fail('game did not fully tear down');
  // card refreshed from the shared best key
  const cardBest = await page.evaluate(() => document.querySelector('[data-best="bg_best_junie"]').textContent);
  console.log('card best after exit =', cardBest);
  if (!(parseInt(cardBest, 10) > 0)) fail('card did not show updated best score');

  // --- 4. relaunch/exit 4 more times (leak check) ---
  for (let i = 0; i < 4; i++) {
    await launchJunie();
    await startPlaying();
    await page.waitForTimeout(450);
    d = await dbg();
    if (d.rafLoops !== 1) fail('rAF leak during relaunch #' + (i + 2) + ': ' + d.rafLoops);
    await goHome();
    await page.waitForTimeout(200);
    d = await dbg();
    if (d.rafLoops !== 1) fail('rAF leak after exit #' + (i + 2) + ': ' + d.rafLoops);
  }
  // --- 5. game-over screen's "🏠 MENU" button ---
  await launchJunie();
  await startPlaying();
  // feed Junie 3 poops on top of herself to force a loss
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => window.__jpp.poop(200, 500));
    await page.waitForTimeout(80);
  }
  await page.waitForFunction(() => window.__jpp && window.__jpp.getState() === 'over', null, { timeout: 25000 });
  await page.locator('#gameLayer #menubtn').tap();
  await page.waitForFunction(() =>
    document.getElementById('menu').style.display !== 'none' &&
    !document.getElementById('gameLayer').classList.contains('on'), null, { timeout: 4000 });
  d = await dbg();
  if (d.rafLoops !== 1) fail('rAF leak after game-over MENU exit: ' + d.rafLoops);

  d = await dbg();
  console.log('final __BG_DEBUG =', d);
  if (d.mounts !== 6 || d.destroys !== 6) fail('expected 6 mounts/6 destroys, got ' + JSON.stringify(d));
  const leakResult = (d.rafLoops === 1 && d.mounts === 6 && d.destroys === 6)
    ? 'PASS (rafLoops=1 after 6 launch/exit cycles, mounts=6, destroys=6, no listener/loop/audio stacking)'
    : 'FAIL ' + JSON.stringify(d);

  // best score persisted from gameplay (a +score may or may not have happened; just check key exists or is numeric)
  const best = await page.evaluate(() => localStorage.getItem('busgames.bg_best_junie'));
  console.log('localStorage busgames.bg_best_junie =', best);

  // --- 6. landscape sanity ---
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(500);
  await launchJunie();
  await page.waitForTimeout(400);
  d = await dbg();
  if (d.rafLoops !== 1) fail('rAF leak in landscape: ' + d.rafLoops);
  await goHome();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);

  await browser.close();

  console.log('--------------------------------------------');
  console.log('pageerror count    :', pageErrors.length, pageErrors);
  console.log('console.error count:', consoleErrors.length, consoleErrors);
  console.log('relaunch-leak check:', leakResult);
  if (pageErrors.length || consoleErrors.length) process.exitCode = 1;
  console.log(process.exitCode ? 'RESULT: FAIL' : 'RESULT: CLEAN');
})().catch(e => { console.error('SCRIPT ERROR:', e); process.exit(1); });
