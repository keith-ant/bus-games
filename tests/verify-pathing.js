/* verify-pathing.js — v1.3 dog-pathing + obstacle + "guarding the house" verification
   for bus-games.html.

   Proves the "Ollie trapped between the two chairs on day two" fix:
     A) start -> end DAY 1 -> START DAY 2 -> run 12s:
          - neither dog's stuck watchdog ever accumulated > ~1.5s
          - both dogs covered a healthy total distance over the window
     B) worst case forced: jppPlaceOllie() drops Ollie EXACTLY between the two chairs;
        after 3s he must be > 60px from where he was placed (he escapes the old pocket).
     C) the chairs' inflated keep-out region is one CONVEX shape (merged capsule) and
        no hazard ever spawns inside an obstacle (incl. the new picnic table).
     D) Ollie's guard gag: jppTriggerGuard() -> he trots to the picnic table, hops up,
        says "I'M AM GUARDING THE HOUSE", then hops down. Screenshots:
          ollie-guard-v13.png  (Ollie on the table + speech bubble)
          yard-v13.png         (wood chairs + picnic table mid-play)

   Run (from tests/): PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node verify-pathing.js */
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

  const jpp = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__BG_DEBUG.jpp)));

  // ---- launch + start ----
  await page.locator('[data-id="junie-poop-patrol"]').tap();
  await page.waitForSelector('#gameLayer.on.jpp #startbtn', { timeout: 4000 });
  await page.locator('#gameLayer #startbtn').tap({ force: true });
  await page.waitForFunction(() => window.__jpp && window.__jpp.getState() === 'play', null, { timeout: 4000 });

  let d = await jpp();
  check('__BG_DEBUG.jpp exposes live dog telemetry (x/y/stuckTime/maxStuck/ollieState)',
    d.junie && typeof d.junie.x === 'number' && typeof d.junie.stuckTime === 'number' &&
    d.ollie && typeof d.ollie.maxStuck === 'number' && typeof d.ollieState === 'string',
    JSON.stringify({ junie: d.junie, ollie: d.ollie, ollieState: d.ollieState }));

  // ---- C) obstacle geometry: the two chairs MUST be merged into one convex capsule ----
  const obs = await page.evaluate(() => window.__jpp.obstacles());
  const caps = obs.filter((o) => o.cap);
  const chairCap = caps.find((o) =>
    (Math.abs(o.x - d.chairs[0].x) < 1 && Math.abs(o.x2 - d.chairs[1].x) < 1) ||
    (Math.abs(o.x - d.chairs[1].x) < 1 && Math.abs(o.x2 - d.chairs[0].x) < 1));
  check('the two chairs are merged into ONE convex capsule obstacle (no concave pocket)',
    !!chairCap, JSON.stringify(obs));
  check('the picnic table is registered as an obstacle', caps.length >= 2, 'capsules=' + caps.length);

  // hazards never land inside an inflated obstacle (chairs, trunk, picnic table)
  const hazOK = await page.evaluate(() => {
    for (let i = 0; i < 60; i++) window.__jpp.poop(10 + Math.random() * 380, 60 + Math.random() * 790);
    const obs2 = window.__jpp.obstacles();
    const near = (ob, px, py) => {
      if (!ob.cap) return { x: ob.x, y: ob.y };
      const vx = ob.x2 - ob.x, vy = ob.y2 - ob.y, L2 = vx * vx + vy * vy;
      const t = L2 < 1e-4 ? 0 : Math.max(0, Math.min(1, ((px - ob.x) * vx + (py - ob.y) * vy) / L2));
      return { x: ob.x + vx * t, y: ob.y + vy * t };
    };
    let bad = 0, n = window.__jpp.hazardCount();
    for (let i = 0; i < n; i++) {
      const h = window.__jpp.hazardAt(i);
      for (const ob of obs2) {
        const q = near(ob, h.x, h.y);
        if (Math.hypot(h.x - q.x, h.y - q.y) < ob.r + 2) bad++;
      }
    }
    return { n, bad };
  });
  check('60 stress-spawned poops: none land inside an obstacle (chairs / trunk / table)',
    hazOK.bad === 0 && hazOK.n > 0, JSON.stringify(hazOK));
  await page.evaluate(() => window.__jpp.start());   // clean slate
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(OUT, 'yard-v13.png') });
  console.log('saved yard-v13.png');

  // ==== A) the user's exact repro: end DAY 1 -> START DAY 2 -> run 12s ====
  await page.evaluate(() => window.__BG_DEBUG.jppEndDay());
  await page.waitForFunction(() => window.__jpp.getState() === 'dusk', null, { timeout: 5000 });
  await page.waitForTimeout(900);
  await page.touchscreen.tap(195, 400);   // TAP TO SKIP
  await page.waitForFunction(() => window.__jpp.getState() === 'recap', null, { timeout: 20000 });
  await page.locator('#gameLayer #nextday').tap({ force: true });
  await page.waitForFunction(() => {
    const j = window.__BG_DEBUG.jpp; return j && j.day === 2 && j.state === 'play';
  }, null, { timeout: 10000 });
  check('day 1 -> dusk -> recap -> DAY 2 walk-out reached', true);

  // sample both dogs every 250ms for 12s
  let prev = await jpp();
  const acc = { j: 0, o: 0 };
  let worstStuck = 0;
  for (let i = 0; i < 48; i++) {
    await page.waitForTimeout(250);
    const c = await jpp();
    acc.j += Math.hypot(c.junie.x - prev.junie.x, c.junie.y - prev.junie.y);
    acc.o += Math.hypot(c.ollie.x - prev.ollie.x, c.ollie.y - prev.ollie.y);
    worstStuck = Math.max(worstStuck, c.junie.maxStuck, c.ollie.maxStuck, c.junie.stuckTime, c.ollie.stuckTime);
    prev = c;
  }
  check('DAY 2 + 12s: neither dog\'s stuckTime ever exceeded 1.5s', worstStuck <= 1.5, 'worstStuck=' + worstStuck.toFixed(2) + 's');
  check('DAY 2 + 12s: Junie covered a healthy distance (> 200px)', acc.j > 200, acc.j.toFixed(1) + 'px');
  check('DAY 2 + 12s: Ollie covered a healthy distance (> 200px)', acc.o > 200, acc.o.toFixed(1) + 'px');

  // ==== B) forced worst case: Ollie EXACTLY between the two chairs ====
  await page.evaluate(() => window.__jpp.start());
  await page.waitForTimeout(250);
  d = await jpp();
  const mid = { x: (d.chairs[0].x + d.chairs[1].x) / 2, y: (d.chairs[0].y + d.chairs[1].y) / 2 };
  await page.evaluate((m) => window.__BG_DEBUG.jppPlaceOllie(m.x, m.y), mid);
  await page.waitForTimeout(3000);
  const after = await jpp();
  const esc = Math.hypot(after.ollie.x - mid.x, after.ollie.y - mid.y);
  check('Ollie placed EXACTLY between the chairs escapes within 3s (> 60px from start)', esc > 60,
    'moved ' + esc.toFixed(1) + 'px (from ' + mid.x.toFixed(0) + ',' + mid.y.toFixed(0) + ')');
  check('...and never stalled past the watchdog budget while escaping',
    Math.max(after.ollie.maxStuck, after.ollie.stuckTime) <= 1.5, 'maxStuck=' + after.ollie.maxStuck.toFixed(2));

  // ==== D) the guard gag ====
  await page.evaluate(() => window.__jpp.start());
  await page.waitForTimeout(300);
  // drive it deterministically: keep poking the trigger until he is sitting up there
  let sitSeen = false;
  for (let i = 0; i < 80 && !sitSeen; i++) {
    const st = (await jpp()).ollieState;
    if (st === 'guard:sit') { sitSeen = true; break; }
    if (st === 'wander') await page.evaluate(() => window.__BG_DEBUG.jppTriggerGuard());
    await page.waitForTimeout(250);
  }
  check('jppTriggerGuard(): ollieState reaches "guard:sit" (he hops onto the picnic table)', sitSeen);
  await page.waitForTimeout(550);   // bubble fully popped, tail mid-wag
  const guard = await page.evaluate(() => ({
    st: window.__BG_DEBUG.jpp.ollieState,
    ox: window.__BG_DEBUG.jpp.ollie.x, oy: window.__BG_DEBUG.jpp.ollie.y,
    tx: window.__BG_DEBUG.jpp.table.x, ty: window.__BG_DEBUG.jpp.table.y,
  }));
  check('while guarding, Ollie is centred on the picnic tabletop',
    Math.hypot(guard.ox - guard.tx, guard.oy - guard.ty) < 6, JSON.stringify(guard));
  await page.screenshot({ path: path.join(OUT, 'ollie-guard-v13.png') });
  console.log('saved ollie-guard-v13.png');
  // he comes back down and resumes
  await page.waitForFunction(() => /^(wander|squat)$/.test(window.__BG_DEBUG.jpp.ollieState), null, { timeout: 9000 });
  check('Ollie hops back down and resumes wandering', true);

  // the source carries the exact phrase + the boof bark + a version stamp from v1.3 on
  const src = await page.evaluate(() => ({
    line: document.documentElement.outerHTML.indexOf("I'M AM GUARDING THE HOUSE") !== -1,
    boof: typeof BusGames !== 'undefined',
    foot: document.getElementById('foot').textContent,
  }));
  check('exact line "I\'M AM GUARDING THE HOUSE" present', src.line, '');
  const fv = parseFloat(((src.foot.match(/v(\d+\.\d+)/) || [])[1]) || '0');
  check('version bumped to v1.3 or later', fv >= 1.3, JSON.stringify(src.foot));

  // the "boof" bark renders real signal through the ONE shared master (OfflineAudioContext)
  const boofPeak = await page.evaluate(async () => {
    const A = BusGames.audio;
    const oc = new OfflineAudioContext(1, 22050, 44100);   // 0.5s
    const og = oc.createGain(); og.gain.value = 1; og.connect(oc.destination);
    const sv = { ctx: A.ctx, master: A.master };
    A.ctx = oc; A.master = og; A._nb = null;
    BusGames.exit(); BusGames.launch('junie-poop-patrol');  // remount binds the game to the offline ctx
    window.__jpp.boof();
    const buf = await oc.startRendering();
    BusGames.exit();
    A.ctx = sv.ctx; A.master = sv.master; A._nb = null;
    const dd = buf.getChannelData(0); let p = 0;
    for (let i = 0; i < dd.length; i++) { const v = Math.abs(dd[i]); if (v > p) p = v; }
    return p;
  });
  check('Ollie\'s "boof!" bark renders signal through the ONE shared master', boofPeak > 0.01, 'peak=' + boofPeak.toFixed(4));

  const fin = await page.evaluate(() => ({
    raf: window.__BG_DEBUG.rafLoops,
    gone: window.__BG_DEBUG.jpp === undefined && window.__BG_DEBUG.jppPlaceOllie === undefined &&
      window.__BG_DEBUG.jppTriggerGuard === undefined && window.__BG_DEBUG.jppEndDay === undefined,
  }));
  check('no rAF leak + all v1.3 debug hooks removed on destroy', fin.raf === 1 && fin.gone, JSON.stringify(fin));

  await browser.close();

  check('0 pageerror', pageErrors.length === 0, JSON.stringify(pageErrors));
  check('0 console.error', consoleErrors.length === 0, JSON.stringify(consoleErrors));

  const w = Math.max(...rows.map((r) => r.name.length)) + 2;
  console.log('\n' + '='.repeat(w + 40));
  for (const r of rows) console.log((r.ok ? 'PASS  ' : 'FAIL  ') + r.name.padEnd(w) + (r.detail ? ' | ' + r.detail : ''));
  console.log('='.repeat(w + 40));
  const bad = rows.filter((r) => !r.ok).length;
  console.log(`RESULT: ${bad === 0 ? 'ALL CLEAN' : bad + ' FAILURE(S)'}  (pageerrors=${pageErrors.length}, console.errors=${consoleErrors.length}, trapEscape=${'' + (typeof esc === 'number' ? esc.toFixed(1) : '?')}px, worstStuck=${worstStuck.toFixed(2)}s)`);
})().catch((e) => { console.error('SCRIPT ERROR:', e); process.exit(1); });
