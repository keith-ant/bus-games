/* verify-audio.js — mobile-audio verification for bus-games.html (v1.1)
   Run (from tests/): PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node verify-audio.js */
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

const COUNT_CTX = `(() => {
  const Real = window.AudioContext || window.webkitAudioContext;
  window.__ctxCount = 0;
  function Wrapped(...a) { window.__ctxCount++; return new Real(...a); }
  Wrapped.prototype = Real.prototype;
  window.AudioContext = Wrapped;
  if (window.webkitAudioContext) window.webkitAudioContext = Wrapped;
})();`;

(async () => {
  const pageErrors = [];
  const consoleErrors = [];

  const browser = await chromium.launch({
    executablePath: '/opt/pw-browsers/chromium',
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const wire = (p) => {
    p.on('pageerror', (e) => pageErrors.push(String((e && e.message) || e)));
    p.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  };

  /* ============ PAGE 1: interactive unlock / gameplay ============ */
  const page = await ctx.newPage();
  wire(page);
  await page.addInitScript(COUNT_CTX);
  await page.goto(URL);
  await page.waitForTimeout(700);

  // fresh-localStorage defaults, BEFORE any gesture
  const pre = await page.evaluate(() => ({
    ls: localStorage.getItem('busgames.bg_mute'),
    muted: BusGames.audio.muted,
    ctx: !!BusGames.audio.ctx,
    hintShown: !document.getElementById('muteHint').classList.contains('off'),
    pulsing: document.getElementById('muteBtn').classList.contains('lock'),
  }));
  check('fresh localStorage: bg_mute unset, muted === false', pre.ls === null && pre.muted === false, JSON.stringify(pre.ls) + ' / muted=' + pre.muted);
  check('pre-unlock: no AudioContext yet (lazy)', pre.ctx === false, 'ctx=' + pre.ctx);
  check('pre-unlock: mute button pulses + "tap for sound" hint shown', pre.pulsing && pre.hintShown, JSON.stringify(pre));

  // --- the realistic first tap: somewhere neutral on the home screen ---
  await page.touchscreen.tap(80, 60);
  await page.waitForTimeout(450);

  const post = await page.evaluate(() => {
    const A = BusGames.audio;
    return {
      hasCtx: !!A.ctx,
      state: A.ctx ? A.ctx.state : 'none',
      unlockedFlag: A.unlocked,
      masterGain: A.master ? A.master.gain.value : -1,
      masterConnected: !!A.master,
      muted: A.muted,
      keepExists: !!A.keepEl,
      keepPaused: A.keepEl ? A.keepEl.paused : true,
      keepLoop: A.keepEl ? A.keepEl.loop : false,
      ctxCount: window.__ctxCount,
      honked: A._honked,
      hintShown: !document.getElementById('muteHint').classList.contains('off'),
      pulsing: document.getElementById('muteBtn').classList.contains('lock'),
    };
  });
  check('after tap: AudioContext exists', post.hasCtx);
  check("after tap: ctx.state === 'running'", post.state === 'running', post.state);
  check('after tap: keep-alive <audio> exists, looping and NOT paused', post.keepExists && post.keepLoop && !post.keepPaused, JSON.stringify({ exists: post.keepExists, paused: post.keepPaused, loop: post.keepLoop }));
  check('after tap: master gain > 0', post.masterGain > 0, post.masterGain);
  check('after tap: muted === false by default', post.muted === false, post.muted);
  check('after tap: confirmation honk fired once', post.honked === true, post.honked);
  check('after tap: pulse + hint cleared', !post.pulsing && !post.hintShown, JSON.stringify({ pulsing: post.pulsing, hint: post.hintShown }));
  check('exactly 1 AudioContext after unlock', post.ctxCount === 1, post.ctxCount);

  // no "sound blocked" toast should be up (state is running)
  await page.waitForTimeout(900);
  const toastTxt = await page.evaluate(() => {
    const t = document.getElementById('shellToast');
    return t.classList.contains('show') ? t.textContent : '';
  });
  check('no "sound blocked" toast when audio is running', !/blocked/i.test(toastTxt), JSON.stringify(toastTxt));

  // mute toggle: tap -> muted (gain 0), tap -> unmuted (gain back) + blip self-test
  await page.locator('#muteBtn').tap();
  await page.waitForTimeout(150);
  const m1 = await page.evaluate(() => ({ m: BusGames.audio.muted, g: BusGames.audio.master.gain.value, ls: localStorage.getItem('busgames.bg_mute') }));
  check('mute toggle -> muted, master gain 0, persisted "1"', m1.m === true && m1.g === 0 && m1.ls === '1', JSON.stringify(m1));
  await page.locator('#muteBtn').tap();
  await page.waitForTimeout(150);
  const m2 = await page.evaluate(() => ({ m: BusGames.audio.muted, g: BusGames.audio.master.gain.value, ls: localStorage.getItem('busgames.bg_mute') }));
  check('unmute toggle -> master gain restored > 0, persisted "0"', m2.m === false && m2.g > 0.8 && m2.ls === '0', JSON.stringify(m2));

  /* --- 4. Launch Junie, run 3s, exit, relaunch --- */
  async function launchJunie() {
    await page.locator('[data-id="junie-poop-patrol"]').tap();
    await page.waitForSelector('#gameLayer.on.jpp #startbtn', { timeout: 4000 });
  }
  async function goHome() {
    await page.locator('#homeBtn').tap();
    await page.waitForFunction(() => document.getElementById('menu').style.display !== 'none' && !document.getElementById('gameLayer').classList.contains('on'), null, { timeout: 4000 });
  }
  await launchJunie();
  await page.locator('#gameLayer #startbtn').tap({ force: true });
  await page.waitForFunction(() => window.__jpp && window.__jpp.getState() === 'play', null, { timeout: 4000 });
  await page.waitForTimeout(3000);
  const inGame = await page.evaluate(() => ({
    ctxCount: window.__ctxCount,
    state: BusGames.audio.ctx.state,
    keepPlaying: BusGames.audio.keepEl && !BusGames.audio.keepEl.paused,
    raf: window.__BG_DEBUG.rafLoops,
  }));
  check('in-game after 3s: still exactly 1 AudioContext (game reuses shared ctx)', inGame.ctxCount === 1, JSON.stringify(inGame));
  check("in-game after 3s: ctx still 'running', keep-alive still playing", inGame.state === 'running' && inGame.keepPlaying, JSON.stringify(inGame));
  await goHome();
  await launchJunie();
  await page.waitForTimeout(500);
  await goHome();
  const fin = await page.evaluate(() => ({ ctxCount: window.__ctxCount, raf: window.__BG_DEBUG.rafLoops, mounts: window.__BG_DEBUG.mounts, destroys: window.__BG_DEBUG.destroys, state: BusGames.audio.ctx.state }));
  check('after exit + relaunch + exit: exactly 1 AudioContext', fin.ctxCount === 1, JSON.stringify(fin));
  check('after exit + relaunch + exit: 1 rAF loop, mounts === destroys', fin.raf === 1 && fin.mounts === fin.destroys, JSON.stringify(fin));
  await page.screenshot({ path: path.join(OUT, 'audio-home.png') });

  /* ============ PAGE 2: OfflineAudioContext renders (prove the graphs make signal) ============ */
  const page2 = await ctx.newPage();
  wire(page2);
  await page2.goto(URL);
  await page2.waitForTimeout(400);

  const honkPeak = await page2.evaluate(async () => {
    const A = BusGames.audio;
    const oc = new OfflineAudioContext(1, 22050, 44100); // 0.5s
    const og = oc.createGain(); og.gain.value = 1; og.connect(oc.destination);
    const sv = { ctx: A.ctx, master: A.master, nb: A._nb };
    A.ctx = oc; A.master = og; A._nb = null;
    A.honk();
    const buf = await oc.startRendering();
    A.ctx = sv.ctx; A.master = sv.master; A._nb = null;
    const d = buf.getChannelData(0); let p = 0;
    for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > p) p = v; }
    return p;
  });
  check('OfflineAudioContext render: honk jingle peak > 0.01', honkPeak > 0.01, 'peak=' + honkPeak.toFixed(4));

  const gruntPeak = await page2.evaluate(async () => {
    const A = BusGames.audio;
    const oc = new OfflineAudioContext(1, 22050, 44100); // 0.5s
    const og = oc.createGain(); og.gain.value = 1; og.connect(oc.destination);
    const sv = { ctx: A.ctx, master: A.master };
    A.ctx = oc; A.master = og; A._nb = null;
    BusGames.launch('junie-poop-patrol');   // mount -> initAudio binds to the (offline) shared ctx
    window.__jpp.grunt();                   // neighbor grunt/clank through game master -> shared master
    const buf = await oc.startRendering();
    BusGames.exit();
    A.ctx = sv.ctx; A.master = sv.master; A._nb = null;
    const d = buf.getChannelData(0); let p = 0;
    for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > p) p = v; }
    return p;
  });
  check('OfflineAudioContext render: grunt sfx peak > 0.01', gruntPeak > 0.01, 'peak=' + gruntPeak.toFixed(4));

  await browser.close();

  check('0 pageerror', pageErrors.length === 0, JSON.stringify(pageErrors));
  check('0 console.error', consoleErrors.length === 0, JSON.stringify(consoleErrors));

  /* ============ report ============ */
  const w = Math.max(...rows.map((r) => r.name.length)) + 2;
  console.log('\n' + '='.repeat(w + 40));
  for (const r of rows) console.log((r.ok ? 'PASS  ' : 'FAIL  ') + r.name.padEnd(w) + (r.detail ? ' | ' + r.detail : ''));
  console.log('='.repeat(w + 40));
  const bad = rows.filter((r) => !r.ok).length;
  console.log(`RESULT: ${bad === 0 ? 'ALL CLEAN' : bad + ' FAILURE(S)'}  (pageerrors=${pageErrors.length}, console.errors=${consoleErrors.length}, ctxState=${post.state}, honkPeak=${honkPeak.toFixed(4)}, gruntPeak=${gruntPeak.toFixed(4)})`);
})().catch((e) => { console.error('SCRIPT ERROR:', e); process.exit(1); });
