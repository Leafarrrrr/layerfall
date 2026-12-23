/* Layerfall - boot + main loop (fixed 60 Hz simulation steps, speed x1/x2/x4). */
(function (LF) {
  'use strict';
  const STEP = 1 / 60;
  let R, last = 0, acc = 0, rt = 0, shown = '', slow = 16, eased = 0;
  function boot() {
    LF.Save.load();
    const cv = document.getElementById('cv');
    R = LF.R = new LF.Renderer(cv);
    R.resize();
    LF.UI.init(R);
    const errs = LF.validateMaps();
    if (errs.length) console.warn('Map problems:', errs);
    // the canvas draws text too, so ask for the fonts now instead of on first use
    if (document.fonts && document.fonts.load) for (const w of [400, 600, 700]) document.fonts.load(w + ' 16px DINish').catch(() => {});
    LF.UI.showMenu();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(onResize, 250));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
    requestAnimationFrame(loop);
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  const draw = (dt) => (LF.App.screen === 'research' ? LF.ResearchView.frame(dt) : R.frame(dt));
  // Resizing wipes the canvas, so draw again at once: waiting for the next frame would show a blank flash.
  function onResize() { clearTimeout(rt); rt = setTimeout(() => { R.resize(); LF.UI.layout(); draw(0); }, 80); }

  /* Phones dim after about 30 s without a touch, which is easily one wave. Keep the screen on while a wave is running. */
  let lock = null, asking = false;
  function keepAwake(on) {
    if (!navigator.wakeLock || asking) return;
    if (on && !lock && !document.hidden) {
      asking = true;
      navigator.wakeLock.request('screen').then((l) => { lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; }); }).catch(() => {}).then(() => { asking = false; });
    } else if (!on && lock) { const l = lock; lock = null; l.release().catch(() => {}); }
  }

  let awakeT = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const S = LF.App;
    // Nothing moves on these screens: draw them less often and save the battery.
    const wait = S.screen === 'levels' ? 400 : S.modal ? 90 : S.screen === 'research' && !LF.ResearchView.busy() ? 45 : 0;
    if (wait && shown === S.screen && now - last < wait) return;
    // Under about 25 frames a second for a while: lower the resolution a step. (Low Power Mode's steady 30 is fine.)
    if (!wait && shown === S.screen && last) {
      slow += (Math.min(200, now - last) - slow) * 0.03;
      if (slow > 40 && now - eased > 4000) { eased = now; slow = 16; R.ease(); }
    }
    shown = S.screen;
    const dt = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    awakeT -= dt;
    if (awakeT <= 0) { awakeT = 1; keepAwake(S.screen === 'game' && !!S.game && S.game.started && !S.game.over && !S.paused && !S.modal); }
    if (S.screen === 'research') { draw(dt); return; }
    let g = null;
    if (S.screen === 'game' && S.game) {
      g = S.game;
      if (!S.paused && !S.modal && !g.over) {
        acc += dt * S.speed;
        let n = 0;
        while (acc >= STEP && n < 16) { g.step(STEP); acc -= STEP; n++; }
        if (n >= 16) acc = 0;
      } else acc = 0;
    } else if (S.screen === 'menu' && S.demo) {
      g = S.demo;
      LF.UI.demoTick();
      if (!S.modal) {
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 6) { g.step(STEP); acc -= STEP; n++; }
        if (n >= 6) acc = 0;
      }
    }
    if (g) {
      const ev = g.events;
      g.events = [];
      R.consume(ev);
      if (S.screen === 'game') { LF.Audio.fromEvents(ev); LF.UI.onEvents(ev); }
    }
    draw(dt);
    if (S.screen === 'game' && S.game) LF.UI.tick(dt);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(window.LF);
