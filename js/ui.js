/* Layerfall - UI + game flow: menu, level select, HUD, sheets, abilities, results, settings. */
(function (LF) {
  'use strict';
  const A = LF.Art, Save = LF.Save;
  const ICON = {
    pause: '<path d="M6 3h5.2L9.6 21H4.4z"/><path d="M14.2 3h5.2l-1.6 18h-5.2z"/>',
    play: '<path d="M7 4v16l13-8z"/>',
    heart: '<path d="M12 21.2 3.6 13A5.4 5.4 0 0 1 12 6.3 5.4 5.4 0 0 1 20.4 13z"/>',
    coin: '<path d="M12 2 21 7v10l-9 5-9-5V7z"/><path d="M12 5.5 18 9v6l-6 3.5L6 15V9z" fill="#fff" opacity=".28"/>',
    wave: '<g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M2 7c2.5-2.4 4.5-2.4 7 0s4.5 2.4 7 0 4.5-2.4 6 0"/><path d="M2 13c2.5-2.4 4.5-2.4 7 0s4.5 2.4 7 0 4.5-2.4 6 0"/><path d="M2 19c2.5-2.4 4.5-2.4 7 0s4.5 2.4 7 0 4.5-2.4 6 0" opacity=".55"/></g>',
    layers: '<path d="m12 3 10 5-10 5L2 8z"/><path d="m2 12 10 5 10-5M2 16l10 5 10-5" fill="none" stroke="currentColor" stroke-width="2"/>',
    back: '<path d="M15.5 3 6.5 12l9 9 1.9-1.9L10.3 12l7.1-7.1z"/>',
    close: '<path d="M5.6 4.2 12 10.6l6.4-6.4 1.4 1.4-6.4 6.4 6.4 6.4-1.4 1.4-6.4-6.4-6.4 6.4-1.4-1.4 6.4-6.4-6.4-6.4z"/>',
    gear: '<path d="M10 2h4l.6 2.6 2.2 1.2 2.5-1 2 3.4-2 1.8v2.5l2 1.8-2 3.4-2.5-1-2.2 1.2L14 22h-4l-.6-2.6-2.2-1.2-2.5 1-2-3.4 2-1.8V11.5l-2-1.8 2-3.4 2.5 1 2.2-1.2z"/><circle cx="12" cy="12" r="3.2" fill="#15171c"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.2 9.3a2.9 2.9 0 1 1 4.2 2.6c-.9.5-1.4 1.1-1.4 2.1v.6" fill="none" stroke="#15171c" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="17.6" r="1.3" fill="#15171c"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/>',
    star: '<path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"/>',
    chevR: '<path d="M8 3h5l7 9-7 9H8l7-9z"/>',
    roots: '<circle cx="12" cy="4.5" r="3"/><path d="M12 7v4M12 11c-5 0-7 3-7 7M12 11c5 0 7 3 7 7M12 11v9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
    infinity: '<path d="M7 8.5c-2 0-3.5 1.6-3.5 3.5S5 15.5 7 15.5c3.4 0 6.6-7 10-7 2 0 3.5 1.6 3.5 3.5s-1.5 3.5-3.5 3.5c-3.4 0-6.6-7-10-7z" fill="none" stroke="currentColor" stroke-width="2.6"/>',
    restart: '<path d="M12 4a8 8 0 1 1-7.4 5H2l4-5 4 5H7.2A5.4 5.4 0 1 0 12 6.6z"/>',
    undo: '<path d="M9 5 3 10l6 5v-3.4c4.6 0 7.4 1.4 9.4 5.4-.6-5.6-3.6-9.4-9.4-9.6z"/>',
  };
  // `color` as well as `fill`: some icons are drawn with stroke="currentColor"
  const svg = (n, c, s) => `<svg class="ic" width="${s || 22}" height="${s || 22}" viewBox="0 0 24 24" fill="${c || 'currentColor'}"${c && c !== 'currentColor' ? ` color="${c}"` : ''} aria-hidden="true">${ICON[n] || ''}</svg>`;
  const fmt = (n) => { n = Math.floor(n); return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'K' : n.toLocaleString('en-AU'); };
  const resIcon = (r, s) => svg('coin', LF.RES[r].color, s || 18);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  LF.svg = svg; LF.fmt = fmt; LF.resIcon = resIcon;

  /* ---------- small canvas icons ---------- */
  function prep(cv, size) {
    const d = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(size * d); cv.height = Math.round(size * d);
    const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0);
    return x;
  }
  LF.towerIcon = function (cv, type, size) {
    const x = prep(cv, size), D = LF.TOWERS[type];
    x.save(); x.scale(size, size); x.translate(0.5, 0.5);
    x.beginPath(); A.rr(x, -0.46, -0.46, 0.92, 0.92, 0.14);
    const g = x.createLinearGradient(-0.46, -0.46, 0.46, 0.46); g.addColorStop(0, A.shade(D.color, 0.2)); g.addColorStop(1, A.shade(D.color, -0.12));
    x.fillStyle = g; x.fill(); x.scale(1.3, 1.3); A.glyph(x, D.glyph, '#fff', D.color); x.restore();
  };
  LF.glyphIcon = function (cv, glyph, size, color, bg) {
    const x = prep(cv, size);
    x.save(); x.scale(size, size); x.translate(0.5, 0.5); x.scale(1.5, 1.5); A.glyph(x, glyph, color || '#fff', bg || '#000'); x.restore();
  };
  const ABIL_GLYPH = { strike: 'fireball', freeze: 'freezing', seal: 'seal', collapse: 'collapse' };
  const enemyImg = {};
  LF.enemyIcon = function (type) {
    if (enemyImg[type]) return enemyImg[type];
    const sp = A.enemySprite(type, 30);
    const c = A.canvas(32, 32), x = c.getContext('2d');
    x.translate(16, 16); x.rotate(-Math.PI / 2); x.drawImage(sp.c, -sp.c.width / 2, -sp.c.height / 2);
    return (enemyImg[type] = c.toDataURL());
  };
  /* three slabs of coloured stone, one enemy falling through, the core at the bottom */
  LF.drawLogo = function (cv, size) {
    const x = prep(cv, size), cx = 0.5, W = 0.64, H = 0.27, TH = 0.05, Y = [0.2, 0.5, 0.8];
    const edge = ['#ffcf7a', '#3ed3e2', '#b67dff'], hi = ['#8a6a45', '#2f7480', '#65508f'], lo = ['#4a3826', '#173d46', '#33264f'];
    x.save(); x.scale(size, size);
    const diamond = (cy, k) => { x.beginPath(); x.moveTo(cx, cy - (H / 2) * k); x.lineTo(cx + (W / 2) * k, cy); x.lineTo(cx, cy + (H / 2) * k); x.lineTo(cx - (W / 2) * k, cy); x.closePath(); };
    const beam = (y0, y1, c0, c1, w) => { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, A.rgba(c0, 0)); g.addColorStop(1, A.rgba(c1, 0.95)); x.fillStyle = g; x.fillRect(cx - w / 2, y0, w, y1 - y0); };
    const slab = (i) => {
      const cy = Y[i];
      x.beginPath(); x.moveTo(cx - W / 2, cy); x.lineTo(cx, cy + H / 2); x.lineTo(cx + W / 2, cy); x.lineTo(cx + W / 2, cy + TH); x.lineTo(cx, cy + H / 2 + TH); x.lineTo(cx - W / 2, cy + TH); x.closePath();
      x.fillStyle = A.mix(edge[i], '#0a0c11', 0.42); x.fill();
      const g = x.createLinearGradient(cx - W / 2, cy - H / 2, cx + W / 2, cy + H / 2); g.addColorStop(0, hi[i]); g.addColorStop(1, lo[i]);
      diamond(cy, 1); x.fillStyle = g; x.fill(); x.lineJoin = 'round'; x.lineWidth = 0.02; x.strokeStyle = edge[i]; x.stroke();
    };
    const hole = (i) => { x.beginPath(); x.ellipse(cx, Y[i], 0.092, 0.042, 0, 0, Math.PI * 2); x.fillStyle = '#05060a'; x.fill(); x.lineWidth = 0.016; x.strokeStyle = edge[i + 1]; x.stroke(); };
    slab(2);
    beam(Y[1] + 0.1, Y[2] - 0.02, '#b67dff', '#7fe9f5', 0.05);
    x.save(); x.translate(cx, Y[2] - 0.012); x.beginPath(); A.poly(x, 6, 0.074, Math.PI / 6); x.fillStyle = '#35c6d6'; x.fill(); x.lineWidth = 0.014; x.strokeStyle = '#e9fdff'; x.stroke(); x.restore();
    slab(1); hole(1);
    beam(Y[0] + 0.08, Y[1] - 0.075, '#ff6b81', '#ff6b81', 0.07);
    x.save(); x.translate(cx, Y[1] - 0.072); x.rotate(0.42); x.beginPath(); A.rr(x, -0.056, -0.056, 0.112, 0.112, 0.024); x.fillStyle = '#ff5f78'; x.fill(); x.lineWidth = 0.013; x.strokeStyle = '#ffd3da'; x.stroke(); x.restore();
    slab(0); hole(0);
    x.restore();
  };

  /* ---------- app state ---------- */
  const S = (LF.App = { screen: 'menu', game: null, demo: null, speed: 1, paused: false, sel: null, focusCard: null, aim: null, hudT: 0, undo: null, modal: false, hints: [] });
  let R, root;
  const $ = (s) => root.querySelector(s);
  // Only touch the page when the text really changed: replacing a button's insides mid-tap can lose the tap on iOS.
  const setHtml = (el, html) => { if (el && el._html !== html) { el._html = html; el.innerHTML = html; } };
  const setText = (el, v) => { if (el && el.textContent !== String(v)) el.textContent = v; };
  const UI = (LF.UI = {});

  UI.init = function (renderer) {
    R = renderer; root = document.getElementById('ui');
    root.addEventListener('click', onClick);
    const cv = document.getElementById('cv');
    let down = null;
    cv.addEventListener('pointerdown', (e) => {
      if (S.screen === 'research') { try { cv.setPointerCapture(e.pointerId); } catch (err) { /* already released */ } return LF.ResearchView.pointer('down', e); }
      down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    });
    cv.addEventListener('pointermove', (e) => { if (S.screen === 'research') LF.ResearchView.pointer('move', e); });
    const up = (e) => {
      if (S.screen === 'research') return LF.ResearchView.pointer('up', e);
      if (!down || e.pointerId !== down.id) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t;
      down = null;
      if (moved < 14 && dt < 700 && S.screen === 'game') tapGame(e.clientX, e.clientY, e.pointerType !== 'mouse');
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', (e) => { down = null; if (S.screen === 'research') LF.ResearchView.pointer('cancel', e); });
    cv.addEventListener('wheel', (e) => { if (S.screen === 'research') { e.preventDefault(); LF.ResearchView.wheel(e); } }, { passive: false });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
    document.addEventListener('keydown', onKey);
    for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(ev, () => LF.Audio.unlock(), { passive: true, capture: true });
    const away = () => {
      const g = S.game;
      if (S.screen !== 'game' || !g || g.over) return;
      LF.keepRun(g);
      if (!S.modal) pauseMenu();
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
    window.addEventListener('pagehide', away);
    LF.Audio.on = Save.data.settings.sound;
    R.shakeOn = Save.data.settings.shake;
  };
  UI.layout = function () {
    if (S.screen === 'game') {
      const st = $('#stage');
      if (st) { const r = st.getBoundingClientRect(); R.setArea({ x: r.left + 4, y: r.top + 2, w: r.width - 8, h: r.height - 4 }); }
      focusSel();
    } else if (S.screen === 'menu') {
      const w = window.innerWidth, h = window.innerHeight, cs = getComputedStyle($('.menu')), pt = parseFloat(cs.paddingTop) - 6, pr = parseFloat(cs.paddingRight) - 8; // clear of the notch
      if (w > h) { const x0 = Math.max(w * 0.42, $('.mlist').getBoundingClientRect().right + 12); R.setArea({ x: x0, y: 16, w: w - x0 - pr, h: h - 32 }); }
      else R.setArea({ x: 10, y: pt, w: w - 20, h: Math.max(100, $('.menu .brand').getBoundingClientRect().top - 4 - pt) });
    } else if (S.screen === 'research') LF.ResearchView.resize();
  };

  /* ---------- screens ---------- */
  function setScreen(name, html) {
    S.screen = name; S.modal = false; clearHints();
    root.innerHTML = html || '';
  }
  UI.showMenu = function () {
    const d = Save.data, run = LF.savedRun(d.lastRun), cleared = LF.CAMPAIGN.filter((m) => LF.cleared(m.id)).length;
    const nextLevel = LF.CAMPAIGN.find((m) => !LF.cleared(m.id)), ready = LF.researchReady();
    const endlessOpen = LF.levelUnlocked(LF.mapById('E'));
    const runMap = run && LF.mapById(run.id);
    setScreen('menu', `<div class="screen menu">
      <div class="brand"><canvas id="logo"></canvas><div><h1>Layerfall</h1><p>Tower defence in depth.</p></div></div>
      <div class="mlist">
        ${runMap ? `<button class="mi main" data-a="resume" data-id="${run.id}"><span class="ico">${svg('play', '#fff', 26)}</span><span><b>Continue</b><small>${esc(runMap.endless ? 'Endless' : runMap.id + ' ' + runMap.name)}, wave ${LF.runWave(run)}</small></span><span class="r">${svg('chevR', '#111', 18)}</span></button>` : ''}
        <button class="mi${runMap ? '' : ' main'}" data-a="levels"><span class="ico">${svg('layers', runMap ? '#3ed3e2' : '#fff', 26)}</span><span><b>Play</b><small>${nextLevel ? 'Next: ' + esc(nextLevel.id + ' ' + nextLevel.name) : 'Every level cleared'}</small></span><span class="r">${cleared} / ${LF.CAMPAIGN.length}</span></button>
        <button class="mi" data-a="research"><span class="ico">${svg('roots', '#ffc94a', 26)}</span><span><b>Research</b><small>Spend your crystals</small></span><span class="r">${ready ? `<span class="ready">${ready} ready</span>` : `${LF.researchedCount()} / ${LF.RESEARCH.length}`}</span></button>
        <button class="mi" data-a="play" data-id="E" ${endlessOpen ? '' : 'disabled'}><span class="ico">${svg('infinity', '#b67dff', 26)}</span><span><b>Endless</b><small>${endlessOpen ? 'How deep can you hold?' : 'Clear 1.4 to open'}</small></span><span class="r">${endlessOpen ? 'Best ' + d.endlessBest : svg('lock', '#8f98a7', 18)}</span></button>
        <div class="two"><button class="mi" data-a="howto"><span class="ico">${svg('help', '#c3cad6', 24)}</span><b>How to play</b></button><button class="mi" data-a="settings"><span class="ico">${svg('gear', '#c3cad6', 24)}</span><b>Settings</b></button></div>
      </div>
      <div class="resline">${LF.RES_KEYS.map((r) => `<span>${resIcon(r)}${fmt(d.res[r])} <small>${LF.RES[r].name}</small></span>`).join('')}</div></div>`);
    LF.drawLogo($('#logo'), 76);
    startDemo();
    requestAnimationFrame(() => UI.layout());
  };
  function startDemo() {
    const map = LF.mapById('E'), meta = LF.emptyMeta();
    meta.lives = 100000;
    const g = new LF.Game(map, meta), r = LF.rng(11);
    const kinds = ['pulse', 'frost', 'mortar', 'sniper', 'arc', 'flak', 'drill', 'anchor'];
    g.layers.forEach((L, li) => {
      const plats = [...L.cells.values()].filter((c) => c.kind === 'plat');
      for (let k = 0; k < 7 && plats.length; k++) {
        const c = plats.splice(Math.floor(r() * plats.length), 1)[0];
        let type = kinds[(k + li * 3) % kinds.length];
        if (type === 'drill' && li === g.nL - 1) type = 'pulse';
        const t = g.place(type, li, c.x, c.y, 0); t.lv = 3 + Math.floor(r() * 5); g.refresh(t);
      }
      [...L.cells.values()].filter((c) => c.kind === 'dep').forEach((c) => g.place('miner', li, c.x, c.y, 0));
    });
    g.coins = 0; g.startWave();
    S.demo = g;
    R.setGame(g);
    R.view.t = R.view.target = 1; R.view.hand = 0;
  }
  UI.demoTick = function () {
    const g = S.demo;
    if (g && g.wave >= 12 && !g.enemies.length) startDemo();
    R.view.sway = Math.sin(performance.now() / 6000) * 0.16;
  };

  UI.showLevels = function () {
    const stageInfo = { 1: ['Ingress', '#f2dfb4', 'One and two layers'], 2: ['Cache', '#3ed3e2', 'Three layers'] };
    const nextId = (LF.CAMPAIGN.find((m) => !LF.cleared(m.id)) || {}).id;
    let html = `<div class="screen levels"><div class="bar"><button class="ib" data-a="menu" aria-label="Back">${svg('back')}</button><h2>The Descent</h2><span class="sp"></span><button class="ib" data-a="research" aria-label="Research">${svg('roots', '#ffc94a')}</button></div>`;
    for (const st of [1, 2]) {
      const [nm, col, sub] = stageInfo[st];
      html += `<div class="stage-h" style="--c:${col}"><b>${st}</b><span>${nm}</span><small>${sub}</small></div><div class="lgrid">`;
      for (const m of LF.CAMPAIGN.filter((q) => q.stage === st)) {
        const open = LF.levelUnlocked(m), rec = Save.data.levels[m.id], stars = (rec && rec.stars) || 0, run = LF.savedRun(m.id);
        const pips = `<span class="pips">${m.layers.map((_, i) => `<i style="--c:${LF.LAYER_COLORS[i]}"></i>`).join('')}</span>`;
        const about = run ? `<em>Continue from wave ${LF.runWave(run)}</em>` : `${m.layers.length} layer${m.layers.length > 1 ? 's' : ''}, ${m.waves} waves${m.boss ? ', boss' : ''}`;
        html += `<button class="lv${open ? '' : ' locked'}${m.id === nextId ? ' upnext' : ''}" data-a="play" data-id="${m.id}" ${open ? '' : 'aria-disabled="true"'}>
          <span class="id">${m.id}</span><span><b>${esc(m.name)}${pips}</b><small>${about}</small></span>
          <span class="stars" aria-label="${stars} of 3 stars">${open ? [0, 1, 2].map((i) => (i < stars ? '<i>&#9733;</i>' : '&#9733;')).join('') : svg('lock', '#8f98a7', 20)}</span></button>`;
      }
      html += '</div>';
    }
    const E = LF.mapById('E'), eo = LF.levelUnlocked(E), er = LF.savedRun('E');
    html += `<div class="stage-h" style="--c:#b67dff"><b>&infin;</b><span>Endless</span><small>Unlimited waves</small></div><div class="lgrid">
      <button class="lv${eo ? '' : ' locked'}" data-a="play" data-id="E"><span class="id">${svg('infinity', '#b67dff', 30)}</span><span><b>${E.name}</b><small>${er ? `<em>Continue from wave ${LF.runWave(er)}</em>` : `3 layers, a boss every 10 waves`}</small></span><span class="stars best">${eo ? 'Best ' + Save.data.endlessBest : svg('lock', '#8f98a7', 20)}</span></button></div></div>`;
    setScreen('levels', html);
    R.setGame(null);
  };
  /* A level you left part-way: carry on, or start it again? */
  function askRun(m, run) {
    const w = LF.runWave(run);
    modal(`<h2>${m.endless ? 'Endless' : m.id + ' ' + esc(m.name)}</h2><p>You left this one at wave ${w}, with ${run.lives} ${run.lives === 1 ? 'life' : 'lives'} and ${run.towers.length} tower${run.towers.length === 1 ? '' : 's'}.</p>
      <div class="col"><button class="btn white" data-a="resume" data-id="${m.id}">${svg('play', '#111', 20)}Continue from wave ${w}</button><button class="btn" data-a="fresh" data-id="${m.id}">${svg('restart', '#fff', 20)}Start again</button><button class="btn" data-a="closemodal">Cancel</button></div>`);
  }

  /* ---------- game ---------- */
  UI.startLevel = function (id, resume) {
    const map = LF.mapById(id);
    if (!map) return;
    const meta = LF.computeMeta(), run = LF.savedRun(id);
    let g = null;
    if (resume && run) { try { g = LF.Game.restore(map, meta, run); } catch (e) { g = null; } }
    if (!g) { LF.dropRun(id); g = new LF.Game(map, meta); }
    S.game = g; S.paused = false; S.speed = Save.data.settings.speed || 1; S.sel = null; S.aim = null; S.focusCard = null; S.undo = null; S.demo = null;
    setScreen('game', hudHtml(g));
    R.setGame(g);
    R.view.hand = 0; R.view.t = R.view.target = 0; R.view.sway = 0;
    setPaused(g.started); // back in the middle of a wave: look around first, then press Resume
    buildLayerBar(); buildAbilities();
    UI.layout();
    updateHud();
    if (map.id === '1.1') hint('build', 'Tap a tile next to the road to build a tower.');
    else if (g.nL > 1) hint('layers', `This level has ${g.nL} layers. Anything that gets past you here falls down the shaft to the next one.`, 14000);
    if (!g.started) toast(`${map.endless ? 'Endless' : map.id + ' ' + map.name}${map.endless ? '' : ': ' + map.waves + ' waves'}`, null, 2200);
  };
  function hudHtml(g) {
    return `<div class="hud" id="hud">
      <div class="top">
        <button class="ib" data-a="pause" id="bPause" aria-label="Pause"></button>
        <div class="stat" aria-label="Lives">${svg('heart', '#ff4d5a', 22)}<span id="hLives"></span></div>
        <div class="stat" aria-label="Coins">${svg('coin', '#ffc94a', 22)}<span id="hCoins"></span></div>
        <div class="sp"></div>
        <div class="stat wavebox" aria-label="Wave"><div style="display:flex;align-items:center;gap:6px">${svg('wave', '#fff', 20)}<span id="hWave"></span></div><div class="wbar"><i id="hWbar"></i></div></div>
        <button class="pill" data-a="speed" id="bSpeed" aria-label="Game speed">x1</button>
      </div>
      <div class="layerbar" id="layerBar"></div>
      <div class="stagebox" id="stage"></div>
      <div class="tray">
        <div class="abilwrap"><div class="abils" id="abils"></div><div class="energy" id="energy" aria-label="Ability energy"><div class="seg" id="eSeg"></div><span id="eTime"></span></div></div>
        <div class="sp"></div>
        <button class="next" id="bNext" data-a="next"></button>
      </div>
      <div class="sheet off" id="sheet"></div>
      <div class="toast off" id="toast" role="status"></div>
      <div class="hint hidden" id="hint" role="status"></div>
      <div class="pausebar"><span><b>Paused.</b> You can still build.</span><button data-a="pausemenu">Menu</button><button class="go" data-a="resumeplay">Resume</button></div>
      <div class="aimbar hidden" id="aimbar"></div>
    </div>`;
  }
  function setPaused(on) {
    S.paused = on;
    const h = $('#hud'), b = $('#bPause');
    if (b) { setHtml(b, svg(on ? 'play' : 'pause', '#fff', 22)); b.setAttribute('aria-label', on ? 'Resume' : 'Pause'); }
    if (h && h.classList.contains('paused') !== on) { h.classList.toggle('paused', on); UI.layout(); } // the pause bar takes a row
  }
  function buildLayerBar() {
    const g = S.game, bar = $('#layerBar');
    if (g.nL < 2) { bar.style.display = 'none'; return; }
    const names = LF.layerNames(g.nL);
    bar.innerHTML = g.layers.map((L, i) => `<button class="lt" data-a="layer" data-l="${i}" style="--c:${L.color}" aria-label="Layer ${i + 1} ${names[i]}"><span class="nb">${i + 1}</span><span class="nm">${names[i].toUpperCase()}</span><span class="cnt" id="lc${i}">0</span></button>`).join('') +
      `<button class="lt fan" data-a="fan" id="bFan" aria-label="Fan out the stack">${svg('layers', 'currentColor', 20)}<span>Fan</span></button>`;
  }
  function buildAbilities() {
    const g = S.game, box = $('#abils');
    const list = LF.ABILITY_ORDER.filter((n) => g.meta.abilities.has(n));
    box.innerHTML = list.map((n) => `<button class="ab" data-a="ab" data-n="${n}" style="--c:${LF.ABILITIES[n].color}" aria-label="${LF.ABILITIES[n].name}"><canvas></canvas><span class="cost">${'<i></i>'.repeat(LF.ABILITIES[n].cost)}</span></button>`).join('');
    box.querySelectorAll('.ab').forEach((b) => LF.glyphIcon(b.querySelector('canvas'), ABIL_GLYPH[b.dataset.n], 34, '#fff', LF.ABILITIES[b.dataset.n].color));
    $('#eSeg').innerHTML = '<i></i>'.repeat(g.energyMax);
  }
  function updateHud() {
    const g = S.game;
    if (!g) return;
    const set = (id, v) => setText($('#' + id), v);
    set('hLives', g.lives); set('hCoins', fmt(g.coins));
    set('hWave', g.endless ? `${g.wave}` : `${g.wave}/${g.totalWaves}`);
    const wb = $('#hWbar'); if (wb) wb.style.width = (g.started && g.wave < g.totalWaves ? (1 - g.waveT / g.interval) * 100 : g.wave >= g.totalWaves ? 100 : 0) + '%';
    set('bSpeed', 'x' + S.speed);
    if (g.nL > 1) {
      for (let i = 0; i < g.nL; i++) {
        const n = g.countOn(i), inc = g.incoming(i), el = $('#lc' + i);
        if (el) { setText(el, inc ? `${n} \u25BC${inc}` : n); el.classList.toggle('hot', i === g.nL - 1 && n > 0); }
        const b = root.querySelector(`.lt[data-l="${i}"]`); if (b) b.classList.toggle('on', R.view.target < 0.5 && R.view.hand === i);
      }
      const f = $('#bFan'); if (f) f.classList.toggle('on', R.view.target > 0.5);
    }
    const segs = root.querySelectorAll('#eSeg i'); segs.forEach((s, i) => s.classList.toggle('on', i < g.energy));
    set('eTime', g.energy >= g.energyMax ? 'Full' : !g.started ? '' : Math.ceil((g.energyPeriod - g.energyT) / (1 + g.meta.energyRegen)) + 's');
    root.querySelectorAll('.ab').forEach((b) => { const ok = g.energy >= LF.ABILITIES[b.dataset.n].cost; b.classList.toggle('off', !ok); b.classList.toggle('aim', S.aim === b.dataset.n); });
    updateNext();
    if (S.sel && S.sel.tower) refreshTowerSheet();
    else if (S.sel && !S.sel.tower) refreshBuildSheet();
  }
  function updateNext() {
    const g = S.game, b = $('#bNext');
    if (!b) return;
    const groups = g.nextWaveGroups(), mode = !groups ? 'done' : g.started ? 'next' : 'start', key = mode + g.wave;
    if (b.dataset.k !== key) {
      b.dataset.k = key;
      b.disabled = !groups;
      b.className = 'next ' + mode;
      const prev = (groups || []).map((gr) => `<img alt="${LF.ENEMIES[gr.type].name}" src="${LF.enemyIcon(gr.type)}">${gr.n}`).join(' ');
      b.innerHTML = mode === 'done' ? '<span class="lbl"><b>Last wave</b><small>Hold on</small></span>'
        : mode === 'start' ? `<span class="lbl"><span class="prev">${prev}</span><b>Start wave ${g.wave + 1}</b></span>${svg('play', '#111', 24)}`
        : `<span class="lbl"><span class="prev">${prev}</span><b>Next wave</b><small id="bEarly"></small></span>`;
    }
    if (mode === 'next') setText($('#bEarly'), `+${g.earlyBonus()} if early`);
  }

  /* ---------- taps on the map ---------- */
  const usable = (c) => c && (c.kind === 'plat' || c.kind === 'dep');
  /* A finger is wider than a small tile: a tap on the road right beside a tile means that tile. */
  function nearTile(p) {
    const g = S.game, reach = Math.min(0.35, 9 / R.tileSize());
    let best = null, bd = reach;
    for (let y = p.y - 1; y <= p.y + 1; y++) for (let x = p.x - 1; x <= p.x + 1; x++) {
      if (!usable(g.cell(p.layer, x, y))) continue;
      const d = Math.hypot(Math.max(x - p.fx, 0, p.fx - x - 1), Math.max(y - p.fy, 0, p.fy - y - 1));
      if (d < bd) { bd = d; best = { layer: p.layer, x, y }; }
    }
    return best;
  }
  function tapGame(sx, sy, touch) {
    const g = S.game;
    if (!g || g.over || S.modal) return;
    if (S.aim) return aimTap(sx, sy);
    let p = R.pick(sx, sy);
    if (!p) { closeSheet(); return; }
    if (touch && p.flat && !S.sel) { const c0 = g.cell(p.layer, p.x, p.y); if (!c0 || c0.kind === 'road') p = nearTile(p) || p; }
    if (p.stack) { R.view.hand = p.layer; R.view.target = 0; closeSheet(); LF.Audio.play('ui'); updateHud(); return; }
    if (p.x < 0 || p.y < 0 || p.x >= g.W || p.y >= g.H) { closeSheet(); return; }
    const t = g.towerAt(p.layer, p.x, p.y);
    if (t) { openTower(t); return; }
    const c = g.cell(p.layer, p.x, p.y);
    if (usable(c)) { openBuild(p.layer, p.x, p.y, c); return; }
    closeSheet();
    if (c && c.kind === 'via') toast(`Shaft: anything that gets here drops to layer ${p.layer + 2}`, null, 2200);
    else if (c && c.kind === 'core') toast('The core. Each enemy that reaches it costs lives.', null, 2200);
    else if (c && c.kind === 'arrive') toast(`Enemies from layer ${p.layer} land here`, null, 1800);
  }
  function aimTap(sx, sy) {
    const g = S.game, name = S.aim, p = R.pick(sx, sy);
    if (!p || !p.flat) { endAim(); return; }
    if (name === 'strike') {
      if (p.fx < 0 || p.fy < 0 || p.fx > g.W || p.fy > g.H) { endAim(); return; }
      g.cast('strike', { x: p.fx, y: p.fy, layer: p.layer });
    } else if (name === 'seal') {
      const v = g.layers[p.layer].vias.find((q) => Math.abs(q.x + 0.5 - p.fx) < 1.1 && Math.abs(q.y + 0.5 - p.fy) < 1.1);
      if (!v) { toast('Tap a shaft to seal it', null, 1400); return; }
      g.cast('seal', { via: v, layer: p.layer });
    }
    endAim();
    updateHud();
  }
  function endAim() { S.aim = null; R.targeting = null; const a = $('#aimbar'), h = $('#hud'); if (a) a.classList.add('hidden'); if (h) h.classList.remove('aiming'); updateHud(); }
  function useAbility(name) {
    const g = S.game;
    if (!g || g.over) return;
    if (S.aim === name) { endAim(); return; }
    const chk = g.canCast(name);
    if (!chk.ok || !g.started) { toast(chk.ok ? 'Start the first wave, then use it' : chk.reason, null, 1600); LF.Audio.play('deny'); return; }
    closeSheet();
    if (R.view.target > 0.5) R.view.target = 0;
    const h = R.view.hand;
    if (name === 'freeze' || name === 'collapse') { g.cast(name, { layer: h }); updateHud(); return; }
    if (name === 'seal') {
      const vias = g.layers[h].vias;
      if (!vias.length) { toast('There is no shaft on this layer', null, 1600); LF.Audio.play('deny'); return; }
      if (vias.length === 1) { g.cast('seal', { via: vias[0], layer: h }); updateHud(); return; }
    }
    S.aim = name; R.targeting = name;
    const a = $('#aimbar');
    a.innerHTML = `<span>${name === 'strike' ? 'Tap where to strike' : 'Tap a shaft to seal'}</span><button data-a="aimcancel">Cancel</button>`;
    a.classList.remove('hidden'); $('#hud').classList.add('aiming');
    updateHud();
  }

  /* ---------- sheets ---------- */
  function sheetEl() { return $('#sheet'); }
  function showSheet(html) { const s = sheetEl(); s.innerHTML = html; s.classList.remove('off'); s.scrollTop = 0; $('#toast').classList.add('off'); const h = $('#hud'); if (h) h.classList.add('sheet-open'); requestAnimationFrame(focusSel); }
  function closeSheet() {
    const s = sheetEl();
    if (s) s.classList.add('off');
    const h = $('#hud'); if (h) h.classList.remove('sheet-open');
    S.sel = null; S.focusCard = null; R.sel = null; R.preview = null;
    R.focus.tx = R.focus.ty = 0;
  }
  function focusSel() {
    const s = sheetEl();
    if (!S.sel || !s || s.classList.contains('off') || S.screen !== 'game') { R.focus.tx = R.focus.ty = 0; return; }
    const li = S.sel.tower ? S.sel.tower.layer : S.sel.layer, x = S.sel.tower ? S.sel.tower.x : S.sel.x, y = S.sel.tower ? S.sel.tower.y : S.sel.y;
    const fl = R.fit; if (!fl) return;
    const sx = fl.cxF + (x + 0.5 - S.game.W / 2) * fl.sFlat, sy = fl.cyF + (y + 0.5 - S.game.H / 2) * fl.sFlat;
    // where the sheet will settle, not where its slide-in animation has it now
    const left = s.offsetLeft, top = s.offsetTop, pad = fl.sFlat * 0.95;
    let tx = 0, ty = 0;
    if (s.offsetWidth < window.innerWidth * 0.6) { if (sx + pad > left) tx = left - pad - sx; }
    else if (sy + pad > top) ty = top - pad - sy;
    R.focus.tx = tx; R.focus.ty = ty;
  }
  function openBuild(li, x, y, c) {
    const g = S.game;
    S.sel = { layer: li, x, y, cell: c }; S.focusCard = null;
    R.sel = { layer: li, x, y }; R.preview = null;
    const types = c.kind === 'dep' ? ['miner'] : LF.TOWER_ORDER.filter((t) => t !== 'miner');
    const col = LF.LAYER_COLORS[li];
    const title = c.kind === 'dep' ? `${LF.RES[c.res].name} crystals` : 'Build';
    const sub = c.kind === 'dep' ? 'Crystals pay for research between levels' : 'Tap a tower twice to build it';
    showSheet(`<div class="shh"><div class="t"><b>${title}</b><small>${sub}</small></div>${g.nL > 1 ? `<span class="chip" style="--c:${col}">Layer ${li + 1}</span>` : ''}<button class="ib" data-a="close" aria-label="Close">${svg('close', '#fff', 18)}</button></div>
      <div class="cards">${types.map((t) => `<button class="card" data-a="card" data-t="${t}"><canvas></canvas><b>${LF.TOWERS[t].name}</b><span class="cost" id="cc_${t}"></span></button>`).join('')}</div>
      <div class="desc" id="bdesc"><span class="t">${c.kind === 'dep' ? LF.TOWERS.miner.desc : 'Pick a tower to see what it does.'}</span></div>`);
    sheetEl().querySelectorAll('.card').forEach((b) => LF.towerIcon(b.querySelector('canvas'), b.dataset.t, 38));
    refreshBuildSheet();
    if (c.kind === 'dep') focusCard('miner');
  }
  function refreshBuildSheet() {
    const g = S.game, sel = S.sel;
    if (!sel || sel.tower) return;
    sheetEl().querySelectorAll('.card').forEach((b) => {
      const t = b.dataset.t, chk = g.canBuild(t, sel.layer, sel.x, sel.y), cost = LF.TOWERS[t].cost;
      b.classList.toggle('locked', !!chk.locked);
      b.classList.toggle('dis', !chk.ok && !chk.coins && !chk.locked);
      b.classList.toggle('sel', S.focusCard === t);
      const cc = b.querySelector('.cost');
      setHtml(cc, chk.locked ? `${svg('lock', '#8f98a7', 12)}Research` : !chk.ok && !chk.coins ? 'n/a' : `${svg('coin', chk.coins ? '#ff7a84' : '#ffc94a', 13)}${cost}`);
      cc.classList.toggle('no', !!chk.coins);
    });
    drawBuildDesc();
  }
  /* The line under the cards: what the picked tower does, and whether you can build it right now (coins change while you look). */
  function drawBuildDesc() {
    const g = S.game, sel = S.sel, t = S.focusCard;
    if (!t || !sel || sel.tower) return;
    const D = LF.TOWERS[t], chk = g.canBuild(t, sel.layer, sel.x, sel.y);
    const what = t === 'drill' && sel.layer < g.nL - 1 ? 'Fires down through the floor. The dashed line is the road below.' : D.desc;
    const can = chk.ok ? '<b class="again">Tap it again to build</b>' : chk.coins ? `You need ${D.cost - Math.floor(g.coins)} more coins` : chk.locked ? 'Unlock it in Research' : chk.reason;
    setHtml($('#bdesc'), `<span class="t"><b>${D.name}.</b> ${what}<br><span style="color:${chk.ok ? 'var(--gold)' : '#ff8a94'}">${can}</span></span>${chk.ok ? `<button class="btn gold" data-a="build" data-t="${t}">Build</button>` : ''}`);
  }
  function focusCard(t) { S.focusCard = t; R.preview = t; refreshBuildSheet(); requestAnimationFrame(focusSel); }
  function tapCard(t) {
    const g = S.game, sel = S.sel;
    if (!sel || sel.tower) return;
    if (S.focusCard !== t) { focusCard(t); LF.Audio.play('ui'); return; }
    if (!g.canBuild(t, sel.layer, sel.x, sel.y).ok) { nope($('#bdesc')); return; } // the reason is already on the sheet
    doBuild(t);
  }
  function nope(el) { LF.Audio.play('deny'); el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); }
  function doBuild(t) {
    const g = S.game, sel = S.sel, chk = g.canBuild(t, sel.layer, sel.x, sel.y);
    if (!chk.ok) { toast(chk.reason, null, 1500); LF.Audio.play('deny'); return; }
    const tw = g.build(t, sel.layer, sel.x, sel.y);
    closeSheet();
    if (!tw) return;
    S.undo = { t: tw, until: performance.now() + 4500 };
    toast(`Built ${LF.TOWERS[t].name}`, 'Undo', 4500, () => { if (S.undo && S.undo.t === tw && g.towers.includes(tw)) { g.sell(tw, true); S.undo = null; updateHud(); } });
    if (S.game.map.id === '1.1') { doneHint('build'); if (!g.started) hint('start', 'Add more towers, or press Start when you are ready.'); }
    if (t === 'miner') doneHint('miner');
    updateHud();
  }
  function openTower(t) {
    const g = S.game, D = LF.TOWERS[t.type];
    S.sel = { tower: t }; R.sel = { layer: t.layer, tower: t }; R.preview = null;
    const col = LF.LAYER_COLORS[t.layer];
    const attacker = !D.support && t.type !== 'miner';
    showSheet(`<div class="shh"><canvas id="tIcon"></canvas><div class="t"><b>${D.name} <span style="font:500 15px var(--num);color:var(--ink3)" id="tLv"></span></b><small>${D.desc}</small></div>${g.nL > 1 ? `<span class="chip" style="--c:${col}">Layer ${t.layer + 1}</span>` : ''}<button class="ib" data-a="close" aria-label="Close">${svg('close', '#fff', 18)}</button></div>
      <div class="stats" id="tStats"></div>
      ${attacker ? `<div class="modes"><span>Target</span>${['first', 'strong', 'close'].map((m) => `<button data-a="mode" data-m="${m}" class="${t.mode === m ? 'on' : ''}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div>` : ''}
      <div class="acts"><button class="btn blue" data-a="upgrade" id="bUp"></button><button class="btn" data-a="sell" id="bSell"></button></div>`);
    LF.towerIcon($('#tIcon'), t.type, 44);
    refreshTowerSheet();
  }
  function refreshTowerSheet() {
    const g = S.game, t = S.sel && S.sel.tower;
    if (!t || !$('#tStats')) return;
    if (!g.towers.includes(t)) { closeSheet(); return; }
    const s = t.s, n = t.lv < LF.MAX_LEVEL ? g.stats(t, t.lv + 1) : null, f1 = (v) => (v >= 100 ? Math.round(v) : v.toFixed(1));
    const row = (label, v, nv, unit) => `<div class="st">${label}<b>${v}${unit || ''}${nv !== undefined && nv !== null && nv !== v ? `<em>&rarr;${nv}${unit || ''}</em>` : ''}</b></div>`;
    let html = '';
    const tp = t.type;
    if (tp === 'miner') html = row('Mines', (s.mine * 60).toFixed(0), n && (n.mine * 60).toFixed(0), '/min') + row(LF.RES[t.res].name + ' so far', Math.floor(g.mined[t.res]));
    else if (tp === 'frost') html = row('Slow', Math.round(s.slow * 100), n && Math.round(n.slow * 100), '%') + row('Range', s.range.toFixed(1), n && n.range.toFixed(1));
    else if (tp === 'anchor') html = row('Hold', s.hold.toFixed(1), n && n.hold.toFixed(1), ' s') + row('Range', s.range.toFixed(1), n && n.range.toFixed(1));
    else {
      html = row('Damage', f1(s.dmg), n && f1(n.dmg)) + row('Range', s.range.toFixed(1), n && n.range.toFixed(1)) + row('Speed', s.rate.toFixed(2), n && n.rate.toFixed(2), '/s') + row('Kills', t.kills);
      if (tp === 'drill') html += row('Hits', s.pierce, n && n.pierce, ' below');
      if (tp === 'arc') html += row('Jumps', s.chain, n && n.chain);
      if (tp === 'mortar') html += row('Blast', s.splash.toFixed(1), n && n.splash.toFixed(1));
    }
    setHtml($('#tStats'), html);
    setText($('#tLv'), `Level ${t.lv}${t.lv >= LF.MAX_LEVEL ? ' (max)' : ''}`);
    const c = g.upgradeCost(t), up = $('#bUp');
    setHtml(up, c === null ? 'Max level' : `Upgrade ${svg('coin', g.coins < c ? '#ff7a84' : '#ffc94a', 16)} ${c}`);
    up.disabled = c === null || g.coins < c;
    const undo = S.undo && S.undo.t === t && performance.now() < S.undo.until;
    setHtml($('#bSell'), `Sell ${svg('coin', '#ffc94a', 16)} ${g.sellValue(t, undo)}`);
  }

  /* ---------- toast + hints ---------- */
  function toast(html, action, ms, fn) {
    const t = $('#toast');
    if (!t) return;
    t.innerHTML = `<span>${html}</span>${action ? `<button data-a="toastact">${svg('undo', '#111', 14)}${action}</button>` : ''}`;
    t.classList.remove('off');
    S.toastFn = fn || null;
    clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(() => t.classList.add('off'), ms || 2000);
  }
  /* Hints wait their turn and show once each. With ms they also close by themselves. */
  function hint(key, html, ms, icon) {
    if (Save.data.hints[key] || S.hints.some((h) => h.key === key)) return;
    S.hints.push({ key, html, ms, icon });
    drawHint();
  }
  function drawHint() {
    const el = $('#hint'), h = S.hints[0];
    if (!el) return;
    el.classList.toggle('hidden', !h);
    if (!h || el.dataset.k === h.key) return;
    el.dataset.k = h.key;
    el.classList.toggle('foe', !!h.icon);
    el.innerHTML = `${h.icon ? `<img alt="" src="${h.icon}">` : ''}<span>${h.html}</span><button data-a="hintx" aria-label="Close">${svg('close', 'currentColor', 14)}</button>`;
    if (h.ms) h.timer = setTimeout(() => doneHint(h.key), h.ms);
  }
  function doneHint(key) {
    if (!Save.data.hints[key]) { Save.data.hints[key] = 1; Save.save(); }
    const n = S.hints.length;
    S.hints = S.hints.filter((h) => { if (h.key === key) clearTimeout(h.timer); return h.key !== key; });
    if (S.hints.length !== n) { const el = $('#hint'); if (el) el.dataset.k = ''; drawHint(); }
  }
  function clearHints() { S.hints.forEach((h) => clearTimeout(h.timer)); S.hints = []; }

  /* ---------- game events ---------- */
  UI.onEvents = function (events) {
    const g = S.game;
    for (const v of events) {
      if (v.e === 'wave') {
        LF.keepRun(g);
        if (v.w === 1) { doneHint('start'); doneHint('build'); }
        if (v.boss) toast('Boss wave', null, 1800);
        for (const q of new Set(g.spawnQ.filter((s) => s.wave === v.w).map((s) => s.type))) {
          if (q !== 'regular') hint('foe_' + q, `<b>${LF.ENEMIES[q].name}.</b> ${LF.ENEMY_TIPS[q]}`, 8000, LF.enemyIcon(q));
        }
      } else if (v.e === 'fall' && v.why === 'via' && g.nL > 1) {
        if (R.view.hand === v.layer && R.view.target < 0.5) hint('fell', `An enemy fell to layer ${v.to + 1}. Tap <b>${v.to + 1}</b> to go there, or <b>Fan</b> to see every layer.`, 14000);
      } else if (v.e === 'leak') {
        const lb = $('#hLives'); if (lb) { lb.style.color = '#ff4d5a'; setTimeout(() => { lb.style.color = ''; }, 300); }
      } else if (v.e === 'end') {
        const sum = settle(g); // paid out right away: closing the app now can't lose a win
        setTimeout(() => { if (S.game === g) results(g, sum); }, 900);
      } else if (v.e === 'clear' && g.wave >= 2 && g.coins >= LF.TOWERS.miner.cost && !g.towers.some((t) => t.type === 'miner')) {
        hint('miner', 'Got coins to spare? Build a <b>Miner</b> on the crystals. They pay for research.', 20000);
      }
    }
  };
  UI.tick = function (dt) {
    S.hudT -= dt;
    if (S.hudT <= 0) { S.hudT = 0.1; updateHud(); }
  };

  /* ---------- modals ---------- */
  function modal(html) {
    closeModal();
    const m = document.createElement('div');
    m.className = 'modal'; m.id = 'modal'; m.innerHTML = `<div class="box" role="dialog" aria-modal="true">${html}</div>`;
    root.appendChild(m); S.modal = true;
    const f = m.querySelector('button'); if (f) f.focus({ preventScroll: true });
  }
  function closeModal() { const m = $('#modal'); if (m) m.remove(); S.modal = false; }
  function pauseMenu() {
    const g = S.game;
    if (!g || g.over) return;
    setPaused(true);
    if (S.aim) endAim();
    modal(`<h2>Paused</h2><p>${g.endless ? 'Endless' : g.map.id + ' ' + esc(g.map.name)}, wave ${g.wave}</p>
      <div class="col"><button class="btn white" data-a="resumeplay">${svg('play', '#111', 20)}Resume</button><button class="btn" data-a="closemodal">Build while paused</button><button class="btn" data-a="restart">${svg('restart', '#fff', 20)}Restart level</button><button class="btn" data-a="howto">${svg('help', '#fff', 20)}How to play</button><button class="btn" data-a="settings">${svg('gear', '#fff', 20)}Settings</button><button class="btn" data-a="quit">${svg('back', '#fff', 20)}Leave level</button></div>
      <p class="note">Leaving is safe. You keep your crystals and can carry on from this exact moment.</p>`);
  }
  function settle(g) {
    const E = LF.mapById('E'), was = { bands: LF.BANDS.map((_, i) => LF.bandOpen(i + 1)), endless: LF.levelUnlocked(E) };
    const res = LF.bankRun(g, true), news = [];
    if (!was.endless && LF.levelUnlocked(E)) news.push(['infinity', '#b67dff', 'Endless is open.']);
    LF.BANDS.forEach((B, i) => { if (!was.bands[i] && LF.bandOpen(i + 1)) news.push(['roots', '#ffc94a', `Research band ${i + 1}, ${B.name}, is open.`]); });
    return { res, news };
  }
  function results(g, { res, news }) {
    const won = g.won, stars = res.stars;
    const starSvg = (on) => `<i>${svg('star', on ? '#ffc94a' : '#30343d', 44)}</i>`;
    const loot = LF.RES_KEYS.filter((r) => res.got[r] > 0).map((r) => `<span>${resIcon(r, 18)}+${fmt(res.got[r])} <small>${LF.RES[r].name}</small></span>`).join('') || '<span><small>No crystals this time</small></span>';
    const idx = LF.CAMPAIGN.indexOf(g.map), next = idx >= 0 ? LF.CAMPAIGN[idx + 1] : null, ready = LF.researchReady();
    const title = g.endless ? `You held ${g.clearedWave} waves` : won ? 'Level cleared' : 'Core lost';
    const line = g.endless ? `Your best is ${Save.data.endlessBest}.` : won ? `${g.lives} of ${g.maxLives} lives left.${stars < 3 ? ' Lose 2 or fewer for 3 stars.' : ''}` : `You held until wave ${g.wave} of ${g.totalWaves}. Spend your crystals on research, then try again.`;
    modal(`<h2>${title}</h2>
      ${won ? `<div class="bigstars" aria-label="${stars} of 3 stars">${[0, 1, 2].map((i) => starSvg(i < stars)).join('')}</div>` : ''}
      <p>${line}</p>
      <div class="loot">${loot}</div>
      ${news.map(([ic, col, t]) => `<div class="news">${svg(ic, col, 24)}<b>${t}</b></div>`).join('')}
      <div class="col">
        ${won && next ? `<button class="btn white" data-a="play" data-id="${next.id}">${svg('play', '#111', 20)}Next: ${next.id} ${esc(next.name)}</button>` : ''}
        ${!won ? `<button class="btn white" data-a="play" data-id="${g.map.id}">${svg('restart', '#111', 20)}Try again</button>` : ''}
        <button class="btn gold" data-a="research">${svg('roots', '#1d1606', 20)}Research${ready ? ` (${ready} ready)` : ''}</button>
        <button class="btn" data-a="levels">${svg('layers', '#fff', 20)}Levels</button>
      </div>`);
    S.game = null;
  }
  function settings() {
    const st = Save.data.settings, mm = (q) => window.matchMedia && matchMedia(q).matches;
    const inTab = mm('(pointer: coarse)') && !mm('(display-mode: standalone)') && !navigator.standalone;
    modal(`<h2>Settings</h2>
      <div class="toggle">Sound effects<button data-a="tog" data-k="sound" class="${st.sound ? 'on' : ''}" aria-label="Sound effects" aria-pressed="${st.sound}"></button></div>
      <div class="toggle">Screen shake<button data-a="tog" data-k="shake" class="${st.shake ? 'on' : ''}" aria-label="Screen shake" aria-pressed="${st.shake}"></button></div>
      <div class="col"><button class="btn white" data-a="closemodal">Done</button>${S.game ? '' : '<button class="btn red" data-a="reset">Reset all progress</button>'}</div>
      <p class="note">${inTab ? 'Add this page to your home screen to play full screen, even offline.<br>' : ''}Layerfall ${LF.VERSION}. Your progress is saved on this device.</p>`);
  }
  function howto() {
    const keys = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
    modal(`<h2>How to play</h2><div class="howto">
      <div><canvas data-g="basic"></canvas><span><b>Build</b> on the tiles beside the road. Tap a tower to upgrade or sell it.</span></div>
      <div><canvas data-g="heart"></canvas><span>Enemies walk to the <b>core</b>. Each one that gets there costs lives.</span></div>
      <div><canvas data-g="fall"></canvas><span>Most levels have <b>layers</b>. Anything that gets past you falls down a shaft to the layer below.</span></div>
      <div><canvas data-g="lift"></canvas><span>Press <b>Fan</b> to see every layer. Tap one to build on it.</span></div>
      <div><canvas data-g="miner"></canvas><span>Build <b>Miners</b> on crystals. Crystals pay for <b>research</b> between levels.</span></div>
      <div><canvas data-g="fireball"></canvas><span><b>Abilities</b> use energy, which refills over time.</span></div>
      </div>${keys ? '<p class="note">Keys: Space for the next wave, Tab to fan, 1 to 3 for layers, F for speed, P to pause, Q W E R for abilities.</p>' : ''}<div class="col"><button class="btn white" data-a="closemodal">Got it</button></div>`);
    root.querySelectorAll('.howto canvas').forEach((c) => LF.glyphIcon(c, c.dataset.g, 34, '#c3cad6', '#15171c'));
  }

  /* ---------- clicks ---------- */
  function toLayer(l) { R.view.hand = l; R.view.target = 0; closeSheet(); endAim(); LF.Audio.play('ui'); doneHint('fell'); doneHint('layers'); updateHud(); }
  function toggleFan() { R.view.target = R.view.target > 0.5 ? 0 : 1; closeSheet(); endAim(); LF.Audio.play('ui'); doneHint('fell'); doneHint('layers'); updateHud(); }
  function nextSpeed() { S.speed = S.speed === 1 ? 2 : S.speed === 2 ? 4 : 1; Save.data.settings.speed = S.speed; Save.save(); LF.Audio.play('ui'); updateHud(); }
  function nextWave() {
    const g = S.game;
    if (!g || g.over) return;
    if (S.paused) setPaused(false);
    const bonus = g.callNext();
    if (bonus > 0) toast(`Called early: +${bonus} coins`, null, 1400);
    doneHint('start'); updateHud();
  }
  function onClick(e) {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    // After a tap or mouse click, give the keyboard back to the game (Space would press this button again).
    if (e.detail > 0 && document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    const a = b.dataset.a, g = S.game;
    switch (a) {
      case 'levels': closeModal(); LF.Audio.play('ui'); UI.showLevels(); break;
      case 'menu': closeModal(); LF.Audio.play('ui'); UI.showMenu(); break;
      case 'play': {
        const m = LF.mapById(b.dataset.id);
        if (!LF.levelUnlocked(m)) { LF.Audio.play('deny'); flash(b, m.endless ? 'Clear 1.4 to open Endless' : 'Clear the level before it first'); return; }
        const run = LF.savedRun(m.id);
        closeModal(); LF.Audio.play('ui');
        if (run) askRun(m, run); else UI.startLevel(m.id, false);
        break;
      }
      case 'resume': LF.Audio.play('ui'); UI.startLevel(b.dataset.id, true); break;
      case 'fresh': LF.Audio.play('ui'); UI.startLevel(b.dataset.id, false); break;
      case 'research': closeModal(); clearHints(); S.game = null; LF.Audio.play('ui'); LF.ResearchView.open(); break;
      case 'howto': LF.Audio.play('ui'); howto(); break;
      case 'settings': LF.Audio.play('ui'); settings(); break;
      case 'closemodal': closeModal(); LF.Audio.play('ui'); if (S.screen === 'game' && !g) UI.showLevels(); break;
      case 'tog': {
        const k = b.dataset.k, st = Save.data.settings;
        st[k] = !st[k]; Save.save();
        b.classList.toggle('on', st[k]); b.setAttribute('aria-pressed', st[k]);
        if (k === 'sound') LF.Audio.on = st.sound;
        if (k === 'shake') R.shakeOn = st.shake;
        LF.Audio.play('ui');
        break;
      }
      case 'reset': modal(`<h2>Reset everything?</h2><p>This deletes your levels, stars, crystals and research on this device. It can't be undone.</p><div class="col"><button class="btn white" data-a="closemodal">Keep my progress</button><button class="btn red" data-a="resetyes">Delete it all</button></div>`); break;
      case 'resetyes': Save.reset(); LF.Audio.on = Save.data.settings.sound; R.shakeOn = Save.data.settings.shake; closeModal(); UI.showMenu(); break;
      case 'pause': if (S.paused) setPaused(false); else setPaused(true); LF.Audio.play('ui'); break;
      case 'pausemenu': pauseMenu(); break;
      case 'resumeplay': closeModal(); setPaused(false); LF.Audio.play('ui'); break;
      case 'restart':
        if (!g) break;
        if (g.wave > 1 && !b.dataset.sure) { modal(`<h2>Restart this level?</h2><p>Your towers go and you start from wave 1. You keep the crystals you've mined.</p><div class="col"><button class="btn white" data-a="closemodal">Keep playing</button><button class="btn red" data-a="restart" data-sure="1">Restart</button></div>`); break; }
        closeModal(); LF.bankRun(g, false); UI.startLevel(g.map.id, false); break;
      case 'quit': closeModal(); if (g && !g.over) LF.leaveRun(g); S.game = null; UI.showMenu(); break;
      case 'speed': nextSpeed(); break;
      case 'layer': toLayer(+b.dataset.l); break;
      case 'fan': toggleFan(); break;
      case 'next': nextWave(); break;
      case 'ab': useAbility(b.dataset.n); break;
      case 'aimcancel': endAim(); break;
      case 'close': closeSheet(); break;
      case 'card': tapCard(b.dataset.t); break;
      case 'build': doBuild(b.dataset.t); break;
      case 'upgrade': if (g && S.sel && S.sel.tower) { if (!g.upgrade(S.sel.tower)) LF.Audio.play('deny'); updateHud(); } break;
      case 'sell': if (g && S.sel && S.sel.tower) { const t = S.sel.tower, undo = S.undo && S.undo.t === t && performance.now() < S.undo.until; const v = g.sell(t, undo); closeSheet(); toast(`Sold for ${v}`, null, 1400); updateHud(); } break;
      case 'mode': if (S.sel && S.sel.tower) { S.sel.tower.mode = b.dataset.m; b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); LF.Audio.play('ui'); } break;
      case 'toastact': if (S.toastFn) { S.toastFn(); S.toastFn = null; } $('#toast').classList.add('off'); break;
      case 'hintx': doneHint(b.parentElement.dataset.k); break;
      default: LF.ResearchView.onClick(a, b);
    }
  }
  function flash(el, msg) {
    const old = el.querySelector('small');
    if (!old || el._flash) return;
    const t = old.innerHTML;
    el._flash = true; old.textContent = msg; old.style.color = '#ff8a94';
    setTimeout(() => { el._flash = false; old.innerHTML = t; old.style.color = ''; }, 1600);
  }
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const g = S.game, k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (S.modal) {
      // The results and "start again?" cards need an answer; the others close on Escape.
      if (k === 'Escape' && !$('#modal .bigstars') && !(S.screen === 'game' && !g)) closeModal();
      return;
    }
    if (S.screen !== 'game' || !g) { if (k === 'Escape' && S.screen === 'research') LF.ResearchView.onClick('rback'); else if (k === 'Escape' && S.screen === 'levels') UI.showMenu(); return; }
    // Someone moving through the buttons with the keyboard keeps normal Tab, Enter and Space.
    const onButton = document.activeElement && document.activeElement.tagName === 'BUTTON';
    if (k === 'Escape') { if (S.aim) endAim(); else if (S.sel) closeSheet(); else pauseMenu(); }
    else if ((k === ' ' || k === 'Enter') && !onButton) { e.preventDefault(); if (!e.repeat) nextWave(); }
    else if (k === 'Tab' && !onButton && !e.shiftKey) { e.preventDefault(); if (g.nL > 1) toggleFan(); }
    else if (/^[1-4]$/.test(k) && +k <= g.nL) toLayer(+k - 1);
    else if (k === 'f') nextSpeed();
    else if (k === 'p') setPaused(!S.paused);
    else if (k === 'q') useAbility('strike'); else if (k === 'w') useAbility('freeze'); else if (k === 'e') useAbility('seal'); else if (k === 'r') useAbility('collapse');
  }
  UI.toast = toast; UI.closeModal = closeModal; UI.modal = modal; UI.esc = esc; UI.setHtml = setHtml;
})(window.LF);
