/* verify-day.js — v1.2 "days are levels" verification for bus-games.html
   Drives: launch -> DAY 1 play -> fast-forward to end of day (__BG_DEBUG.jppEndDay)
   -> dusk "called in for the night" cutscene -> recap card -> START DAY 2 ->
   asserts DAY 2 tuning is strictly harder than DAY 1.
   Also: visibilitychange mid-cutscene must not soft-lock, the whistle makes signal,
   game over shows the day, and the best-day key persists to the menu card.
   Screenshots: yard-v12.png (mid-play), night-v12.png (dusk), day2-v12.png (recap card).
   Run (from tests/): PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node verify-day.js */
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

  await page.goto(URL);
  await page.waitForTimeout(700);

  // menu card shows "★ Best: N · Day M" (the new best-day key)
  const cardLine = await page.evaluate(() => document.querySelector('[data-id="junie-poop-patrol"] .gs').textContent);
  check('menu card shows "★ Best: <n> · Day <m>"', /★ Best: \d+ · Day \d+/.test(cardLine), JSON.stringify(cardLine));

  async function launchJunie() {
    await page.locator('[data-id="junie-poop-patrol"]').tap();
    await page.waitForSelector('#gameLayer.on.jpp #startbtn', { timeout: 4000 });
  }
  async function startPlaying() {
    await page.locator('#gameLayer #startbtn').tap({ force: true });
    await page.waitForFunction(() => window.__jpp && window.__jpp.getState() === 'play', null, { timeout: 4000 });
  }

  // launch + DAY-1 title framing
  await launchJunie();
  const titleDay = await page.evaluate(() => {
    const p = document.querySelector('#gameLayer .daypill');
    return p ? p.textContent : '';
  });
  check('in-game title screen has a "DAY 1" pill', /DAY 1/.test(titleDay), JSON.stringify(titleDay));

  await startPlaying();

  // ---- DAY 1 live tuning ----
  const d1 = await page.evaluate(() => JSON.parse(JSON.stringify(window.__BG_DEBUG.jpp)));
  check('DAY 1 live + __BG_DEBUG.jpp exposed', d1 && d1.day === 1 && d1.state === 'play', JSON.stringify(d1));
  check('DAY 1 ~20% harder than v1.1 (chase 165 > 138, lock-on 0.34 < 0.42, poops < 7.8s)',
    d1.chaseSpeed >= 160 && d1.lockOn <= 0.36 && d1.spawnInterval <= 6, JSON.stringify(d1));
  const hud = await page.evaluate(() => ({
    dayn: document.querySelector('#gameLayer #dayn').textContent,
    bar: !!document.querySelector('#gameLayer #dayfill'),
  }));
  check('HUD shows "DAY 1" + a day-progress meter', hud.dayn === 'DAY 1' && hud.bar, JSON.stringify(hud));

  // let the yard breathe, drop a poop + a neighbor grunt, mid-play screenshot
  await page.waitForTimeout(2500);
  await page.evaluate(() => { window.__jpp.poop(120, 430); window.__jpp.grunt(); });
  await page.waitForTimeout(700);
  const fillW = await page.evaluate(() => document.querySelector('#gameLayer #dayfill').style.width);
  check('day-progress bar advances during play', parseInt(fillW, 10) > 0, fillW);
  await page.screenshot({ path: path.join(OUT, 'yard-v12.png') });
  console.log('saved yard-v12.png');

  // hazards never land inside the bottom house band (stress spawn)
  const hazOK = await page.evaluate(() => {
    for (let i = 0; i < 40; i++) window.__jpp.poop(10 + Math.random() * 380, 60 + Math.random() * 790);
    const H = window.innerHeight, houseTop = H - Math.max(46, Math.min(112, Math.round(H * 0.082)));
    let bad = 0;
    for (let i = 0; i < window.__jpp.hazardCount(); i++) {
      const h = window.__jpp.hazardAt(i);
      if (h && h.t === 'poop' && h.y > houseTop - 10) bad++;
    }
    return { count: window.__jpp.hazardCount(), bad, houseTop };
  });
  check('stress-spawned hazards never land inside the house band', hazOK.bad === 0, JSON.stringify(hazOK));

  // ---- fast-forward to the end of DAY 1 (same tick: read lives, then end the day) ----
  const livesBefore = await page.evaluate(() => { const l = window.__jpp.getLives(); window.__BG_DEBUG.jppEndDay(); return l; });
  await page.waitForFunction(() => window.__jpp.getState() === 'dusk', null, { timeout: 5000 });
  check('jppEndDay() -> state "dusk"', true);

  // visibilitychange mid-cutscene must NOT soft-lock
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(450);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });

  // the dusk / "called in" moment: tint + bubble + skip hint up, hazards faded out
  await page.waitForTimeout(2400);
  const dusk = await page.evaluate(() => ({
    state: window.__jpp.getState(),
    hazards: window.__jpp.hazardCount(),
    lives: window.__jpp.getLives(),
  }));
  check('dusk survives a visibilitychange (no soft-lock)', dusk.state === 'dusk' || dusk.state === 'recap', JSON.stringify(dusk));
  check('hazards on the ground fade out at dusk + no cheap losses', dusk.hazards === 0 && dusk.lives === livesBefore, JSON.stringify(dusk) + ' before=' + livesBefore);
  await page.screenshot({ path: path.join(OUT, 'night-v12.png') });
  console.log('saved night-v12.png');

  // TAP TO SKIP -> recap card
  if (dusk.state === 'dusk') await page.touchscreen.tap(195, 400);
  await page.waitForFunction(() => window.__jpp.getState() === 'recap', null, { timeout: 20000 });
  await page.waitForTimeout(350);
  const recap = await page.evaluate(() => ({
    visible: !document.querySelector('#gameLayer #recap').classList.contains('hidden'),
    rday: document.querySelector('#gameLayer #rday').textContent,
    btn: document.querySelector('#gameLayer #nextday').textContent,
    quip: document.querySelector('#gameLayer #rquip').textContent,
  }));
  check('recap card: "DAY 1 COMPLETE", quip, "START DAY 2 →"',
    recap.visible && recap.rday === '1' && /START DAY 2/.test(recap.btn) && recap.quip.length > 4, JSON.stringify(recap));
  await page.screenshot({ path: path.join(OUT, 'day2-v12.png') });
  console.log('saved day2-v12.png');

  // ---- START DAY 2 ----
  await page.locator('#gameLayer #nextday').tap({ force: true });
  await page.waitForFunction(() => {
    const j = window.__BG_DEBUG.jpp;
    return j && j.day === 2 && j.state === 'play';
  }, null, { timeout: 10000 });
  const d2 = await page.evaluate(() => JSON.parse(JSON.stringify(window.__BG_DEBUG.jpp)));
  const harder = d2.spawnInterval < d1.spawnInterval && d2.chaseSpeed > d1.chaseSpeed &&
    d2.plumInterval < d1.plumInterval && d2.lockOn < d1.lockOn && d2.maxHaz >= d1.maxHaz && d2.dayLen <= d1.dayLen;
  check('DAY 2 is live + strictly harder than DAY 1', harder,
    'spawnInterval ' + d1.spawnInterval.toFixed(2) + 's->' + d2.spawnInterval.toFixed(2) +
    's, chaseSpeed ' + d1.chaseSpeed + '->' + d2.chaseSpeed +
    ', lockOn ' + d1.lockOn.toFixed(2) + '->' + d2.lockOn.toFixed(2) +
    ', maxHaz ' + d1.maxHaz + '->' + d2.maxHaz);
  const hud2 = await page.evaluate(() => document.querySelector('#gameLayer #dayn').textContent);
  check('HUD now reads "DAY 2", lives carried across the day', hud2 === 'DAY 2' && d2.lives === livesBefore,
    hud2 + ' lives=' + d2.lives + ' (before=' + livesBefore + ')');

  // ---- end-of-day whistle actually renders signal (OfflineAudioContext, shared graph) ----
  const whistlePeak = await page.evaluate(async () => {
    const A = BusGames.audio;
    const oc = new OfflineAudioContext(1, 44100, 44100); // 1s
    const og = oc.createGain(); og.gain.value = 1; og.connect(oc.destination);
    const sv = { ctx: A.ctx, master: A.master };
    A.ctx = oc; A.master = og; A._nb = null;
    BusGames.exit(); BusGames.launch('junie-poop-patrol'); // remount so the game binds to the offline ctx
    window.__jpp.start();
    window.__BG_DEBUG.jppEndDay();
    await new Promise((res) => setTimeout(res, 750));      // duskT past 0.45 -> whistle scheduled
    const buf = await oc.startRendering();
    BusGames.exit();                                       // tear down before any later night sfx fire
    A.ctx = sv.ctx; A.master = sv.master; A._nb = null;
    const d = buf.getChannelData(0); let p = 0;
    for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > p) p = v; }
    return p;
  });
  check('end-of-day whistle renders signal through the ONE shared master', whistlePeak > 0.01, 'peak=' + whistlePeak.toFixed(4));

  // ---- game over carries the day + persists the best day ----
  await launchJunie();
  await startPlaying();
  for (let i = 0; i < 3; i++) { await page.evaluate(() => window.__jpp.poop(200, 480)); await page.waitForTimeout(90); }
  await page.waitForFunction(() => window.__jpp.getState() === 'over', null, { timeout: 25000 });
  const over = await page.evaluate(() => ({
    fday: document.querySelector('#gameLayer #fday').textContent,
    fbestday: document.querySelector('#gameLayer #fbestday').textContent,
    ls: localStorage.getItem('busgames.bg_bestday_junie'),
  }));
  check('game over shows "Made it to DAY N" + best day persisted via api.save',
    over.fday === '1' && parseInt(over.ls, 10) >= 2 && over.fbestday === over.ls, JSON.stringify(over));

  // back to the menu -> card refreshed with the best day
  await page.locator('#gameLayer #menubtn').tap();
  await page.waitForFunction(() => document.getElementById('menu').style.display !== 'none', null, { timeout: 4000 });
  const cardLine2 = await page.evaluate(() => document.querySelector('[data-id="junie-poop-patrol"] .gs').textContent);
  check('menu card best-day refreshed after the run', /· Day 2/.test(cardLine2), JSON.stringify(cardLine2));

  const fin = await page.evaluate(() => ({
    raf: window.__BG_DEBUG.rafLoops,
    gone: window.__BG_DEBUG.jpp === undefined && window.__BG_DEBUG.jppEndDay === undefined,
  }));
  check('no rAF leak after the day-cycle run', fin.raf === 1, fin.raf);
  check('debug day hooks removed on destroy', fin.gone, JSON.stringify(fin));

  await browser.close();

  check('0 pageerror', pageErrors.length === 0, JSON.stringify(pageErrors));
  check('0 console.error', consoleErrors.length === 0, JSON.stringify(consoleErrors));

  const w = Math.max(...rows.map((r) => r.name.length)) + 2;
  console.log('\n' + '='.repeat(w + 40));
  for (const r of rows) console.log((r.ok ? 'PASS  ' : 'FAIL  ') + r.name.padEnd(w) + (r.detail ? ' | ' + r.detail : ''));
  console.log('='.repeat(w + 40));
  const bad = rows.filter((r) => !r.ok).length;
  console.log(`RESULT: ${bad === 0 ? 'ALL CLEAN' : bad + ' FAILURE(S)'}  (pageerrors=${pageErrors.length}, console.errors=${consoleErrors.length})`);
})().catch((e) => { console.error('SCRIPT ERROR:', e); process.exit(1); });
