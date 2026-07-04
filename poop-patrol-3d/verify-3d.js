/* verify-3d.js — smoke test for Poop Patrol 3D (PlayCanvas).

   Proves, in a real headless Chromium page:
     1. the PlayCanvas engine loads and pc.Application starts with 0 page errors
     2. a WebGL context exists on the canvas
     3. the title overlay shows; __PP3D debug hook is present
     4. start → state === 'play', score 0, 3 lives
     5. forceHazard() + tap at its screen position → score === 10 (real screen-space pick)
     6. dogs are moving (positions change over 500 ms)
     7. best score persisted to localStorage under pp3d.best

   Run (from repo root or from this dir):
     PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node poop-patrol-3d/verify-3d.js
*/
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const FILE = path.resolve(__dirname, 'index.html');
const OUT = path.resolve(__dirname, 'test-output');
fs.mkdirSync(OUT, { recursive: true });

let nPass = 0, nFail = 0;
function check(name, ok, info) {
  const line = (ok ? 'PASS  ' : 'FAIL  ') + name.padEnd(60) + ' | ' + (info == null ? '' : info);
  if (ok) { nPass++; console.log(line); } else { nFail++; console.error(line); }
}

(async () => {
  const pageErrors = [], consoleErrors = [];
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader'] });
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 780 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => pageErrors.push(String(e && e.message || e)));
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });

  await page.goto('file://' + FILE, { waitUntil: 'load' });
  /* wait for PlayCanvas to boot */
  await page.waitForFunction(() => window.pc && window.__PP3D, null, { timeout: 20000 });
  await page.waitForTimeout(600);

  check('0 page errors during load', pageErrors.length === 0, pageErrors.join(' | '));
  const pcVer = await page.evaluate(() => window.pc && (pc.version || pc.revision));
  check('PlayCanvas engine present', !!pcVer, String(pcVer));
  const gl = await page.evaluate(() => {
    const c = document.getElementById('app');
    return !!(c && (c.getContext('webgl2') || c.getContext('webgl')));
  });
  check('canvas has a WebGL context', gl === true);
  const titleVisible = await page.isVisible('#title');
  check('title overlay visible on load', titleVisible);
  const hasHook = await page.evaluate(() => typeof window.__PP3D === 'object' && typeof __PP3D.start === 'function');
  check('__PP3D debug hook exposed', hasHook);

  await page.screenshot({ path: path.join(OUT, '3d-title.png') });

  /* start the game via the hook (bypasses overlay click timing) */
  await page.evaluate(() => __PP3D.start());
  await page.waitForTimeout(200);
  let st = await page.evaluate(() => __PP3D.state());
  check('state === play after start()', st.state === 'play', JSON.stringify(st));
  check('3 lives, score 0, day 1', st.lives === 3 && st.score === 0 && st.day === 1, JSON.stringify(st));

  /* dogs move */
  const d0 = await page.evaluate(() => __PP3D.dogs());
  await page.waitForTimeout(600);
  const d1 = await page.evaluate(() => __PP3D.dogs());
  const moved = Math.hypot(d1.ollie.x - d0.ollie.x, d1.ollie.z - d0.ollie.z) > 0.05 ||
                Math.hypot(d1.junie.x - d0.junie.x, d1.junie.z - d0.junie.z) > 0.05;
  check('dogs are moving during play', moved, JSON.stringify({ d0, d1 }));

  /* force a poop, tap at its projected screen position */
  const sp = await page.evaluate(() => {
    const h = __PP3D.forceHazard();
    return __PP3D.screenPos(h);
  });
  check('forced hazard projects on-screen (z>0)', Number.isFinite(sp.x) && Number.isFinite(sp.y) && sp.z > 0, JSON.stringify(sp));
  await page.evaluate(pos => __PP3D.tap(pos.x, pos.y), sp);
  await page.waitForTimeout(120);
  st = await page.evaluate(() => __PP3D.state());
  check('tap on forced poop scored 10', st.score >= 10, 'score=' + st.score);

  /* localStorage best */
  const best = await page.evaluate(() => localStorage.getItem('pp3d.best'));
  check('best score persisted (pp3d.best)', parseInt(best, 10) >= 10, best);

  await page.screenshot({ path: path.join(OUT, '3d-play.png') });

  check('0 page errors total', pageErrors.length === 0, pageErrors.join(' | '));
  check('0 console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));

  await browser.close();
  console.log('\n' + (nFail === 0 ? 'RESULT: CLEAN' : 'RESULT: ' + nFail + ' FAILED') +
    '  (' + nPass + ' passed)  screenshots: poop-patrol-3d/test-output/');
  process.exit(nFail === 0 ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
