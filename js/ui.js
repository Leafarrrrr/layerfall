/* Layerfall - UI + game flow: menu, level select, HUD, sheets, abilities, results, settings. */
(function (LF) {
  'use strict';
  const A = LF.Art, Save = LF.Save;
  const ICON = {
    pause: '<path d="M3.5 5.5 6 3h4.5v15.5L8 21H3.5zM13.5 5.5 16 3h4.5v15.5L18 21h-4.5z"/>',
    play: '<path d="M5 2.5 21 12 5 21.5z"/><path d="M5 12h16L5 21.5z" opacity=".45" fill="#000" fill-opacity=".45"/>',
    skip: '<path d="M2.5 4 11 12l-8.5 8zM12.5 4 21 12l-8.5 8z"/>',
    bolt: '<path d="M14 1.5 4 14h6.5L9 22.5 20 9.5h-6.6z"/>',
    layers: '<path d="m12 3 10 5-10 5L2 8z"/><path d="m2 12 10 5 10-5M2 16l10 5 10-5" fill="none" stroke="currentColor" stroke-width="2"/>',
    back: '<path d="M15.5 3 6.5 12l9 9 1.9-1.9L10.3 12l7.1-7.1z"/>',
    close: '<path d="M5.6 4.2 12 10.6l6.4-6.4 1.4 1.4-6.4 6.4 6.4 6.4-1.4 1.4-6.4-6.4-6.4 6.4-1.4-1.4 6.4-6.4-6.4-6.4z"/>',
    gear: '<path d="M10 2h4l.6 2.6 2.2 1.2 2.5-1 2 3.4-2 1.8v2.5l2 1.8-2 3.4-2.5-1-2.2 1.2L14 22h-4l-.6-2.6-2.2-1.2-2.5 1-2-3.4 2-1.8V11.5l-2-1.8 2-3.4 2.5 1 2.2-1.2z"/><circle cx="12" cy="12" r="3.2" fill="#15171c"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.2 9.3a2.9 2.9 0 1 1 4.2 2.6c-.9.5-1.4 1.1-1.4 2.1v.6" fill="none" stroke="#15171c" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="17.6" r="1.3" fill="#15171c"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/>',
    roots: '<circle cx="12" cy="4.5" r="3"/><path d="M12 7v4M12 11c-5 0-7 3-7 7M12 11c5 0 7 3 7 7M12 11v9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
    infinity: '<path d="M7 8.5c-2 0-3.5 1.6-3.5 3.5S5 15.5 7 15.5c3.4 0 6.6-7 10-7 2 0 3.5 1.6 3.5 3.5s-1.5 3.5-3.5 3.5c-3.4 0-6.6-7-10-7z" fill="none" stroke="currentColor" stroke-width="2.6"/>',
    restart: '<path d="M12 4a8 8 0 1 1-7.4 5H2l4-5 4 5H7.2A5.4 5.4 0 1 0 12 6.6z"/>',
    undo: '<path d="M9 5 3 10l6 5v-3.4c4.6 0 7.4 1.4 9.4 5.4-.6-5.6-3.6-9.4-9.4-9.6z"/>',
    whole: '<path d="M2.5 9V2.5H9V5H5v4zM15 2.5h6.5V9H19V5h-4zM2.5 15H5v4h4v2.5H2.5zM19 15h2.5v6.5H15V19h4z"/><path d="m12 7 5 5-5 5-5-5z"/>',
  };
  // `color` as well as `fill`: some icons are drawn with stroke="currentColor"
  const svg = (n, c, s) => `<svg class="ic" width="${s || 22}" height="${s || 22}" viewBox="0 0 24 24" fill="${c || 'currentColor'}"${c && c !== 'currentColor' ? ` color="${c}"` : ''} aria-hidden="true">${ICON[n] || ''}</svg>`;
  const fmt = (n) => { n = Math.floor(n); return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'K' : n.toLocaleString('en-AU'); };
  /* pictures of the 3D models, from pics.js */
  const pic = (n, cls, size) => `<img class="pi${cls ? ' ' + cls : ''}"${size ? ` style="width:${size}px;height:${size}px"` : ''} src="${LF.PICS[n]}" alt="" draggable="false">`;
  const resIcon = (r, z) => pic('r_' + r, '', z || 20);
  const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /* every colour a panel or button needs, worked out from one */
  const bright = (h) => { const c = LF.rgb(h); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const tone = (h) => `--c:${h};--cl:${A.shade(h, 0.36)};--cd:${A.shade(h, -0.42)};--cx:${A.shade(h, -0.66)};--on:${bright(h) > 0.28 ? '#10131a;--s1:.2;--s2:.08' : '#fff;--s1:.36;--s2:.17'};`;
  /* the inside of a cut gem in one colour, for a tower to stand in front of */
  const facets = (h) => `<svg class="cut" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${[['0,0 58,0 34,44', -0.12], ['0,0 34,44 0,100', -0.28], ['58,0 72,38 34,44', -0.2], ['58,0 100,0 72,38', -0.34], ['100,0 100,62 72,38', -0.5], ['100,62 84,100 72,38', -0.6], ['34,44 72,38 84,100', -0.4], ['34,44 84,100 0,100', -0.52]].map(([p, k]) => `<polygon points="${p}" fill="${A.shade(h, k)}" stroke="${A.shade(h, k)}" stroke-width=".6"/>`).join('')}</svg>`;
  /* which layer something is on (narrow panels only show the number) */
  const tag = (li) => `<span class="chip" style="--c:${LF.LAYER_COLORS[li]}" aria-label="Layer ${li + 1}"><i>Layer </i>${li + 1}</span>`;
  /* one layer, as a little slab of stone */
  const slab = (h) => `<svg viewBox="0 0 36 28" width="36" height="28" aria-hidden="true"><path d="M18 1 35 9.5 18 18 1 9.5z" fill="${h}"/><path d="M1 9.5 18 18v7.5L1 17z" fill="${A.shade(h, -0.36)}"/><path d="M35 9.5 18 18v7.5L35 17z" fill="${A.shade(h, -0.6)}"/></svg>`;
  const stack = (z, n4) => `<svg viewBox="0 0 30 ${n4 ? 38 : 30}" width="${z}" height="${n4 ? Math.round(z * 1.26) : z}" aria-hidden="true">${(n4 ? [3, 2, 1, 0] : [2, 1, 0]).map((n) => { const h = LF.LAYER_COLORS[n], y = 1 + n * 7.6; return `<g><path d="M15 ${y}l14 6-14 6-14-6z" fill="${h}"/><path d="M1 ${y + 6}l14 6v2.6l-14-6z" fill="${A.shade(h, -0.4)}"/><path d="M29 ${y + 6}l-14 6v2.6l14-6z" fill="${A.shade(h, -0.6)}"/></g>`; }).join('')}</svg>`;
  LF.svg = svg; LF.fmt = fmt; LF.resIcon = resIcon; LF.pic = pic; LF.tone = tone; LF.facets = facets;

  LF.glyphIcon = function (cv, glyph, size, color, bg) {
    const d = Math.min(3, window.devicePixelRatio || 1), x = cv.getContext('2d');
    cv.width = Math.round(size * d); cv.height = Math.round(size * d);
    x.setTransform(d * size, 0, 0, d * size, (d * size) / 2, (d * size) / 2); x.scale(1.5, 1.5); A.glyph(x, glyph, color || '#fff', bg || '#000');
  };
  const ABIL_GLYPH = { strike: 'fireball', freeze: 'freezing', seal: 'seal', collapse: 'collapse' };

  /* ---------- app state ---------- */
  const S = (LF.App = { screen: 'menu', game: null, demo: null, speed: 1, paused: false, sel: null, focusCard: null, aim: null, hudT: 0, undo: null, modal: false, hints: [] });
  let R, root;
  const $ = (s) => root.querySelector(s);
  // Only touch the page when the text really changed: replacing a button's insides mid-tap can lose the tap on iOS.
  const setHtml = (el, html) => { if (!el || el._html === html) return false; el._html = html; el.innerHTML = html; return true; };
  const setText = (el, v) => { if (el && el.textContent !== String(v)) el.textContent = v; };
  const UI = (LF.UI = {});
  /* The small-screen styles go by the size of the screen, but a home bar can leave less room than that. If something would have to
     scroll, close up the gaps in it: one step, then a second. keep: it's already open, so don't loosen it (things would jump). */
  const snug = (LF.snug = (el, keep) => {
    if (!el || el.classList.contains('off')) return;
    const c = el.classList, q = el.querySelector(':scope > .in') || el;
    if (!keep) { c.remove('snug', 'snug2'); el.style.minHeight = ''; } // (the research panel holds its height while you buy)
    for (const k of ['snug', 'snug2']) { if (q.scrollHeight <= q.clientHeight + 1) return; c.add(k); }
  });

  /* Which board is drawing: fingers on it come here. (main.js calls this again if the 3D board makes way for the plain one.)
     A quick touch that stays put is a tap. One finger that moves drags the board, and two fingers zoom it as well. */
  UI.use = function (renderer) {
    R = renderer; R.shakeOn = Save.data.settings.shake;
    const cv = R.cv, rig = R.rig, pts = new Map();
    let tap = null, go = null, pinched = false;
    const mid = () => { const [a, b] = pts.values(), c = b || a; return { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2, d: Math.hypot(a.x - c.x, a.y - c.y) }; };
    const grab = (at) => { const q = at || mid(); rig.grab(q.x, q.y, q.d); go = { x: q.x, y: q.y, t: performance.now(), t0: performance.now(), vx: 0, vy: 0 }; doneHint('view'); };
    const move = () => {
      const q = mid(), now = performance.now(), dt = Math.max(1, now - go.t) / 1000; rig.drag(q.x, q.y, q.d);
      go.vx += ((q.x - go.x) / dt - go.vx) * 0.4; go.vy += ((q.y - go.y) / dt - go.vy) * 0.4; go.x = q.x; go.y = q.y; go.t = now;
    };
    cv.addEventListener('pointerdown', (e) => {
      if (e.isPrimary) { pts.clear(); if (go) { rig.drop(0, 0); go = null; } } // the first finger: whatever was still down here has gone
      if (S.screen !== 'game' || pts.size > 1 || e.button > 1) return;
      const slid = rig.stop(), mouse = e.pointerType === 'mouse';
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      if (pts.size > 1) { tap = null; pinched = true; grab(); } else { pinched = false; tap = { x: e.clientX, y: e.clientY, t: performance.now(), slop: mouse ? 6 : 12, no: slid || e.button > 0 }; }
    });
    cv.addEventListener('pointermove', (e) => {
      const q = pts.get(e.pointerId); if (!q) return;
      q.x = e.clientX; q.y = e.clientY;
      if (S.screen !== 'game') return;
      if (tap) { const l = Math.hypot(q.x - tap.x, q.y - tap.y); if (l < tap.slop) return; const k = tap.slop / l; grab({ x: tap.x + (q.x - tap.x) * k, y: tap.y + (q.y - tap.y) * k, d: 0 }); tap = null; if (e.pointerType === 'mouse') cv.style.cursor = 'grabbing'; }
      if (go) move();
    });
    const up = (e, off) => {
      if (!pts.delete(e.pointerId)) return;
      const was = tap, now = performance.now(); tap = null; cv.style.cursor = '';
      if (was) { if (!off && !was.no && Math.hypot(e.clientX - was.x, e.clientY - was.y) < was.slop && now - was.t < 700 && S.screen === 'game') tapGame(e.clientX, e.clientY, e.pointerType !== 'mouse'); return; }
      if (pts.size) { grab(); return; } // the finger that stays goes on dragging
      if (!go) return;
      const rest = off || now - go.t > 70 || (pinched && now - go.t0 < 120); // it had stopped, or it is only the second finger of a pinch leaving
      rig.drop(rest ? 0 : go.vx, rest ? 0 : go.vy, pinched && now - go.t0 < 400); go = null;
    };
    cv.addEventListener('pointerup', (e) => up(e, false));
    cv.addEventListener('pointercancel', (e) => up(e, true));
    cv.addEventListener('wheel', (e) => {
      e.preventDefault(); if (S.screen !== 'game') return;
      // a mouse wheel moves in steps of about 100, a trackpad in many small ones; with ctrl it is two fingers pinching a trackpad
      const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : 1);
      rig.zoom(e.clientX, e.clientY, Math.exp(-Math.max(-240, Math.min(240, d)) * (e.ctrlKey ? 0.011 : 0.0017))); doneHint('view');
    }, { passive: false });
    // a drag that starts at the very edge must not turn into Safari's swipe back to the last page
    cv.addEventListener('touchstart', (e) => { const x = e.touches[0].clientX; if (e.cancelable && S.screen === 'game' && (x < 24 || x > window.innerWidth - 24)) e.preventDefault(); }, { passive: false });
    noGhost(cv);
  };
  /* A sheet can open right under your finger. Without this, the browser's own click after the tap would press whatever button is there. */
  const noGhost = (LF.noGhost = (el) => el.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }));
  UI.init = function (renderer) {
    root = document.getElementById('ui');
    root.addEventListener('click', onClick);
    UI.use(renderer);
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
  };
  UI.layout = function () {
    for (const q of ['.menu', '#sheet', '#rsheet', '#modal .box']) snug($(q));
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
    S.screen = name; S.modal = false; clearHints(); LF.Hero.hide();
    root.innerHTML = html || '';
  }
  UI.showMenu = function () {
    const d = Save.data, run = LF.savedRun(d.lastRun), nextLevel = LF.CAMPAIGN.find((m) => !LF.cleared(m.id)), ready = LF.researchReady();
    const endlessOpen = LF.levelUnlocked(LF.mapById('E')), runMap = run && LF.mapById(run.id), name = '<i>Layerfall</i>';
    const main = (a, id, title, sub) => `<button class="mi main" data-a="${a}"${id ? ` data-id="${id}"` : ''}><span class="ico">${svg('play', 'currentColor', 30)}</span><span><b>${title}</b><small>${sub}</small></span>${pic('m_' + (id || (nextLevel ? nextLevel.id : 'E')), 'art')}</button>`;
    setScreen('menu', `<div class="screen menu">
      <div class="brand"><h1 class="wm" aria-label="Layerfall">Layerfall${name + name + name}</h1><p>Tower defence in depth.</p></div>
      <div class="mlist">
        ${runMap ? main('resume', run.id, 'Continue', `${esc(runMap.endless ? 'Endless' : runMap.id + ' ' + runMap.name)}, wave ${LF.runWave(run)}`) + `<button class="mi" data-a="levels" style="${tone('#3ed3e2')}"><span class="ico">${svg('layers', 'currentColor', 27)}</span><span><b>Play</b><small>${nextLevel ? 'Next: ' + esc(nextLevel.id + ' ' + nextLevel.name) : 'Every level cleared'}</small></span><span class="r">${LF.CAMPAIGN.filter((m) => LF.cleared(m.id)).length} / ${LF.CAMPAIGN.length}</span></button>`
        : main('levels', '', 'Play', nextLevel ? 'Next: ' + esc(nextLevel.id + ' ' + nextLevel.name) : 'Every level cleared')}
        <button class="mi" data-a="research" style="${tone('#8f5bff')}"><span class="ico">${pic('r_jade', '', 32)}</span><span><b>Research</b><small>Spend your crystals</small></span><span class="r">${ready ? `<span class="ready">${ready} ready</span>` : `${LF.researchedCount()} / ${LF.RESEARCH.length}`}</span></button>
        <button class="mi" data-a="play" data-id="E" style="${tone('#ff3d8b')}" ${endlessOpen ? '' : 'disabled'}><span class="ico">${svg('infinity', 'currentColor', 29)}</span><span><b>Endless</b><small>${endlessOpen ? 'How deep can you hold?' : 'Clear 1.4 to open'}</small></span><span class="r">${endlessOpen ? 'Best ' + d.endlessBest : svg('lock', '#97a1b3', 20)}</span></button>
        <div class="two"><button class="mi" data-a="howto"><span class="ico">${svg('help', 'currentColor', 24)}</span><b>How to play</b></button><button class="mi" data-a="settings"><span class="ico">${svg('gear', 'currentColor', 24)}</span><b>Settings</b></button></div>
      </div>
      <div class="resline">${LF.RES_KEYS.map((r) => `<span>${resIcon(r, 22)}${fmt(d.res[r])} <small>${LF.RES[r].name}</small></span>`).join('')}</div></div>`);
    startDemo();
    requestAnimationFrame(() => UI.layout());
  };
  function startDemo() {
    const next = LF.CAMPAIGN.find((m) => !LF.cleared(m.id)), map = next && next.stage > 2 ? next : LF.mapById('E'), meta = LF.emptyMeta(); // behind the menu: the level you're up to, once the stone changes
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
    R.view.sway = R.reduced ? 0 : Math.sin(performance.now() / 6000) * 0.16;
  };

  UI.showLevels = function () {
    const nextId = (LF.CAMPAIGN.find((m) => !LF.cleared(m.id)) || {}).id, got = LF.CAMPAIGN.reduce((a, m) => a + ((Save.data.levels[m.id] || {}).stars || 0), 0);
    // meet: who is new here. Until you get there you only see their shapes
    const head = (st, nm, sub, col, meet, dark) => `<div class="stage-h" style="${tone(col)}"><b>${st}</b><span>${nm}<small>${sub}</small></span>${meet && meet.length ? `<div class="meet${dark ? ' dark' : ''}" role="img" aria-label="${dark ? 'New enemies' : 'New here: ' + meet.map((e) => LF.ENEMIES[e].name).join(', ')}">${meet.map((e) => pic('e_' + e)).join('')}</div>` : ''}</div><div class="lgrid">`;
    let html = `<div class="screen levels"><div class="bar"><button class="ib" data-a="menu" aria-label="Back">${svg('back')}</button><h2>The Descent</h2><span class="sp"></span><span class="tally" role="img" aria-label="${got} of ${LF.CAMPAIGN.length * 3} stars">${pic('star')}${got}<small>of ${LF.CAMPAIGN.length * 3}</small></span><button class="ib" data-a="research" aria-label="Research">${pic('r_amethyst', '', 28)}</button></div>`;
    for (const { n: st, name: nm, color: col, about: sub, meet } of LF.STAGES) {
      const all = LF.CAMPAIGN.filter((q) => q.stage === st);
      html += head(st, nm, sub, col, meet, !LF.levelUnlocked(all[0]));
      for (const m of all) {
        const open = LF.levelUnlocked(m), rec = Save.data.levels[m.id], stars = (rec && rec.stars) || 0, run = LF.savedRun(m.id), next = m.id === nextId;
        const pips = `<span class="pips">${m.layers.map((_, i) => `<i style="--c:${LF.LAYER_COLORS[i]}"></i>`).join('')}</span>`;
        const about = run ? `<em>Continue from wave ${LF.runWave(run)}</em>` : `${pips}${m.waves} waves${m.boss ? ', boss' : ''}`;
        html += `<button class="lv${open ? '' : ' locked'}${next ? ' upnext' : ''}" data-a="play" data-id="${m.id}" style="${tone(col)}" ${open ? '' : 'aria-disabled="true"'}>
          <span class="id">${m.id}</span><span><b>${esc(m.name)}</b><small>${about}</small>${next ? '<span class="go">Play</span>' : open ? `<span class="stars" role="img" aria-label="${stars} of 3 stars">${[0, 1, 2].map((i) => pic('star', i < stars ? '' : 'off')).join('')}</span>` : ''}</span>
          ${pic('m_' + m.id, 'art')}${open ? '' : `<span class="lock">${svg('lock', '#c6cedb', 28)}</span>`}</button>`;
      }
      html += '</div>';
    }
    const E = LF.mapById('E'), eo = LF.levelUnlocked(E), er = LF.savedRun('E');
    html += head('&infin;', 'Endless', 'Unlimited waves', '#ff7aa8') + `
      <button class="lv${eo ? '' : ' locked'}" data-a="play" data-id="E" style="${tone('#ff7aa8')}"><span class="id">${svg('infinity', 'currentColor', 32)}</span><span><b>${E.name}</b><small>${er ? `<em>Continue from wave ${LF.runWave(er)}</em>` : `A boss every 10 waves`}</small>${eo ? `<span class="stars best">Best ${Save.data.endlessBest}</span>` : ''}</span>${pic('m_E', 'art')}${eo ? '' : `<span class="lock">${svg('lock', '#c6cedb', 28)}</span>`}</button></div></div>`;
    setScreen('levels', html);
    R.setGame(null);
    const up = $('.lv.upnext'); if (up) up.scrollIntoView({ block: 'center' });
  };
  /* A level you left part-way: carry on, or start it again? */
  function askRun(m, run) {
    const w = LF.runWave(run);
    modal(`<h2>${m.endless ? 'Endless' : m.id + ' ' + esc(m.name)}</h2><p>You left this one at wave ${w}, with ${run.lives} ${run.lives === 1 ? 'life' : 'lives'} and ${run.towers.length} tower${run.towers.length === 1 ? '' : 's'}.</p>
      <div class="col"><button class="btn gold" data-a="resume" data-id="${m.id}">${svg('play', 'currentColor', 20)}Continue from wave ${w}</button><button class="btn" data-a="fresh" data-id="${m.id}">${svg('restart', 'currentColor', 20)}Start again</button><button class="btn" data-a="closemodal">Cancel</button></div>`);
  }

  /* ---------- game ---------- */
  UI.startLevel = function (id, resume) {
    const map = LF.mapById(id);
    if (!map) return;
    const meta = LF.computeMeta(), run = LF.savedRun(id);
    let g = null;
    if (resume && run) { try { g = LF.Game.restore(map, meta, run); } catch (e) { g = null; } }
    if (!g) { LF.dropRun(id); g = new LF.Game(map, meta); }
    g.auto = Save.data.settings.auto;
    S.game = g; S.paused = false; S.speed = Save.data.settings.speed || 1; S.sel = null; S.aim = null; S.focusCard = null; S.undo = null; S.demo = null;
    setScreen('game', hudHtml(g));
    R.setGame(g);
    R.view.hand = 0; R.view.t = R.view.target = 0; R.view.sway = 0;
    setPaused(g.started); // back in the middle of a wave: look around first, then press Resume
    buildLayerBar(); buildAbilities();
    UI.layout();
    updateHud();
    if (map.rule) hint('rule_' + map.rule, LF.RULES[map.rule], 14000, 'x_' + map.rule);
    if (map.id === '1.1') hint('build', 'Tap a tile next to the road to build a tower.');
    else if (g.nL > 1) hint('layers', `This level has ${g.nL} layers. Anything that gets past you here falls down the shaft to the next one.`, 14000);
    if (map.id !== '1.1') viewHint();
    if (!g.started) toast(`${map.endless ? 'Endless' : map.id + ' ' + map.name}${map.endless ? '' : ': ' + map.waves + ' waves'}`, null, 2200);
  };
  function hudHtml(g) {
    return `<div class="hud" id="hud">
      <div class="top">
        <button class="ib bare" data-a="pause" id="bPause" aria-label="Pause"></button>
        <div class="stat" id="sLives" aria-label="Lives">${pic('heart')}<span id="hLives"></span></div>
        <div class="stat" id="sCoins" aria-label="Coins">${pic('coin')}<span id="hCoins"></span></div>
        <div class="sp"></div>
        <div class="stat wavebox" aria-label="Wave"><div><small id="hWhat">Wave</small><span id="hWave"></span></div><div class="wbar"><i id="hWbar"></i><i class="sh" id="hShell"></i></div></div>
        <button class="pill" data-a="speed" id="bSpeed" aria-label="Game speed"><b></b><span class="sp2"><i></i><i></i><i></i></span></button>
      </div>
      <div class="layerbar" id="layerBar"></div>
      <div class="stagebox" id="stage"><button class="ib whole off" id="bWhole" data-a="whole" aria-label="Show the whole board">${svg('whole', '#fff', 24)}</button></div>
      <div class="tray">
        <div class="abilwrap"><div class="abils" id="abils"></div><div class="energy" id="energy" aria-label="Ability energy"><div class="seg" id="eSeg"></div><span id="eTime"></span></div></div>
        <div class="sp"></div>
        <button class="next" id="bNext" data-a="next"></button>
      </div>
      <div class="sheet off" id="sheet"></div>
      <div class="toast off" id="toast" role="status"></div>
      <div class="hint hidden" id="hint" role="status"></div>
      <div class="pausebar"><span><b>Paused</b>You can still build</span><button class="btn" data-a="pausemenu">Menu</button><button class="btn gold" data-a="resumeplay">Resume</button></div>
      <div class="aimbar hidden" id="aimbar"></div>
    </div>`;
  }
  function setPaused(on) {
    S.paused = on;
    const h = $('#hud'), b = $('#bPause');
    if (b) { setHtml(b, svg(on ? 'play' : 'pause', '#fff', 30)); b.setAttribute('aria-label', on ? 'Resume' : 'Pause'); }
    if (h && h.classList.contains('paused') !== on) { h.classList.toggle('paused', on); UI.layout(); } // the pause bar takes a row
  }
  function buildLayerBar() {
    const g = S.game, bar = $('#layerBar');
    if (g.nL < 2) { bar.style.display = 'none'; return; }
    bar.classList.toggle('four', g.nL > 3);
    const names = LF.layerNames(g.nL);
    bar.innerHTML = g.layers.map((L, i) => `<button class="lt" data-a="layer" data-l="${i}" style="${tone(L.color)}" aria-label="Layer ${i + 1} ${names[i]}"><span class="nb">${slab(L.color)}<u>${i + 1}</u></span><span class="nm">${names[i]}</span><span class="cnt" id="lc${i}">0</span></button>`).join('') +
      `<button class="lt fan" data-a="fan" id="bFan" aria-label="Fan out the stack">${g.nL > 3 ? stack(27, 4) : stack(29)}<span>Fan</span></button>`;
  }
  function buildAbilities() {
    const g = S.game, box = $('#abils');
    const list = LF.ABILITY_ORDER.filter((n) => g.meta.abilities.has(n));
    box.innerHTML = list.map((n) => `<button class="ab" data-a="ab" data-n="${n}" style="${tone(LF.ABILITIES[n].color)}" aria-label="${LF.ABILITIES[n].name}"><span class="face"></span><canvas></canvas><span class="cost">${'<i></i>'.repeat(LF.ABILITIES[n].cost)}</span></button>`).join('');
    box.querySelectorAll('.ab').forEach((b) => LF.glyphIcon(b.querySelector('canvas'), ABIL_GLYPH[b.dataset.n], 34, '#fff', LF.ABILITIES[b.dataset.n].color));
    $('#eSeg').innerHTML = '<i></i>'.repeat(g.energyMax);
  }
  /* the button that puts the camera back shows up once you have moved it */
  function updateView() { const b = $('#bWhole'), on = R.rig.moved(); if (b) { b.classList.toggle('off', !on); $('#hud').classList.toggle('moved', on); } }
  /* play a short CSS animation again from the start */
  const kick = (el, cls) => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  function updateHud() {
    const g = S.game;
    if (!g) return;
    const set = (id, v) => setText($('#' + id), v);
    if (S.was && S.was.g === g) { if (g.lives < S.was.lives) kick($('#sLives'), 'hit'); if (g.coins > S.was.coins + 0.5) kick($('#sCoins'), 'gain'); }
    S.was = { g, lives: g.lives, coins: g.coins };
    set('hLives', g.lives); set('hCoins', fmt(g.coins));
    // while a boss with a name is here, its health takes the place of the wave
    const B = g.named(), box = $('.wavebox'), was = box.dataset.b || '';
    if (was !== (B ? B.type : '')) { box.dataset.b = B ? B.type : ''; box.classList.toggle('boss', !!B); if (B) box.style.setProperty('--c', LF.ENEMIES[B.type].color); box.setAttribute('aria-label', B ? LF.ENEMIES[B.type].name + ', health' : 'Wave'); set('hWhat', B ? LF.ENEMIES[B.type].name : 'Wave'); }
    set('hWave', B ? Math.ceil((B.hp / B.maxHp) * 100) + '%' : g.endless ? `${g.wave}` : `${g.wave}/${g.totalWaves}`);
    if (B) { $('#hWbar').style.width = (B.hp / B.maxHp) * 100 + '%'; $('#hShell').style.width = (B.shell ? (B.shell / B.shellMax) * 100 : 0) + '%'; }
    const wb = $('#hWbar'); if (wb && !B) wb.style.width = (g.endless ? (g.wave % 10) * 10 : (g.wave / g.totalWaves) * 100) + '%'; // how far through the level; in Endless, how close the next boss is
    const sp = $('#bSpeed'); if (sp) { setText(sp.firstElementChild, 'x' + S.speed); sp.querySelectorAll('i').forEach((q, i) => q.classList.toggle('on', S.speed >= [1, 2, 4][i])); }
    if (g.nL > 1) {
      for (let i = 0; i < g.nL; i++) {
        const n = g.countOn(i), inc = g.incoming(i), el = $('#lc' + i);
        if (el) { setText(el, inc ? `${n} \u25BC${inc}` : n); el.classList.toggle('inc', inc > 0); el.classList.toggle('hot', i === g.nL - 1 && n > 0); el.classList.toggle('none', !n && !inc); }
        const b = root.querySelector(`.lt[data-l="${i}"]`); if (b) b.classList.toggle('on', R.view.target < 0.5 && R.view.hand === i);
      }
      const f = $('#bFan'); if (f) f.classList.toggle('on', R.view.target > 0.5);
    }
    const part = g.energy >= g.energyMax ? 0 : g.energyT / g.energyPeriod;
    root.querySelectorAll('#eSeg i').forEach((q, i) => { q.classList.toggle('on', i < g.energy); q.style.setProperty('--p', i === g.energy ? part.toFixed(2) : 0); });
    set('eTime', g.energy >= g.energyMax ? 'Full' : !g.started ? '' : Math.ceil((g.energyPeriod - g.energyT) / (1 + g.meta.energyRegen)) + 's');
    root.querySelectorAll('.ab').forEach((b) => { const c = LF.ABILITIES[b.dataset.n].cost; b.classList.toggle('off', g.energy < c); b.classList.toggle('aim', S.aim === b.dataset.n); b.style.setProperty('--f', Math.min(1, (g.energy + part) / c).toFixed(2)); });
    updateNext(); updateView();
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
      const prev = (groups || []).map((q) => `${pic('e_' + q.type)}${q.n}`).join('');
      b.innerHTML = mode === 'done' ? '<span class="lbl"><b>Last wave</b><small>Hold on</small></span>'
        : mode === 'start' ? `<span class="lbl"><span class="prev">${prev}</span><b>Start wave ${g.wave + 1}</b></span>${svg('play', 'currentColor', 26)}`
        : `<span class="fill"><i></i></span><span class="lbl"><span class="prev">${prev}</span><b>Next wave</b><small id="bEarly"></small></span>`;
      b.setAttribute('aria-label', mode === 'done' ? 'Last wave' : `${mode === 'start' ? 'Start' : 'Next'} wave: ${(groups || []).map((q) => `${q.n} ${LF.ENEMIES[q.type].name}`).join(', ')}`);
    }
    if (mode === 'next') { setText($('#bEarly'), g.auto ? `Auto +${g.earlyBonus()}` : `+${g.earlyBonus()} if early`); b.style.setProperty('--p', (1 - g.waveT / g.interval).toFixed(3)); }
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
    if (p.stack) { R.view.hand = p.layer; R.view.target = 0; R.rig.show(p.fx, p.fy); closeSheet(); LF.Audio.play('ui'); updateHud(); return; }
    if (p.x < 0 || p.y < 0 || p.x >= g.W || p.y >= g.H) { closeSheet(); return; }
    const t = g.towerAt(p.layer, p.x, p.y);
    if (t) { openTower(t); return; }
    const c = g.cell(p.layer, p.x, p.y);
    if (usable(c)) { openBuild(p.layer, p.x, p.y, c); return; }
    closeSheet();
    if (c && c.kind === 'via') toast(c.gate ? `This shaft opens and shuts. It leads to layer ${p.layer + 2}` : `Shaft: anything that gets here drops to layer ${p.layer + 2}`, null, 2200);
    else if (c && c.kind === 'lift') toast(`Lift: it takes enemies back up to layer ${p.layer}`, null, 2200);
    else if (c && c.fork) toast('The road splits here. They go where the arrow points', null, 2200);
    else if (c && c.kind === 'core') toast('The core. Each enemy that reaches it costs lives.', null, 2200);
    else if (c && c.kind === 'arrive') toast(c.rise ? `Enemies come back up from layer ${p.layer + 2} here` : `Enemies from layer ${p.layer} land here`, null, 1800);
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
    a.innerHTML = `<span>${name === 'strike' ? 'Tap where to strike' : 'Tap a shaft to seal'}</span><button class="btn" data-a="aimcancel">Cancel</button>`;
    a.classList.remove('hidden'); $('#hud').classList.add('aiming');
    updateHud();
  }

  /* ---------- sheets ---------- */
  function sheetEl() { return $('#sheet'); }
  /* cls: build or tower; color: what the panel is about */
  function showSheet(html, cls, color) { const s = sheetEl(); LF.Hero.hide(); s.className = 'sheet ' + cls; s.style.cssText = tone(color); s.innerHTML = html; s.scrollTop = 0; $('#toast').classList.add('off'); const h = $('#hud'); if (h) h.classList.add('sheet-open'); requestAnimationFrame(focusSel); }
  function closeSheet() {
    const s = sheetEl();
    if (s) s.classList.add('off');
    LF.Hero.hide();
    const h = $('#hud'); if (h) h.classList.remove('sheet-open');
    S.sel = null; S.focusCard = null; R.sel = null; R.preview = null;
    R.focus.tx = R.focus.ty = 0;
  }
  function focusSel() {
    const s = sheetEl();
    if (!S.sel || !s || s.classList.contains('off') || S.screen !== 'game') { R.focus.tx = R.focus.ty = 0; return; }
    const li = S.sel.tower ? S.sel.tower.layer : S.sel.layer, x = S.sel.tower ? S.sel.tower.x : S.sel.x, y = S.sel.tower ? S.sel.tower.y : S.sel.y;
    const fl = R.fit; if (!fl) return;
    const [sx, sy] = R.spot(li, x, y);
    // where the sheet will settle, not where its slide-in animation has it now
    const left = s.offsetLeft, box = $('#hbox'), tile = fl.sFlat * R.rig.to[0].k * 0.95;
    const top = s.offsetTop + (box && sx - tile < left + box.offsetWidth ? Math.min(0, box.offsetTop) : 0); // the tower in the panel stands out over its top edge
    // slide the board into the space that's left, with the tile you picked near the middle; once there, only move if a tile would be hidden
    const side = s.offsetWidth < window.innerWidth * 0.6, F = R.focus, B = R.edges(li), i = side ? 0 : 1, p = side ? sx : sy, now = side ? F.tx : F.ty;
    const a0 = (side ? R.area.x : R.area.y) + 6, a1 = (side ? left : top) - 6, size = B[i + 2] - B[i], pad = Math.min(tile, (a1 - a0) / 2 - 1);
    // you have moved the camera yourself: leave it there, unless the tile would be hidden
    if (R.rig.moved(0)) { const keep = Math.max(a0 + pad - p, Math.min(a1 - pad - p, now)); F.tx = side ? keep : 0; F.ty = side ? 0 : keep; return; }
    if (now && p + now - pad > a0 && p + now + pad < a1 && (B[i] + now <= a0 + 1 || size < a1 - a0)) return;
    const go = size <= a1 - a0 ? (a0 + a1 - B[i] - B[i + 2]) / 2 : Math.max(a1 - B[i + 2], Math.min(a0 - B[i], (a0 + a1) / 2 - p));
    F.tx = side ? go : 0; F.ty = side ? 0 : go;
  }
  function openBuild(li, x, y, c) {
    const g = S.game, dep = c.kind === 'dep';
    S.sel = { layer: li, x, y, cell: c }; S.focusCard = null;
    R.sel = { layer: li, x, y }; R.preview = null;
    const types = dep ? ['miner'] : LF.TOWER_ORDER.filter((t) => t !== 'miner');
    showSheet(`<div class="shh">${dep ? pic('r_' + c.res, '', 38) : ''}<div class="t"><b>${dep ? LF.RES[c.res].name + ' crystals' : 'Build'}</b><small>${dep ? 'They pay for research between levels' : 'Tap a tower twice to build it'}</small></div>${g.nL > 1 ? tag(li) : ''}<button class="ib" data-a="close" aria-label="Close">${svg('close', '#fff', 20)}</button></div>
      <div class="cards${dep ? ' solo' : ''}">${types.map((t) => `<button class="card" data-a="card" data-t="${t}" style="${tone(LF.TOWERS[t].color)}">${pic('t_' + t)}<b>${LF.TOWERS[t].name}</b><span class="cost" id="cc_${t}"></span></button>`).join('')}</div>
      <div class="desc" id="bdesc"><span class="t">${dep ? LF.TOWERS.miner.desc : 'Pick a tower to see what it does.'}</span></div>`, 'build', '#66718a');
    refreshBuildSheet(); snug(sheetEl());
    if (dep) focusCard('miner');
  }
  function refreshBuildSheet() {
    const g = S.game, sel = S.sel;
    if (!sel || sel.tower) return;
    sheetEl().querySelectorAll('.card').forEach((b) => {
      const t = b.dataset.t, chk = g.canBuild(t, sel.layer, sel.x, sel.y), cost = LF.TOWERS[t].cost;
      b.classList.toggle('locked', !!chk.locked);
      b.classList.toggle('poor', !!chk.coins);
      b.classList.toggle('dis', !chk.ok && !chk.coins && !chk.locked);
      b.classList.toggle('sel', S.focusCard === t);
      const cc = b.querySelector('.cost');
      setHtml(cc, chk.locked ? `${svg('lock', 'currentColor', 12)}Research` : !chk.ok && !chk.coins ? 'n/a' : `${pic('coin')}${cost}`);
      cc.classList.toggle('no', !!chk.coins);
    });
    drawBuildDesc();
  }
  /* What a new tower is like, as three short bars. */
  function meters(t) {
    const s = (S.game || { meta: LF.computeMeta(), stats: LF.Game.prototype.stats }).stats({ type: t, lv: 1, landing: false }, 1), m = (n, v) => `<span>${n}<u style="--v:${Math.max(0.06, Math.min(1, v)).toFixed(2)}"></u></span>`;
    if (t === 'miner') return '';
    if (t === 'frost') return m('Slow', s.slow / 0.75) + m('Range', s.range / 5);
    if (t === 'anchor') return m('Hold', s.hold / 5) + m('Range', s.range / 5);
    return m('Power', Math.sqrt(s.dmg / 90)) + m('Speed', s.rate / 2.4) + m('Range', s.range / 5.4);
  }
  /* The line under the cards: what the picked tower does, and whether you can build it right now (coins change while you look). */
  function drawBuildDesc() {
    const g = S.game, sel = S.sel, t = S.focusCard;
    if (!t || !sel || sel.tower) return;
    const D = LF.TOWERS[t], chk = g.canBuild(t, sel.layer, sel.x, sel.y);
    const what = t === 'drill' && sel.layer < g.nL - 1 ? 'Fires through the floor. Dashes mark the road below.' : D.desc;
    const why = chk.ok ? '' : chk.coins ? `You need ${D.cost - Math.floor(g.coins)} more coins` : chk.locked ? 'Unlock it in Research' : chk.reason, bars = why ? '' : meters(t);
    if (setHtml($('#bdesc'), `<span class="t"><span>${what}</span>${why ? `<span class="why">${why}</span>` : bars ? `<span class="meters">${bars}</span>` : ''}</span>${chk.ok ? `<button class="btn" data-a="build" data-t="${t}">Build</button>` : ''}`)) snug(sheetEl(), true);
  }
  function focusCard(t) { S.focusCard = t; R.preview = t; sheetEl().style.cssText = tone(LF.TOWERS[t].color); refreshBuildSheet(); requestAnimationFrame(focusSel); }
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
    const g = S.game, D = LF.TOWERS[t.type], attacker = !D.support && t.type !== 'miner';
    S.sel = { tower: t, shown: t.lv }; R.sel = { layer: t.layer, tower: t }; R.preview = null;
    showSheet(`<div class="hero">${facets(D.color)}<div class="big"><small>Level</small><span id="tNum"></span></div><div class="hbox" id="hbox">${pic('t_' + t.type, 'still')}</div><div class="nxt" id="tNext"></div></div>
      <div class="tinfo"><div class="tt"><b>${D.name}</b>${g.nL > 1 ? tag(t.layer) : ''}<button class="ib" data-a="close" aria-label="Close">${svg('close', '#fff', 20)}</button></div>
        <div class="lvl" id="tLv" role="img"></div><div class="stats" id="tStats"></div></div>
      ${attacker ? `<div class="modes"><span>Target</span>${['first', 'strong', 'close'].map((m) => `<button data-a="mode" data-m="${m}" class="${t.mode === m ? 'on' : ''}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div>` : ''}
      <div class="acts"><button class="btn up" data-a="upgrade" id="bUp"></button><button class="btn" data-a="sell" id="bSell" style="${tone('#566076')}"></button></div>`, 'tower', D.color);
    if (LF.Hero.show($('#hbox'), { key: t.id, type: t.type, lv: t.lv, next: t.lv < LF.MAX_LEVEL ? t.lv + 1 : 0, gem: t.res ? LF.rgb(LF.RES[t.res].color) : null })) $('#hbox').classList.add('live');
    refreshTowerSheet(); snug(sheetEl());
  }
  function refreshTowerSheet() {
    const g = S.game, t = S.sel && S.sel.tower;
    if (!t || !$('#tStats')) return;
    if (!g.towers.includes(t)) { closeSheet(); return; }
    const top = t.lv >= LF.MAX_LEVEL, s = t.s, n = top ? null : g.stats(t, t.lv + 1), M = g.stats(t, LF.MAX_LEVEL), f1 = (v) => (v >= 100 ? Math.round(v) : v.toFixed(1)), pct = (v) => Math.round(v * 100), rate = (v) => v.toFixed(2);
    // each bar is full at level 10; the green end is what the next level adds
    const row = (label, k, f, unit) => { const v = s[k], up = n ? f(n[k]) - f(v) : 0, gain = up > 0.004 ? `<em>+${Number.isInteger(up) ? up : up.toFixed(f === rate ? 2 : 1)}</em>` : ''; return `<div class="st">${label}<b>${f(v)}${unit || ''}${gain}</b><u style="--a:${(v / M[k]).toFixed(3)};--b:${((n ? n[k] : v) / M[k]).toFixed(3)}"></u></div>`; };
    const plain = (label, v) => `<div class="st">${label}<b>${v}</b></div>`, tp = t.type;
    let html = '';
    if (tp === 'miner') { const per = (v) => +(v * 60).toFixed(0); html = row('Mines', 'mine', per, '/min') + plain(LF.RES[t.res].name + ' so far', Math.floor(g.mined[t.res])); }
    else if (tp === 'frost') html = row('Slow', 'slow', pct, '%') + row('Range', 'range', f1);
    else if (tp === 'anchor') html = row('Hold', 'hold', f1, ' s') + row('Range', 'range', f1);
    else {
      html = row('Damage', 'dmg', f1) + row('Speed', 'rate', rate, '/s') + row('Range', 'range', f1);
      if (tp === 'drill') html += row('Hits below', 'pierce', Math.round);
      if (tp === 'arc') html += row('Jumps', 'chain', Math.round);
      if (tp === 'mortar') html += row('Blast', 'splash', f1);
      html += plain('Kills', t.kills);
    }
    setHtml($('#tStats'), html);
    const fresh = t.lv !== S.sel.shown; S.sel.shown = t.lv;
    setText($('#tNum'), t.lv);
    const lv = $('#tLv'); lv.classList.toggle('max', top); lv.setAttribute('aria-label', `Level ${t.lv} of ${LF.MAX_LEVEL}`);
    setHtml(lv, Array.from({ length: LF.MAX_LEVEL }, (_, i) => `<i class="${i < t.lv ? 'on' : i === t.lv ? 'nx' : ''}${fresh && i === t.lv - 1 ? ' new' : ''}"></i>`).join(''));
    setHtml($('#tNext'), top ? '<small>Finished</small>Fully built' : `<small>Next piece</small>${LF.PIECES[tp][t.lv - 1]}`);
    const c = g.upgradeCost(t), up = $('#bUp'), short = c !== null && g.coins < c;
    up.classList.toggle('save', short);
    if (short) { up.style.setProperty('--p', Math.max(0, g.coins / c).toFixed(2)); up.style.setProperty('--cf', A.shade(LF.TOWERS[tp].color, -0.42)); }
    setHtml(up, c === null ? 'Max level' : short ? `<span class="fill"><i></i></span>Upgrade<span class="c">${pic('coin')}${c}</span>` : `Upgrade<span class="chev"><i></i><i></i><i></i></span><span class="c">${pic('coin')}${c}</span>`);
    up.disabled = c === null || short;
    const undo = S.undo && S.undo.t === t && performance.now() < S.undo.until;
    setHtml($('#bSell'), `Sell${pic('coin')}${g.sellValue(t, undo)}`);
  }
  /* the sheet's own show when a tower goes up a level */
  function levelUp(t) { if (!S.sel || S.sel.tower !== t) return; LF.Hero.upgrade(t.lv, t.lv < LF.MAX_LEVEL ? t.lv + 1 : 0); refreshTowerSheet(); kick(sheetEl(), 'bump'); }

  /* ---------- toast + hints ---------- */
  function toast(html, action, ms, fn) {
    const t = $('#toast');
    if (!t) return;
    t.innerHTML = `<span>${html}</span>${action ? `<button class="btn white" data-a="toastact">${svg('undo', 'currentColor', 15)}${action}</button>` : ''}`;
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
    const foe = h.icon && LF.ENEMIES[h.icon.slice(2)]; // icon: e_ and an enemy, or x_ and a rule
    el.classList.toggle('foe', !!h.icon);
    el.style.cssText = h.icon ? tone(foe ? foe.color : LF.stageOf(S.game.map).color) : '';
    el.innerHTML = `${h.icon === 'x_four' ? stack(46, 4) : h.icon ? pic(h.icon) : ''}<span>${h.html}</span><button data-a="hintx" aria-label="Close">${svg('close', 'currentColor', 14)}</button>`;
    if (h.ms) h.timer = setTimeout(() => doneHint(h.key), h.ms);
  }
  function doneHint(key) {
    if (!Save.data.hints[key]) { Save.data.hints[key] = 1; Save.save(); }
    const n = S.hints.length;
    S.hints = S.hints.filter((h) => { if (h.key === key) clearTimeout(h.timer); return h.key !== key; });
    if (S.hints.length !== n) { const el = $('#hint'); if (el) el.dataset.k = ''; drawHint(); }
  }
  const mouse = () => !!window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
  const viewHint = () => hint('view', `${mouse() ? 'Scroll' : 'Pinch'} to <b>zoom</b>. Drag to <b>move</b> around.`, 10000);
  function clearHints() { S.hints.forEach((h) => clearTimeout(h.timer)); S.hints = []; }

  /* ---------- game events ---------- */
  UI.onEvents = function (events) {
    const g = S.game;
    for (const v of events) {
      if (v.e === 'wave') {
        LF.keepRun(g);
        if (v.w === 1) { doneHint('start'); doneHint('build'); }
        if (v.boss) { if (LF.ENEMIES[v.type].named) bossCard(v.type); else toast('Boss wave', null, 1800); }
        for (const q of new Set(g.spawnQ.filter((s) => s.wave === v.w).map((s) => s.type))) {
          if (q !== 'regular') hint('foe_' + q, `<b>${LF.ENEMIES[q].name}.</b> ${LF.ENEMY_TIPS[q]}`, LF.ENEMIES[q].named ? 12000 : 8000, 'e_' + q);
        }
      } else if (v.e === 'fall' && v.why === 'via' && g.nL > 1) {
        if (R.view.hand === v.layer && R.view.target < 0.5) hint('fell', `An enemy fell to layer ${v.to + 1}. Tap <b>${v.to + 1}</b> to go there, or <b>Fan</b> to see every layer.`, 14000);
      } else if (v.e === 'auto') {
        if (v.bonus > 0 && !$('#toast:not(.off) [data-a=toastact]')) toast(`Called early: +${v.bonus} coins`, null, 1400); // never over an Undo
      } else if (v.e === 'upgrade') {
        levelUp(v.t);
      } else if (v.e === 'end') {
        const sum = settle(g); // paid out right away: closing the app now can't lose a win
        setTimeout(() => { if (S.game === g) results(g, sum); }, 900);
      } else if (v.e === 'clear') {
        viewHint();
        if (g.wave >= 2 && g.coins >= LF.TOWERS.miner.cost && !g.towers.some((t) => t.type === 'miner')) hint('miner', 'Got coins to spare? Build a <b>Miner</b> on the crystals. They pay for research.', 20000);
      }
    }
  };
  /* a boss with a name walks on: its picture and its name slide across the board, and leave by themselves */
  function bossCard(type) {
    const D = LF.ENEMIES[type], old = $('.bosscard'), el = document.createElement('div'); if (old) old.remove();
    el.className = 'bosscard'; el.setAttribute('role', 'status'); el.style.cssText = tone(D.color);
    el.innerHTML = `<div class="bk"></div>${pic('e_' + type)}<div class="nm"><b>${D.name}</b><span>${D.named}</span></div>`;
    $('#hud').appendChild(el); setTimeout(() => el.remove(), 3400);
  }
  UI.tick = function (dt) {
    S.hudT -= dt;
    if (S.hudT <= 0) { S.hudT = 0.1; updateHud(); }
  };

  /* ---------- modals ---------- */
  /* art: a picture that stands on top of the card */
  function modal(html, cls, art) {
    closeModal();
    const m = document.createElement('div');
    m.className = 'modal'; m.id = 'modal'; m.innerHTML = `<div class="box${cls ? ' ' + cls : ''}${art ? ' art' : ''}" role="dialog" aria-modal="true" tabindex="-1">${art || ''}<div class="in">${html}</div></div>`;
    root.appendChild(m); S.modal = true; snug(m.firstElementChild);
    m.firstElementChild.focus({ preventScroll: true }); // the card, not a button: Enter presses the main one (see onKey)
  }
  function closeModal() { const m = $('#modal'); if (m) m.remove(); S.modal = false; }
  function pauseMenu() {
    const g = S.game;
    if (!g || g.over) return;
    setPaused(true);
    if (S.aim) endAim();
    modal(`<h2>Paused</h2><p>${g.endless ? 'Endless' : g.map.id + ' ' + esc(g.map.name)}, wave ${g.wave}</p>
      <div class="toggle"><span>Auto early wave<small>Starts when this wave is dead</small></span><button data-a="tog" data-k="auto" class="${g.auto ? 'on' : ''}" aria-label="Auto early wave" aria-pressed="${g.auto}"></button></div>
      <div class="col"><button class="btn gold" data-a="resumeplay">${svg('play', 'currentColor', 20)}Resume</button><button class="btn" data-a="closemodal">Build while paused</button><button class="btn" data-a="restart">${svg('restart', 'currentColor', 20)}Restart level</button><button class="btn" data-a="howto">${svg('help', 'currentColor', 20)}How to play</button><button class="btn" data-a="settings">${svg('gear', 'currentColor', 20)}Settings</button><button class="btn" data-a="quit">${svg('back', 'currentColor', 20)}Leave level</button></div>
      <p class="note">Leaving is safe. You keep your crystals and can carry on from this exact moment.</p>`);
  }
  function settle(g) {
    const E = LF.mapById('E'), first = LF.STAGES.map((st) => LF.CAMPAIGN.find((m) => m.stage === st.n)), was = { bands: LF.BANDS.map((_, i) => LF.bandOpen(i + 1)), endless: LF.levelUnlocked(E), stages: first.map(LF.levelUnlocked), all: LF.CAMPAIGN.every((m) => LF.cleared(m.id)) };
    const res = LF.bankRun(g, true), news = [];
    first.forEach((m, i) => { const st = LF.STAGES[i]; if (!was.stages[i] && LF.levelUnlocked(m)) news.push(['layers', st.color, `Stage ${st.n}, ${st.name}, is open: ${st.about.toLowerCase()}.`]); });
    if (!was.all && LF.CAMPAIGN.every((m) => LF.cleared(m.id))) news.push(['layers', '#ffc94a', 'You have cleared every level.']);
    if (!was.endless && LF.levelUnlocked(E)) news.push(['infinity', '#b67dff', 'Endless is open.']);
    LF.BANDS.forEach((B, i) => { if (!was.bands[i] && LF.bandOpen(i + 1)) news.push(['roots', '#ffc94a', `Research band ${i + 1}, ${B.name}, is open.`]); });
    return { res, news };
  }
  function results(g, { res, news }) {
    const won = g.won, stars = res.stars;
    const loot = LF.RES_KEYS.filter((r) => res.got[r] > 0).map((r) => `<span>${resIcon(r, 26)}+${fmt(res.got[r])} <small>${LF.RES[r].name}</small></span>`).join('') || '<span><small>No crystals this time</small></span>';
    const idx = LF.CAMPAIGN.indexOf(g.map), next = idx >= 0 ? LF.CAMPAIGN[idx + 1] : null, ready = LF.researchReady();
    const title = g.endless ? `You held ${g.clearedWave} waves` : won ? 'Level cleared' : 'Core lost';
    const line = g.endless ? `Your best is ${Save.data.endlessBest}.` : won ? `${g.lives} of ${g.maxLives} lives left.${stars < 3 ? ' Lose 2 or fewer for 3 stars.' : ''}` : `You held until wave ${g.wave} of ${g.totalWaves}. Spend your crystals on research, then try again.`;
    // chips of the towers' colours thrown up when you win
    const chips = won && !R.reduced ? `<div class="chips" aria-hidden="true">${Array.from({ length: 34 }, (_, i) => { const a = i * 2.4, v = 90 + ((i * 47) % 130); return `<i style="--c:${LF.TOWERS[LF.TOWER_ORDER[i % 9]].color};--x:${(Math.cos(a) * v * 1.25).toFixed(0)}px;--y:${(Math.sin(a) * v - 70).toFixed(0)}px;--r:${(i * 97) % 720 - 360}deg;--t:${(0.12 + (i % 5) * 0.03).toFixed(2)}s"></i>`; }).join('')}</div>` : '';
    modal(`<h2>${title}</h2>
      ${won ? `<div class="bigstars" role="img" aria-label="${stars} of 3 stars">${[0, 1, 2].map((i) => pic('star', i < stars ? 'on' : 'off')).join('')}</div>` : ''}
      <p class="line">${line}</p>
      <div class="loot">${loot}</div>
      ${news.map(([ic, col, t]) => `<div class="news" style="--c:${col}">${ic === 'roots' ? pic('r_amethyst', '', 26) : svg(ic, col, 26)}<b>${t}</b></div>`).join('')}
      <div class="col">
        ${won && next ? `<button class="btn gold" data-a="play" data-id="${next.id}">${svg('play', 'currentColor', 20)}Next: ${next.id} ${esc(next.name)}</button>` : ''}
        ${!won ? `<button class="btn gold" data-a="play" data-id="${g.map.id}">${svg('restart', 'currentColor', 20)}Try again</button>` : ''}
        <button class="btn" data-a="research" style="${tone('#8f5bff')}">${pic('r_jade')}Research${ready ? ` (${ready} ready)` : ''}</button>
        <button class="btn" data-a="levels">${svg('layers', 'currentColor', 20)}Levels</button>
      </div>`, g.endless || won ? 'win' : 'lose', `<div class="rart" aria-hidden="true">${chips}${pic('m_' + g.map.id)}</div>`);
    S.game = null;
  }
  function settings() {
    const st = Save.data.settings, mm = (q) => window.matchMedia && matchMedia(q).matches;
    const inTab = mm('(pointer: coarse)') && !mm('(display-mode: standalone)') && !navigator.standalone;
    modal(`<h2>Settings</h2>
      <div class="toggle">Sound effects<button data-a="tog" data-k="sound" class="${st.sound ? 'on' : ''}" aria-label="Sound effects" aria-pressed="${st.sound}"></button></div>
      <div class="toggle">Screen shake<button data-a="tog" data-k="shake" class="${st.shake ? 'on' : ''}" aria-label="Screen shake" aria-pressed="${st.shake}"></button></div>
      <div class="col"><button class="btn gold" data-a="closemodal">Done</button>${S.game ? '' : '<button class="btn red" data-a="reset">Reset all progress</button>'}</div>
      <p class="note">${inTab ? 'Add this page to your home screen to play full screen, even offline.<br>' : ''}Layerfall ${LF.VERSION}. Your progress is saved on this device.</p>`);
  }
  function howto() {
    const keys = mouse();
    modal(`<h2>How to play</h2><div class="howto">
      <div>${pic('t_pulse')}<span><b>Build</b> on the tiles beside the road. Tap a tower to upgrade or sell it.</span></div>
      <div>${pic('heart')}<span>Enemies walk to the <b>core</b>. Each one that gets there costs lives.</span></div>
      <div>${pic('m_1.2')}<span>Most levels have <b>layers</b>. Anything that gets past you falls down a shaft to the layer below.</span></div>
      <div>${stack(42)}<span>Press <b>Fan</b> to see every layer, and tap one to go there. ${keys ? 'Scroll' : 'Pinch'} to <b>zoom</b>, drag to <b>move</b>.</span></div>
      <div>${pic('t_miner')}<span>Build <b>Miners</b> on crystals. Crystals pay for <b>research</b> between levels.</span></div>
      <div>${svg('bolt', '#46dcff', 38)}<span><b>Abilities</b> use energy, which refills over time.</span></div>
      </div>${keys ? '<p class="note">Keys: Space for the next wave, Tab to fan, 1 to 4 for layers, F for speed, P to pause, Q W E R for abilities, + and - to zoom, arrows to move, 0 to see it all.</p>' : ''}<div class="col"><button class="btn gold" data-a="closemodal">Got it</button></div>`);
  }

  /* ---------- clicks ---------- */
  function toLayer(l) { R.view.hand = l; R.view.target = 0; closeSheet(); endAim(); LF.Audio.play('ui'); doneHint('fell'); doneHint('layers'); updateHud(); }
  function toggleFan() { R.view.target = R.view.target > 0.5 ? 0 : 1; if (R.view.target) R.rig.fresh(); closeSheet(); endAim(); LF.Audio.play('ui'); doneHint('fell'); doneHint('layers'); updateHud(); }
  function wholeBoard() { R.rig.reset(); focusSel(); updateHud(); }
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
        if (k === 'auto' && g) g.auto = st.auto;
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
      case 'whole': wholeBoard(); LF.Audio.play('ui'); break;
      case 'next': nextWave(); break;
      case 'ab': useAbility(b.dataset.n); break;
      case 'aimcancel': endAim(); break;
      case 'close': closeSheet(); break;
      case 'card': tapCard(b.dataset.t); break;
      case 'build': doBuild(b.dataset.t); break;
      case 'upgrade': if (g && S.sel && S.sel.tower) { if (!g.upgrade(S.sel.tower)) LF.Audio.play('deny'); } break;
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
  const ARROW = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const g = S.game, k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (S.modal) {
      // The results and "start again?" cards need an answer; the others close on Escape.
      if (k === 'Escape' && !$('#modal .loot') && !(S.screen === 'game' && !g)) closeModal();
      else if ((k === 'Enter' || k === ' ') && !e.repeat && document.activeElement === $('#modal .box')) { e.preventDefault(); const b = $('#modal .btn.gold') || $('#modal .btn.white'); if (b) b.click(); }
      return;
    }
    if (S.screen !== 'game' || !g) { if (k === 'Escape' && S.screen === 'research') LF.ResearchView.onClick('rback'); else if (k === 'Escape' && S.screen === 'levels') UI.showMenu(); return; }
    // Someone moving through the buttons with the keyboard keeps normal Tab, Enter and Space.
    const onButton = document.activeElement && document.activeElement.tagName === 'BUTTON';
    if (k === 'Escape') { if (S.aim) endAim(); else if (S.sel) closeSheet(); else pauseMenu(); }
    else if ((k === ' ' || k === 'Enter') && !onButton) { e.preventDefault(); if (!e.repeat) nextWave(); }
    else if (k === 'Tab' && !onButton && !e.shiftKey) { e.preventDefault(); if (g.nL > 1) toggleFan(); }
    else if (/^[1-4]$/.test(k) && +k <= g.nL) toLayer(+k - 1);
    else if (k === '+' || k === '=' || k === '-' || k === '_') { const [x, y] = R.rig.mid(); R.rig.zoom(x, y, k === '+' || k === '=' ? 1.25 : 0.8); doneHint('view'); }
    else if (k === '0') wholeBoard();
    else if (ARROW[k]) { e.preventDefault(); R.rig.nudge(ARROW[k][0] * 90, ARROW[k][1] * 90); doneHint('view'); }
    else if (k === 'f') nextSpeed();
    else if (k === 'p') setPaused(!S.paused);
    else if (k === 'q') useAbility('strike'); else if (k === 'w') useAbility('freeze'); else if (k === 'e') useAbility('seal'); else if (k === 'r') useAbility('collapse');
  }
  UI.meters = meters; UI.toast = toast; UI.closeModal = closeModal; UI.modal = modal; UI.esc = esc; UI.setHtml = setHtml;
})(window.LF);
