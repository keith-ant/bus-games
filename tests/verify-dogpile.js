/* verify-dogpile.js — GAME #4 "Dog Pile" (v1.6) verification.
   Drives: menu (4 real cards + 1 locked) -> launch -> NIGHT 1 -> a real spawned leap with
   the paw-print reticle -> a REAL relative touch-drag (player moves with the finger's delta
   and can never leave the mattress) -> [fresh launch] -> forced attach (temp strictly rises,
   max drag speed drops) -> dgpShake (temp strictly cools, floored at 98.6) -> a GENUINE
   rapid pointer scribble that pops the dog off through the real wiggle detector -> the
   neighbor's muffled through-the-wall bubble + the dog freeze -> night progression (morning
   panel, NIGHT 2 strictly harder) -> a 4-dog perf soak (__BG_DEBUG.dgpMaxFrameMs < 80) ->
   the 100.0°F lose overlay + persisted bests -> teardown (rafLoops stays 1 over repeated
   launch/exit) -> games #1 #2 #3 still launch.
   The two separate launches exist because a NIGHT only lasts ~35s of play — the mechanic
   assertions must never race the real end-of-night.
   Debug surface used (all mounted-only, removed on destroy): __BG_DEBUG.dgp{night,temp,
   attached,dogs,playerXY,state,spawnIn,spawnInterval,maxDogs,maxSpeed,bounds,...},
   dgpAttach(), dgpShake(), dgpEndNight(), dgpSetTemp(f), dgpGrunt(), dgpSpawnChaser(),
   dgpMaxFrameMs.
   Screenshots: menu-v16.png, dogpile-play-v16.png, dogpile-pile-v16.png, dogpile-morning-v16.png.
   Run (from tests/): PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node verify-dogpile.js */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const FILE = path.resolve(__dirname, '..', 'index.html');
const OUT = path.resolve(__dirname, 'test-output');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'file://' + FILE;

const rows = [];
function check(name, ok, detail) {
  rows.push({ name, ok: !!ok, detail: String(detail === undefined ? '' : detail) });
  if (!ok) process.exitCode = 1;
}
const inc = (arr) => arr.every((v, i) => i === 0 || v > arr[i - 1]);
const dec = (arr) => arr.every((v, i) => i === 0 || v < arr[i - 1]);

(async () => {
  const pageErrors = [];
  const consoleErrors = [];

  const browser = await chromium.launch({
    executablePath: '/opt/pw-browsers/chromium',
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(String((e && e.message) || e)));
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });

  const dgp = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__BG_DEBUG.dgp)));
  const raf = () => page.evaluate(() => window.__BG_DEBUG.rafLoops);

  async function launchDogPile() {
    await page.locator('[data-id="dog-pile"]').tap();
    await page.waitForSelector('#gameLayer.on.dgp #dgpStart', { timeout: 4000 });
  }
  async function startPlaying() {
    await page.locator('#gameLayer #dgpStart').tap({ force: true });
    await page.waitForFunction(() => window.__BG_DEBUG.dgp && window.__BG_DEBUG.dgp.state === 'play', null, { timeout: 4000 });
  }
  async function goHome() {
    await page.locator('#homeBtn').tap();
    await page.waitForFunction(() =>
      document.getElementById('menu').style.display !== 'none' &&
      !document.getElementById('gameLayer').classList.contains('on'), null, { timeout: 4000 });
  }
  /* down anywhere, N moves, up: the player moves by the finger's DELTA (never under it) */
  async function touchDrag(pts, msBetween) {
    await page.evaluate(async (a) => {
      const pts2 = a.pts, cv = document.querySelector('#gameLayer #dgpcv');
      const mk = (t, x, y) => new PointerEvent(t, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true });
      cv.dispatchEvent(mk('pointerdown', pts2[0][0], pts2[0][1]));
      for (let i = 1; i < pts2.length; i++) {
        cv.dispatchEvent(mk('pointermove', pts2[i][0], pts2[i][1]));
        await new Promise((r) => setTimeout(r, a.ms));
      }
      cv.dispatchEvent(mk('pointerup', pts2[pts2.length - 1][0], pts2[pts2.length - 1][1]));
    }, { pts, ms: msBetween });
  }
  const inBounds = (p, b, eps) => p.x >= b.x - eps && p.x <= b.x + b.w + eps && p.y >= b.y - eps && p.y <= b.y + b.h + eps;

  await page.goto(URL);
  await page.waitForTimeout(800);

  /* ============ 1. menu: 4 real cards + exactly 1 locked; the Dog Pile card ============ */
  const realCount = await page.locator('.gcard:not(.locked)').count();
  const lockedCount = await page.locator('.gcard.locked').count();
  check('menu: 4 real game cards', realCount === 4, String(realCount));
  check('menu: exactly 1 locked "coming soon" card', lockedCount === 1, String(lockedCount));
  const cardTxt = await page.locator('[data-id="dog-pile"]').textContent();
  check('Dog Pile card: title + №4 badge + blurb', /Dog Pile/.test(cardTxt) && /№4/.test(cardTxt) && /100°/.test(cardTxt), JSON.stringify(cardTxt.slice(0, 70)));
  check('footer bumped to v1.6+', await page.evaluate(() => parseFloat((document.getElementById('foot').textContent.match(/v(\d+\.\d+)/) || [])[1]) >= 1.6));
  await page.screenshot({ path: path.join(OUT, 'menu-v16.png') });
  console.log('saved menu-v16.png');

  /* ============ 2. RUN A — launch -> title -> NIGHT 1 board, a real leap, the drag ============ */
  await launchDogPile();
  check('title screen up, 1 rAF loop in game', (await raf()) === 1 && await page.locator('#gameLayer .dt1').isVisible(), '');
  await startPlaying();
  let d = await dgp();
  check('NIGHT 1 board renders (state=play, night=1, temp=98.6, HUD present)',
    d.state === 'play' && d.night === 1 && Math.abs(d.temp - 98.6) < 0.02 &&
    (await page.locator('#gameLayer #dgpNight').textContent()) === 'NIGHT 1', JSON.stringify({ n: d.night, t: d.temp, s: d.state }));
  check('debug object exposes the required live fields',
    typeof d.spawnIn === 'number' && typeof d.spawnInterval === 'number' && typeof d.maxDogs === 'number' &&
    d.playerXY && Array.isArray(d.dogs) && d.bounds && typeof d.maxSpeed === 'number', Object.keys(d).join(','));
  const d1tuning = { spawnInterval: d.spawnInterval, maxDogs: d.maxDogs, lead: d.lead, chaseSpeed: d.chaseSpeed };

  /* a real spawned dog leaps with the paw-print reticle (screenshot mid-air) */
  const sawAir = await page.waitForFunction(() => {
    const g = window.__BG_DEBUG.dgp; return g && g.dogs.some((x) => x.state === 'air');
  }, null, { timeout: 12000 }).then(() => true).catch(() => false);
  check('a dog spawned and leapt (state "air") within 12s of night 1', sawAir, '');
  await page.screenshot({ path: path.join(OUT, 'dogpile-play-v16.png') });
  console.log('saved dogpile-play-v16.png');
  await page.waitForFunction(() => !window.__BG_DEBUG.dgp.dogs.some((x) => x.state === 'air'), null, { timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(250);
  if ((await dgp()).attached > 0) { await page.evaluate(() => window.__BG_DEBUG.dgpShake()); await page.waitForTimeout(250); }

  /* RELATIVE drag (synthetic touch pointer stream, finger nowhere near the player) */
  const p0 = (await dgp()).playerXY, B = (await dgp()).bounds;
  let pts = []; for (let i = 0; i <= 10; i++) pts.push([60 + i * 9, 180 + i * 11]);
  await touchDrag(pts, 16);
  await page.waitForTimeout(450);
  d = await dgp();
  check('relative touch drag moved the player in the drag direction (+x, +y)',
    d.playerXY.x - p0.x > 30 && d.playerXY.y - p0.y > 30,
    `Δ=(${(d.playerXY.x - p0.x).toFixed(0)},${(d.playerXY.y - p0.y).toFixed(0)})`);
  check('player stayed inside the mattress bounds after the drag', inBounds(d.playerXY, B, 0.6), JSON.stringify({ p: d.playerXY, B }));
  /* a huge drag straight through the top-left edge, sampling bounds the whole way */
  pts = []; for (let i = 0; i <= 20; i++) pts.push([300 - i * 34, 620 - i * 30]);
  let allIn = true;
  for (let i = 1; i <= 20; i++) {
    await touchDrag([pts[i - 1], pts[i]], 12);
    const dd = await dgp();
    if (!inBounds(dd.playerXY, dd.bounds, 0.6)) allIn = false;
  }
  await page.waitForTimeout(350);
  d = await dgp();
  check('dragging hard past the edge never puts the player outside the mattress', allIn && inBounds(d.playerXY, d.bounds, 0.6),
    JSON.stringify({ p: d.playerXY, B: d.bounds }));
  /* regression: a visibilitychange pause + resume gives the first resumed frame dt=0 —
     that must never divide into NaN velocities (a NaN-led leap wedges the dog forever) */
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(600);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(600);
  d = await dgp();
  check('pause/resume never poisons the player velocity or a dog position (no NaN)',
    d.state === 'play' && [d.playerXY.x, d.playerXY.y, d.playerV.x, d.playerV.y].every(Number.isFinite) &&
    d.dogs.every((x) => Number.isFinite(x.x) && Number.isFinite(x.y)),
    JSON.stringify({ v: d.playerV, dogs: d.dogs.map((x) => [x.state, x.x | 0, x.y | 0]) }));
  await goHome();
  check('exit run A: rafLoops === 1', (await raf()) === 1, String(await raf()));

  /* ============ 3. RUN B — a fresh NIGHT 1 clock for the mechanic assertions ============ */
  await launchDogPile();
  await startPlaying();

  /* attach -> temperature rises + max speed drops; shake -> cools (floored at 98.6) */
  const sp0 = (await dgp()).maxSpeed;
  const okAttach = await page.evaluate(() => window.__BG_DEBUG.dgpAttach());
  await page.waitForTimeout(120);
  d = await dgp();
  check('dgpAttach(): exactly 1 dog attached', okAttach && d.attached === 1, JSON.stringify({ ok: okAttach, att: d.attached }));
  check('max drag speed dropped while a dog is attached', d.maxSpeed < sp0 * 0.8, sp0.toFixed(0) + ' -> ' + d.maxSpeed.toFixed(0));
  const rise = [];
  for (let i = 0; i < 8; i++) { rise.push((await dgp()).temp); await page.waitForTimeout(320); }
  check('temperature strictly increases while attached (8 samples over ~2.5s)', inc(rise) && (await dgp()).attached === 1,
    rise.map((v) => v.toFixed(3)).join(' '));
  /* give the cooldown head-room so 2.5s of cooling never hits the 98.6 floor mid-sample */
  await page.evaluate(() => { window.__BG_DEBUG.dgpSetTemp(99.5); window.__BG_DEBUG.dgpShake(); });
  await page.waitForTimeout(80);
  d = await dgp();
  check('dgpShake(): attached back to 0', d.attached === 0, String(d.attached));
  /* scoot the player far from the (dazed) dog so it cannot re-attach during the sample */
  {
    const dog = d.dogs.find((x) => x.state === 'dazed' || x.state === 'chase');
    const b = d.bounds, p = d.playerXY;
    const tx = dog && dog.x > b.x + b.w / 2 ? b.x + 6 : b.x + b.w - 6;
    const ty = dog && dog.y > b.y + b.h / 2 ? b.y + 6 : b.y + b.h - 6;
    const steps = []; for (let i = 0; i <= 12; i++) steps.push([200 + (tx - p.x) * i / 12, 400 + (ty - p.y) * i / 12]);
    await touchDrag(steps, 12);
  }
  const fall = [];
  for (let i = 0; i < 8; i++) { fall.push((await dgp()).temp); await page.waitForTimeout(320); }
  check('temperature strictly decreases after the shake-off (8 samples over ~2.5s)', dec(fall), fall.map((v) => v.toFixed(3)).join(' '));
  check('temperature never goes below 98.6', fall.every((v) => v >= 98.6 - 1e-6) && (await dgp()).temp >= 98.6 - 1e-6, '');

  /* REAL wiggle detection (no dgpShake): a rapid pointer scribble */
  await page.evaluate(() => window.__BG_DEBUG.dgpAttach());
  await page.waitForTimeout(120);
  d = await dgp();
  check('second dgpAttach() for the scribble test', d.attached === 1, String(d.attached));
  {
    const cx = 195, cy = 470;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    /* >= 10 direction reversals over ~900ms, each stroke well above the amplitude gate */
    for (let i = 0; i < 16; i++) {
      await page.mouse.move(cx + (i % 2 ? 36 : -36), cy + (i % 3 - 1) * 5, { steps: 1 });
      await page.waitForTimeout(55);
    }
    await page.mouse.up();
  }
  await page.waitForTimeout(250);
  d = await dgp();
  check('a genuine back-and-forth scribble shook the dog off (attached==0, no dgpShake used)', d.attached === 0,
    'attached=' + d.attached + ' wiggle=' + (d.wiggle || 0).toFixed(2));
  check('shake-offs counted toward the score', d.shakeoffs >= 2, String(d.shakeoffs));

  /* the neighbor: muffled bubble + non-attached dogs freeze */
  const chName = await page.evaluate(() => window.__BG_DEBUG.dgpSpawnChaser());
  await page.waitForTimeout(150);
  const before = (await dgp()).dogs.find((x) => x.name === chName);
  check('dgpSpawnChaser() put a dog on the bed in "chase"', !!chName && !!before && before.state === 'chase', JSON.stringify(before || chName));
  await page.evaluate(() => window.__BG_DEBUG.dgpGrunt());
  await page.waitForTimeout(220);
  const nbubUp = await page.locator('#gameLayer #dgpNbubs .nbub').count();
  check('the muffled "(through the wall)" bubble element appeared', nbubUp >= 1, String(nbubUp));
  const nbubTxt = nbubUp ? await page.locator('#gameLayer #dgpNbubs .nbub').first().textContent() : '(none)';
  check('bubble reads as muffled/through-the-wall', /through the wall/i.test(nbubTxt), JSON.stringify(nbubTxt));
  const f0 = (await dgp()).dogs.find((x) => x.name === chName);
  await page.waitForTimeout(500);
  const f1 = (await dgp()).dogs.find((x) => x.name === chName);
  const moved = (f0 && f1) ? Math.hypot(f1.x - f0.x, f1.y - f0.y) : 1e9;
  check('the non-attached chasing dog froze (flag set, |v|≈0, no displacement over 0.5s)',
    !!f0 && !!f1 && f0.frozen === true && Math.abs(f1.vx) < 2 && Math.abs(f1.vy) < 2 && moved < 2.5,
    JSON.stringify(f0 && f1 ? { frozen: f0.frozen, vx: f1.vx.toFixed(2), vy: f1.vy.toFixed(2), moved: moved.toFixed(2) } : { f0, f1 }));

  /* ============ 4. nights are levels: end night 1 -> morning panel -> NIGHT 2 harder ============ */
  await page.evaluate(() => window.__BG_DEBUG.dgpEndNight());
  await page.waitForFunction(() => window.__BG_DEBUG.dgp.state === 'dawn' || window.__BG_DEBUG.dgp.state === 'morning', null, { timeout: 4000 });
  await page.waitForFunction(() => window.__BG_DEBUG.dgp.state === 'morning', null, { timeout: 8000 });
  await page.waitForTimeout(350);
  const morn = await page.evaluate(() => ({
    vis: !document.querySelector('#gameLayer #dgpMorning').classList.contains('hidden'),
    n: document.querySelector('#gameLayer #dgpMN').textContent,
    peak: document.querySelector('#gameLayer #dgpMPeak').textContent,
    shake: document.querySelector('#gameLayer #dgpMShake').textContent,
    quip: document.querySelector('#gameLayer #dgpQuip').textContent,
    btn: document.querySelector('#gameLayer #dgpNextBtn').textContent,
  }));
  check('morning panel: "NIGHT 1 SURVIVED", peak temp, dogs shaken off, a quip, "NIGHT 2 →"',
    morn.vis && morn.n === '1' && /°F/.test(morn.peak) && parseInt(morn.shake, 10) >= 2 && morn.quip.length > 4 && /NIGHT 2/.test(morn.btn),
    JSON.stringify(morn));
  await page.screenshot({ path: path.join(OUT, 'dogpile-morning-v16.png') });
  console.log('saved dogpile-morning-v16.png');
  await page.locator('#gameLayer #dgpNextBtn').tap({ force: true });
  await page.waitForFunction(() => window.__BG_DEBUG.dgp.night === 2 && window.__BG_DEBUG.dgp.state === 'play', null, { timeout: 5000 });
  d = await dgp();
  check('NIGHT 2 live, temp reset to 98.6 (sleeping it off)', d.night === 2 && d.temp <= 98.62, JSON.stringify({ n: d.night, t: d.temp }));
  check('NIGHT 2 strictly harder (spawnInterval ↓ AND maxDogs ↑, plus lead/chase ↑)',
    d.spawnInterval < d1tuning.spawnInterval && d.maxDogs > d1tuning.maxDogs &&
    d.lead > d1tuning.lead && d.chaseSpeed > d1tuning.chaseSpeed,
    `spawnInterval ${d1tuning.spawnInterval.toFixed(2)}->${d.spawnInterval.toFixed(2)}, maxDogs ${d1tuning.maxDogs}->${d.maxDogs}, ` +
    `lead ${d1tuning.lead}->${d.lead}, chase ${d1tuning.chaseSpeed}->${d.chaseSpeed}`);

  /* ============ 5. perf soak: night 4 (4 dogs) + particles for 5s ============ */
  await page.evaluate(() => window.__BG_DEBUG.dgpEndNight());
  await page.waitForFunction(() => window.__BG_DEBUG.dgp.state === 'morning', null, { timeout: 8000 });
  await page.locator('#gameLayer #dgpNextBtn').tap({ force: true });
  await page.waitForFunction(() => window.__BG_DEBUG.dgp.night === 3 && window.__BG_DEBUG.dgp.state === 'play', null, { timeout: 6000 });
  await page.evaluate(() => window.__BG_DEBUG.dgpEndNight());
  await page.waitForFunction(() => window.__BG_DEBUG.dgp.state === 'morning', null, { timeout: 8000 });
  await page.locator('#gameLayer #dgpNextBtn').tap({ force: true });
  await page.waitForFunction(() => window.__BG_DEBUG.dgp.night === 4 && window.__BG_DEBUG.dgp.state === 'play', null, { timeout: 6000 });
  d = await dgp();
  check('night 4 allows 4 simultaneous dogs', d.maxDogs === 4, String(d.maxDogs));
  await page.evaluate(() => { window.__BG_DEBUG.dgpAttach(); window.__BG_DEBUG.dgpAttach(); window.__BG_DEBUG.dgpSpawnChaser(); window.__BG_DEBUG.dgpSpawnChaser(); });
  await page.waitForTimeout(500);
  d = await dgp();
  check('2 dogs attached + 2 more on the bed (4 in play)', d.attached === 2 && d.dogs.filter((x) => x.state !== 'pool').length >= 4,
    JSON.stringify({ att: d.attached, states: d.dogs.map((x) => x.state) }));
  /* the pile / thermometer screenshot BEFORE the timed soak (page.screenshot itself stalls a frame) */
  await page.waitForTimeout(1400);
  await page.evaluate(() => window.__BG_DEBUG.dgpSetTemp(99.6));
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'dogpile-pile-v16.png') });
  console.log('saved dogpile-pile-v16.png');
  /* let the screenshot's capture/readback work drain BEFORE opening the timed window —
     that renderer stall belongs to the harness, not to the game loop being measured */
  await page.evaluate(() => window.__BG_DEBUG.dgpSetTemp(98.7));
  await page.waitForTimeout(700);
  /* now the clean 5s / 4-dog perf window (keep the temp down so the run survives it) */
  await page.evaluate(() => { window.__BG_DEBUG.dgpSetTemp(98.7); window.__BG_DEBUG.dgpMaxFrameMs = 0; });
  await page.waitForTimeout(2500);
  await page.evaluate(() => window.__BG_DEBUG.dgpSetTemp(98.7));
  await page.waitForTimeout(2500);
  const perf = await page.evaluate(() => ({ mx: window.__BG_DEBUG.dgpMaxFrameMs, st: window.__BG_DEBUG.dgp.state, att: window.__BG_DEBUG.dgp.attached }));
  check('perf: worst rAF gap with 4 dogs + particles < 80ms over ~5s', perf.mx > 0 && perf.mx < 80, perf.mx.toFixed(1) + 'ms');
  check('still playing after the soak (temp management kept it alive)', perf.st === 'play' && perf.att === 2, JSON.stringify(perf));
  console.log('dgpMaxFrameMs =', perf.mx.toFixed(1) + 'ms');

  /* ============ 6. lose path: 100.0°F -> overlay + persisted bests ============ */
  await page.evaluate(() => window.__BG_DEBUG.dgpSetTemp(99.95));
  await page.waitForFunction(() => window.__BG_DEBUG.dgp.state === 'over', null, { timeout: 9000 });
  await page.waitForTimeout(400);
  const over = await page.evaluate(() => ({
    vis: !document.querySelector('#gameLayer #dgpOver').classList.contains('hidden'),
    fn: document.querySelector('#gameLayer #dgpFN').textContent,
    fs: document.querySelector('#gameLayer #dgpFS').textContent,
    hot: document.querySelector('#gameLayer .ot1').textContent,
    bestN: localStorage.getItem('busgames.dgp_best_night'),
    bestS: localStorage.getItem('busgames.dgp_best_score'),
  }));
  check('lose overlay shows "TOO HOT" + the NIGHT reached', over.vis && /TOO HOT/.test(over.hot) && over.fn === '4', JSON.stringify(over));
  check('best night + best score persisted via api.save', parseInt(over.bestN, 10) >= 4 && parseInt(over.bestS, 10) > 0,
    'bestN=' + over.bestN + ' bestS=' + over.bestS);

  /* ============ 7. teardown: exit -> menu, no leaks, hooks removed; relaunch x3 ============ */
  await page.locator('#gameLayer #dgpMenu2').tap();
  await page.waitForFunction(() => document.getElementById('menu').style.display !== 'none', null, { timeout: 4000 });
  let fin = await page.evaluate(() => ({
    raf: window.__BG_DEBUG.rafLoops,
    gone: window.__BG_DEBUG.dgp === undefined && window.__BG_DEBUG.dgpAttach === undefined &&
      window.__BG_DEBUG.dgpShake === undefined && window.__BG_DEBUG.dgpEndNight === undefined &&
      window.__BG_DEBUG.dgpSetTemp === undefined && window.__BG_DEBUG.dgpGrunt === undefined &&
      window.__BG_DEBUG.dgpSpawnChaser === undefined && window.__BG_DEBUG.dgpMaxFrameMs === undefined,
    empty: document.getElementById('gameLayer').innerHTML === '' && !document.getElementById('gameLayer').classList.contains('dgp'),
  }));
  check('exit -> menu: rafLoops === 1', fin.raf === 1, String(fin.raf));
  check('every dgp debug hook removed on destroy + root emptied', fin.gone && fin.empty, JSON.stringify(fin));
  check('menu card best refreshed (★ Best >= 4)', await page.evaluate(() =>
    parseInt(document.querySelector('[data-best="dgp_best_night"]').textContent, 10) >= 4));
  for (let i = 0; i < 3; i++) {
    await launchDogPile();
    await startPlaying();
    await page.waitForTimeout(350);
    check('relaunch #' + (i + 1) + ': 1 rAF loop', (await raf()) === 1, String(await raf()));
    await goHome();
    check('exit #' + (i + 1) + ': 1 rAF loop', (await raf()) === 1, String(await raf()));
  }

  /* ============ 8. the other three games still launch (smoke) ============ */
  await page.locator('[data-id="junie-poop-patrol"]').tap();
  await page.waitForSelector('#gameLayer.on.jpp #startbtn', { timeout: 4000 });
  check('game #1 still launches', true);
  await goHome();
  await page.locator('[data-id="snapshot-jigsaw"]').tap();
  await page.waitForSelector('#gameLayer.on.snj', { timeout: 4000 });
  check('game #2 still launches', true);
  await goHome();
  await page.locator('[data-id="yard-chess"]').tap();
  await page.waitForSelector('#gameLayer.on.ych', { timeout: 4000 });
  check('game #3 still launches', true);
  await goHome();
  fin = await page.evaluate(() => ({ raf: window.__BG_DEBUG.rafLoops, m: window.__BG_DEBUG.mounts, d: window.__BG_DEBUG.destroys }));
  check('mounts === destroys, rafLoops === 1 at the very end', fin.raf === 1 && fin.m === fin.d, JSON.stringify(fin));

  await browser.close();

  check('0 pageerror', pageErrors.length === 0, JSON.stringify(pageErrors));
  check('0 console.error', consoleErrors.length === 0, JSON.stringify(consoleErrors));

  const w = Math.max(...rows.map((r) => r.name.length)) + 2;
  console.log('\n' + '='.repeat(w + 40));
  for (const r of rows) console.log((r.ok ? 'PASS  ' : 'FAIL  ') + r.name.padEnd(w) + (r.detail ? ' | ' + r.detail : ''));
  console.log('='.repeat(w + 40));
  const bad = rows.filter((r) => !r.ok).length;
  console.log(`CHECKS: ${rows.length}, FAILED: ${bad}`);
  console.log(`RESULT: ${bad === 0 ? 'ALL CLEAN' : bad + ' FAILURE(S)'}  (pageerrors=${pageErrors.length}, console.errors=${consoleErrors.length})`);
})().catch((e) => { console.error('SCRIPT ERROR:', e); process.exit(1); });
