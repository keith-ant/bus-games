/* verify-jigsaw.js — GAME #2 "Snapshot Jigsaw" (v1.4) verification for bus-games.

   Proves, end to end, in a real (headless, iPhone-sized, touch) Chromium page:
     1. the new menu card (title + badge) and exactly ONE remaining locked slot
     2. the source ships ZERO network primitives (the "photos never leave the device" stance)
     3. first-run screen, the hidden <input type=file multiple accept="image/*"> in the game root
     4. the motion pill honestly reports unsupported / blocked-by-frame in a sensorless page,
        and the 🔀 Shuffle fallback is visible
     5. the built-in "Puzzle the dogs" round on Easy: 12 real pieces, none locked
     6. a REAL pointer drag of piece 0 into its slot -> it locks, the counter ticks, the snap
        sfx path ran (sfxCount)
     7. programmatic completion -> WIN panel + best-time persistence (busgames.snap_best_12)
     8. exit -> menu, rAF loop count stays at exactly 1 across 4 more launch/exit cycles
     9. tilt physics: synthetic devicemotion moves unlocked pieces, never a locked one;
        the shake path scrambles + toasts
    10. perf: 48 pieces + motion physics for 5s, no frame over 80ms in the last 3s
        (piece canvases are pre-rendered ONCE in bakePiece(); the loop only drawImage()s)
    11. the real photo pipeline: setInputFiles with 2 generated JPEGs -> stash count 2 ->
        a round starts from a stashed photo

   Run:  PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node verify-jigsaw.js
*/
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const FILE = path.resolve(__dirname, '..', 'index.html');
const OUT = path.resolve(__dirname, 'test-output');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'file://' + FILE;

let nPass = 0, nFail = 0, maxMsOut = 0;
function check(name, ok, info) {
  if (ok) { nPass++; console.log('PASS  ' + name.padEnd(74) + ' | ' + (info === undefined ? '' : info)); }
  else { nFail++; console.error('FAIL  ' + name.padEnd(74) + ' | ' + (info === undefined ? '' : info)); }
}

(async () => {
  const pageErrors = [], consoleErrors = [];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => { pageErrors.push(String((e && e.message) || e)); });
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });

  await page.goto(URL);
  await page.waitForTimeout(800);

  const dbg = () => page.evaluate(() => ({
    rafLoops: window.__BG_DEBUG.rafLoops, mounts: window.__BG_DEBUG.mounts, destroys: window.__BG_DEBUG.destroys
  }));
  const snap = () => page.evaluate(() => {
    const s = window.__BG_DEBUG.snap;
    return s ? { pieces: s.pieces, locked: s.locked, total: s.total, state: s.state,
      sfxCount: s.sfxCount, source: s.source, stash: s.stash, persisted: s.persisted,
      motion: s.motion, grid: s.grid } : null;
  });
  async function goHome() {
    await page.locator('#homeBtn').tap();
    await page.waitForFunction(() =>
      document.getElementById('menu').style.display !== 'none' &&
      !document.getElementById('gameLayer').classList.contains('on'), null, { timeout: 4000 });
  }
  async function launchJigsaw() {
    await page.locator('[data-id="snapshot-jigsaw"]').tap();
    await page.waitForSelector('#gameLayer.on.snj #snjStart:not(.hidden)', { timeout: 4000 });
  }
  async function startDogs(diffId) {
    await page.locator('#gameLayer #' + diffId).tap();
    await page.locator('#gameLayer #snjDogs').tap();
    await page.waitForFunction(() => window.__BG_DEBUG.snap && window.__BG_DEBUG.snap.state === 'play', null, { timeout: 6000 });
  }

  /* ============ 1. menu card + locked slots + privacy (no network primitives) ============ */
  let d = await dbg();
  check('1 rAF loop on the menu', d.rafLoops === 1, JSON.stringify(d));
  const card = page.locator('[data-id="snapshot-jigsaw"]');
  check('Snapshot Jigsaw card visible', await card.isVisible());
  const cardTxt = await card.textContent();
  check('card title says "Snapshot Jigsaw"', /Snapshot Jigsaw/.test(cardTxt), JSON.stringify(cardTxt.slice(0, 60)));
  check('card carries the №2 badge', /№2/.test(cardTxt), '');
  const lockedCount = await page.locator('.gcard.locked').count();
  check('exactly ONE locked "coming soon" card remains', lockedCount === 1, String(lockedCount));
  const realCount = await page.locator('.gcard:not(.locked)').count();
  /* v1.5: game #3 (Yard Chess) replaced the last "coming soon" slot — 3 real + 1 locked */
  check('three real game cards', realCount === 3, String(realCount));
  const net = await page.evaluate(() => {
    const s = document.documentElement.outerHTML;
    return ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'new WebSocket', 'new EventSource', 'navigator.sendBeacon']
      .filter(k => s.indexOf(k) !== -1);
  });
  check('source contains ZERO network primitives (photos cannot leave the device)', net.length === 0, JSON.stringify(net));
  await page.screenshot({ path: path.join(OUT, 'jigsaw-card-v14.png') });
  console.log('saved jigsaw-card-v14.png');

  /* ============ 2. first-run screen + the hidden file input ============ */
  await launchJigsaw();
  d = await dbg();
  check('1 rAF loop inside the game', d.rafLoops === 1, JSON.stringify(d));
  check('first-run start screen visible', await page.locator('#gameLayer #snjStart').isVisible());
  const priv = await page.locator('#gameLayer .priv').textContent();
  check('privacy stance stated in the UI ("never leave this phone")', /never leave this phone/i.test(priv), '');
  const fi = await page.evaluate(() => {
    const i = document.querySelector('#gameLayer input[type=file]');
    return i ? { inRoot: true, multiple: i.multiple, accept: i.accept, id: i.id } : null;
  });
  check('<input type=file multiple accept="image/*"> exists in the game root', !!fi && fi.multiple && fi.accept === 'image/*', JSON.stringify(fi));
  check('"Puzzle the dogs" fallback offered', await page.locator('#gameLayer #snjDogs').isVisible());

  /* ============ 3. motion pill: honest unsupported / blocked-by-frame in headless ============ */
  await page.locator('#gameLayer #snjTilt').tap();
  await page.waitForTimeout(1900);   /* > the 1500ms no-events probe */
  const mstate = await page.evaluate(() => document.getElementById('snjTilt').getAttribute('data-mstate'));
  check('motion pill reports unsupported/blocked (no sensors in headless)', mstate === 'blocked' || mstate === 'unsupported', mstate);
  const mtxt = await page.locator('#gameLayer #snjTilt').textContent();
  check('motion pill explains itself + points at 🔀 Shuffle', /Shuffle/.test(mtxt), JSON.stringify(mtxt));

  /* ============ 4. Easy dogs round: 12 real pieces, none locked ============ */
  await startDogs('snjD12');
  let s = await snap();
  check('Easy = 12 pieces', s.total === 12, String(s.total));
  check('0 locked at start, all pieces unlocked', s.locked === 0 && s.pieces.every(p => !p.locked), '');
  check('every piece has a distinct correct slot', new Set(s.pieces.map(p => p.cx + ',' + p.cy)).size === 12, '');
  check('round source is the built-in dogs art', s.source === 'dogs', s.source);
  check('HUD counter 0/12', (await page.locator('#snjCount').textContent()) === '0/12', '');
  check('🔀 Shuffle fallback visible in the HUD (motion not granted)', await page.locator('#snjShuf').isVisible());

  /* ============ 5. a REAL pointer drag of piece 0 into its slot ============ */
  const sfx0 = (await snap()).sfxCount;
  await page.evaluate(() => window.__BG_DEBUG.snapRaise(0));   /* make piece 0 topmost so the finger gets IT */
  s = await snap();
  const g = s.grid, p0 = s.pieces[0];
  const sx = p0.x + g.cw / 2, sy = p0.y + g.ch / 2;            /* grab its centre... */
  const ex = p0.cx + g.cw / 2, ey = p0.cy + g.ch / 2;          /* ...drop on its slot's centre */
  console.log('drag piece0', JSON.stringify({ from: [sx | 0, sy | 0], to: [ex | 0, ey | 0], snapR: g.snapR }));
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  for (let i = 1; i <= 16; i++) {
    await page.mouse.move(sx + (ex - sx) * i / 16, sy + (ey - sy) * i / 16);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  await page.waitForTimeout(350);
  s = await snap();
  check('dragged piece 0 LOCKED into its slot', s.pieces[0].locked === true, JSON.stringify(s.pieces[0]));
  check('locked piece sits exactly on its slot', Math.abs(s.pieces[0].x - s.pieces[0].cx) < 0.6 && Math.abs(s.pieces[0].y - s.pieces[0].cy) < 0.6, '');
  check('HUD counter shows 1/12', (await page.locator('#snjCount').textContent()) === '1/12', '');
  check('snap sound path ran (sfxCount incremented)', s.sfxCount > sfx0, sfx0 + ' -> ' + s.sfxCount);

  /* ============ 6. mid-game screenshot, then complete via snapPlace -> WIN ============ */
  await page.evaluate(() => { window.__BG_DEBUG.snapPlace(1); window.__BG_DEBUG.snapPlace(5); window.__BG_DEBUG.snapPlace(9); });
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(OUT, 'jigsaw-play-v14.png') });
  console.log('saved jigsaw-play-v14.png');
  await page.evaluate(() => { for (let i = 0; i < 12; i++) window.__BG_DEBUG.snapPlace(i); });
  await page.waitForSelector('#gameLayer #snjWin:not(.hidden)', { timeout: 4000 });
  s = await snap();
  check('all 12 placed -> WIN', s.locked === 12 && s.state === 'win', s.locked + ' ' + s.state);
  const wt = await page.locator('#snjWTime').textContent();
  check('win panel shows a time', /^\d+:\d\d$/.test(wt), JSON.stringify(wt));
  const best = await page.evaluate(() => localStorage.getItem('busgames.snap_best_12'));
  check('best time persisted to busgames.snap_best_12', best !== null && parseInt(best, 10) > 0, JSON.stringify(best));
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT, 'jigsaw-win-v14.png') });
  console.log('saved jigsaw-win-v14.png');

  /* ============ 7. exit -> menu; no rAF leak across 4 more launch/exit cycles ============ */
  await goHome();
  d = await dbg();
  check('back on the menu, rafLoops === 1', d.rafLoops === 1, JSON.stringify(d));
  const gone = await page.evaluate(() => window.__BG_DEBUG.snap === undefined &&
    window.__BG_DEBUG.snapPlace === undefined && window.__BG_DEBUG.snapMaxFrameMs === undefined &&
    document.getElementById('gameLayer').innerHTML === '');
  check('full teardown: debug hooks removed, gameLayer emptied', gone, '');
  const cardBest = await page.evaluate(() => document.querySelector('[data-best="snap_best_12"]').textContent);
  check('menu card "★ Best" refreshed from snap_best_12', parseInt(cardBest, 10) > 0, cardBest);
  let leakOK = true;
  for (let i = 0; i < 3; i++) {
    await launchJigsaw();
    d = await dbg(); if (d.rafLoops !== 1) leakOK = false;
    await goHome();
    await page.waitForTimeout(150);
    d = await dbg(); if (d.rafLoops !== 1) leakOK = false;
  }
  check('rafLoops stays 1 across 3 more launch/exit cycles', leakOK, JSON.stringify(d));

  /* ============ 8. motion: tilt moves UNLOCKED pieces, never LOCKED; shake scrambles ============ */
  await launchJigsaw();
  await startDogs('snjD12');
  await page.evaluate(() => window.__BG_DEBUG.snapPlace(0));
  s = await snap();
  /* the unlocked piece farthest from the left wall (the tilt will push everything left) */
  let tgt = -1, tx = -1;
  s.pieces.forEach(p => { if (!p.locked && p.x > tx) { tx = p.x; tgt = p.id; } });
  const before = { lockedX: s.pieces[0].x, lockedY: s.pieces[0].y, x: s.pieces[tgt].x, y: s.pieces[tgt].y };
  await page.evaluate(() => { for (let i = 0; i < 6; i++) window.__BG_DEBUG.snapMotion(6, 0, 9.8); });
  await page.waitForTimeout(1000);
  s = await snap();
  const dUn = Math.hypot(s.pieces[tgt].x - before.x, s.pieces[tgt].y - before.y);
  const dLk = Math.hypot(s.pieces[0].x - before.lockedX, s.pieces[0].y - before.lockedY);
  check('tilt (synthetic devicemotion) moved an unlocked piece > 20px over 1s', dUn > 20, dUn.toFixed(1) + 'px');
  check('tilt did NOT move the locked piece', dLk === 0, dLk.toFixed(3) + 'px');
  /* shake: 5 high-magnitude samples within one tick -> the real detector fires a scramble */
  const beforeAll = s.pieces.filter(p => !p.locked).map(p => [p.id, p.x, p.y]);
  await page.evaluate(() => { for (let i = 0; i < 5; i++) window.__BG_DEBUG.snapMotion(26, -20, 42); });
  const toast1 = await page.evaluate(() => Array.from(document.querySelectorAll('#snjToasts .stoast')).map(e => e.textContent).join('|'));
  check('shake detector fired the "Shaken!" toast', /Shaken/.test(toast1), JSON.stringify(toast1));
  await page.waitForTimeout(550);
  s = await snap();
  let moved = 0;
  beforeAll.forEach(b => { const p = s.pieces[b[0]]; if (Math.hypot(p.x - b[1], p.y - b[2]) > 4) moved++; });
  check('shake scrambled the unlocked pieces (positions changed)', moved >= Math.ceil(beforeAll.length * 0.5), moved + '/' + beforeAll.length);
  check('locked piece still exactly on its slot after the shake', (() => {
    const p = s.pieces[0]; return p.locked && Math.abs(p.x - p.cx) < 0.6 && Math.abs(p.y - p.cy) < 0.6;
  })(), '');
  await page.evaluate(() => window.__BG_DEBUG.snapScramble());
  await page.waitForTimeout(120);
  const toast2 = await page.evaluate(() => Array.from(document.querySelectorAll('#snjToasts .stoast')).map(e => e.textContent).join('|'));
  check('snapScramble() (the 🔀 Shuffle path) also toasts', /Shaken/.test(toast2), '');

  /* ============ 9. perf: HARD (48) + motion physics for 5s, no frame > 80ms ============ */
  await page.locator('#gameLayer #snjBack').tap();
  await page.waitForSelector('#gameLayer #snjStart:not(.hidden)', { timeout: 4000 });
  await startDogs('snjD48');
  s = await snap();
  check('Hard = 48 pieces', s.total === 48, String(s.total));
  await page.evaluate(() => {
    for (let i = 0; i < 8; i++) window.__BG_DEBUG.snapMotion(3, 2, 9.8);
    window.__BG_DEBUG.snapScramble();
  });
  await page.waitForTimeout(5300);   /* the rolling max covers ONLY the last 3s -> excludes the cut */
  const maxMs = await page.evaluate(() => window.__BG_DEBUG.snapMaxFrameMs);
  maxMsOut = maxMs || 0;
  check('48-piece + physics: worst frame in the last 3s < 80ms', maxMs > 0 && maxMs < 80, maxMsOut.toFixed(1) + 'ms');

  /* ============ 10. the REAL photo pipeline: 2 generated JPEGs -> stash -> a photo round ============ */
  await page.locator('#gameLayer #snjBack').tap();
  await page.waitForSelector('#gameLayer #snjStart:not(.hidden)', { timeout: 4000 });
  /* generate 2 small valid JPEGs with the page's own canvas (guaranteed-decodable) */
  const datas = await page.evaluate(() => ['#e8590c', '#5c7cfa'].map((col, i) => {
    const c = document.createElement('canvas'); c.width = 480; c.height = 360;
    const x = c.getContext('2d');
    x.fillStyle = col; x.fillRect(0, 0, 480, 360);
    x.fillStyle = '#fff'; x.fillRect(40 + i * 60, 40, 200, 150);
    x.fillStyle = '#222'; x.font = '40px sans-serif'; x.fillText('photo ' + (i + 1), 60, 300);
    return c.toDataURL('image/jpeg', 0.9);
  }));
  const f1 = path.join(OUT, 'snap-fixture-1.jpg'), f2 = path.join(OUT, 'snap-fixture-2.jpg');
  fs.writeFileSync(f1, Buffer.from(datas[0].split(',')[1], 'base64'));
  fs.writeFileSync(f2, Buffer.from(datas[1].split(',')[1], 'base64'));
  await page.setInputFiles('#gameLayer #snjFile', [f1, f2]);
  await page.waitForFunction(() => {
    const el = document.getElementById('snjStash');
    return window.__BG_DEBUG.snap && window.__BG_DEBUG.snap.stash === 2 && el && /2 photos/.test(el.textContent);
  }, null, { timeout: 12000 });
  s = await snap();
  check('photo change handler ran end-to-end: stash count is 2', s.stash === 2, String(s.stash) + ' (persisted=' + s.persisted + ')');
  const stxt = await page.locator('#gameLayer #snjStash').textContent();
  check('"saved on this device" confirmation shows the count', /2 photos/.test(stxt), JSON.stringify(stxt));
  console.log('IndexedDB persisted in this context:', s.persisted, '(memory fallback is expected + handled when false)');
  await page.locator('#gameLayer #snjD12').tap();
  await page.locator('#gameLayer #snjGo').tap();
  await page.waitForFunction(() => window.__BG_DEBUG.snap && window.__BG_DEBUG.snap.state === 'play', null, { timeout: 8000 });
  s = await snap();
  check('a round started from a STASHED PHOTO', s.source === 'photo', s.source);
  check('photo round cut into 12 pieces on Easy', s.total === 12, String(s.total));

  /* ============ 11. final teardown + zero errors ============ */
  await goHome();
  d = await dbg();
  check('final rafLoops === 1', d.rafLoops === 1, JSON.stringify(d));
  check('mounts === destroys across 5 launch/exit cycles', d.mounts === d.destroys && d.mounts === 5, JSON.stringify(d));
  await browser.close();

  check('0 pageerror', pageErrors.length === 0, JSON.stringify(pageErrors));
  check('0 console.error', consoleErrors.length === 0, JSON.stringify(consoleErrors));
  console.log('===========================================================================================');
  const verdict = (nFail === 0 && pageErrors.length === 0 && consoleErrors.length === 0);
  console.log((verdict ? 'RESULT: ALL CLEAN' : 'RESULT: ' + nFail + ' FAILURE(S)') +
    '  (checks=' + (nPass + nFail) + ', pass=' + nPass + ', pageerrors=' + pageErrors.length +
    ', console.errors=' + consoleErrors.length + ', maxFrameMs48pc=' + maxMsOut.toFixed(1) + ')');
  if (!verdict) process.exitCode = 1;
})().catch(e => { console.error('SCRIPT ERROR:', e); process.exit(1); });
