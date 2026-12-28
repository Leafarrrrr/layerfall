/* Layerfall - the research screen: drag the roots about, pinch or wheel to zoom, tap a node to open its panel.
   roots.js draws the picture; hero.js stands the thing you're looking at in the panel. */
(function (LF) {
  'use strict';
  const A = LF.Art, Save = LF.Save, P = LF.Roots;
  const RV = (LF.ResearchView = { k: 1, ox: 0, oy: 0, sel: null, ptrs: new Map(), pinch: null, anim: null, pops: [], vx: 0, vy: 0 });
  /* what stands in a node's panel when it isn't simply the tower it unlocks */
  const SHOW = { coins: 'coins', bounty: 'bounty', waveBonus: 'bonus', shield: 'shield', blastRadius: 'blast', fallDmg: 'fall', landing: 'landing', tracking: 'tracking', energy: 'energy', freeze: 'freeze', strikeDmg: 'strike', seal: 'seal', collapse: 'collapse' };
  const TYPE = { minerSpeed: 'miner', pulseDmg: 'pulse', sniperDmg: 'sniper', gunRange: 'sniper', sniperFork: 'sniper', mortarDmg: 'mortar', mortarFork: 'mortar', drillDmg: 'drill', anchorHold: 'anchor', frostPower: 'frost', arcDmg: 'arc', arcJumps: 'arc', flakDmg: 'flak', flakRange: 'flak' };
  const $ = (id) => document.getElementById(id), clampTo = (v, a, b) => Math.max(a, Math.min(b, v));
  let cv = null, cx = null, ss = 1, sk = 1, zoomT = 0, held = 0, cap = 2.5;

  RV.open = function () {
    const S = LF.App, next = LF.CAMPAIGN.find((m) => !LF.cleared(m.id)), root = $('ui');
    LF.Hero.hide(); S.screen = 'research'; S.modal = false;
    root.innerHTML = `<div class="rhead" id="rhead"><div class="row"><button class="ib" data-a="rback" aria-label="Back">${LF.svg('back')}</button><h2>Research</h2><div class="res" id="rres"></div></div>
      <div class="rchips" id="rchips"></div></div>
      <button class="rtip" id="rtip" data-a="rtip"></button>
      <button class="btn white rplay" data-a="play" data-id="${next ? next.id : 'E'}">${LF.svg('play', 'currentColor', 20)}${next ? `Play ${next.id} ${next.name}` : 'Play Endless'}</button>
      <div class="sheet off" id="rsheet"></div>`;
    if (!cv) {
      cv = document.createElement('canvas'); cv.id = 'rcv'; cv.setAttribute('aria-label', 'The research roots'); cx = cv.getContext('2d', { alpha: false });
      cv.addEventListener('pointerdown', (e) => { try { cv.setPointerCapture(e.pointerId); } catch (_) {} pointer('down', e); });
      cv.addEventListener('pointermove', (e) => pointer('move', e));
      cv.addEventListener('pointerup', (e) => pointer('up', e));
      cv.addEventListener('pointercancel', (e) => pointer('cancel', e)); LF.noGhost(cv);
      cv.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
    }
    root.prepend(cv);
    RV.sel = null; RV.pops = []; RV.ptrs.clear(); RV.pinch = null; RV.anim = null; RV.vx = RV.vy = 0;
    RV.updateRes();
    RV.resize(true);
  };
  RV.busy = () => RV.ptrs.size > 0 || !!RV.anim || RV.pops.length > 0 || Math.abs(RV.vx) + Math.abs(RV.vy) > 1;
  RV.ease = () => { cap = Math.max(1, cap - 0.5); RV.resize(); };
  RV.updateTip = function () {
    const el = $('rtip'), t = LF.suggestResearch();
    if (!el) return;
    el.style.display = t ? '' : 'none';
    if (t) { el.dataset.id = t.n.id; el.innerHTML = t.ok ? `Good next step: <b>${t.n.name}</b>` : `Save up for <b>${t.n.name}</b> <span>${LF.resIcon(t.res, 18)}${LF.fmt(t.have)} of ${LF.fmt(t.cost)}</span>`; }
  };
  RV.updateRes = function () {
    RV.updateTip();
    const el = $('rres'), ch = $('rchips');
    if (el) el.innerHTML = LF.RES_KEYS.map((r) => `<span title="${LF.RES[r].name}">${LF.resIcon(r, 21)}${LF.fmt(Save.data.res[r])}</span>`).join('');
    // each root says how many of its nodes you could pay for now
    if (ch) LF.UI.setHtml(ch, LF.ROOTS.map((r) => { const n = LF.RESEARCH.filter((q) => q.root === r.id && /^(avail|done\+)$/.test(LF.nodeState(q))).length; return `<button data-a="rroot" data-r="${r.id}" style="${LF.tone(r.color)}">${r.name}${n ? `<i aria-label="${n} ready">${n}</i>` : ''}</button>`; }).join(''));
  };
  RV.resize = function (reset) {
    if (!cv) return;
    const vw = window.innerWidth, vh = window.innerHeight, head = $('rhead'), d = Math.min(cap, window.devicePixelRatio || 1);
    cv.width = Math.round(vw * d); cv.height = Math.round(vh * d); cv.style.width = vw + 'px'; cv.style.height = vh + 'px';
    RV.d = d; RV.top = head ? head.getBoundingClientRect().height - 12 : 100;
    RV.left = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sl')) || 0;
    if (reset || !RV.k) {
      RV.k = vw >= 1200 ? Math.min(1.1, (vw - 40) / P.W) : clampTo(Math.min(vw / 500, vh / 700), 0.64, 1);
      RV.ox = vw / 2 - P.CORE.x * RV.k; RV.oy = RV.top - 8 * RV.k;
    }
    ss = RV.k * d; sk = RV.k; clamp(); held = 99;
  };
  function bounds() { const vw = window.innerWidth, vh = window.innerHeight, w = P.W * RV.k, h = P.H * RV.k; return { x0: w <= vw ? (vw - w) / 2 : vw - w - 40, x1: w <= vw ? (vw - w) / 2 : 74, // clear of the layer names on the left
      y0: Math.min(RV.top + 8, vh - h - 70), y1: RV.top + 8 }; }
  function clamp() { const b = bounds(); RV.ox = clampTo(RV.ox, b.x0, b.x1); RV.oy = clampTo(RV.oy, b.y0, b.y1); }
  /* glide until a point of the picture sits at a place on the screen */
  function glide(ox, oy) { const b = bounds(); RV.vx = RV.vy = 0; RV.anim = { t: 0, x0: RV.ox, y0: RV.oy, x1: clampTo(ox, b.x0, b.x1), y1: clampTo(oy, b.y0, b.y1) }; }

  RV.frame = function (dt) {
    held += dt * 1000;
    if (!cv || !cv.isConnected || (held < 30 && !RV.busy())) return;
    const h = Math.min(0.1, held / 1000); held = 0;
    if (RV.anim) { const a = RV.anim; a.t = Math.min(1, a.t + h / 0.38); const e = 1 - Math.pow(1 - a.t, 3); RV.ox = a.x0 + (a.x1 - a.x0) * e; RV.oy = a.y0 + (a.y1 - a.y0) * e; if (a.t >= 1) RV.anim = null; }
    else if (!RV.ptrs.size && Math.abs(RV.vx) + Math.abs(RV.vy) > 1) { // let go while moving: it slides on and slows down
      const x = RV.ox + RV.vx * h, y = RV.oy + RV.vy * h; RV.ox = x; RV.oy = y; clamp(); const k = Math.exp(-4.5 * h); RV.vx = RV.ox === x ? RV.vx * k : 0; RV.vy = RV.oy === y ? RV.vy * k : 0;
      if (Math.abs(RV.vx) + Math.abs(RV.vy) < 14) RV.vx = RV.vy = 0;
    }
    if (zoomT && performance.now() - zoomT > 160 && !RV.pinch) { zoomT = 0; ss = RV.k * RV.d; sk = RV.k; } // draw the nodes sharp again once the zoom settles
    for (const p of RV.pops) p.t += h;
    RV.pops = RV.pops.filter((p) => p.t < p.d);
    P.draw(cx, { k: RV.k, ox: RV.ox, oy: RV.oy, d: RV.d, vw: window.innerWidth, vh: window.innerHeight, top: RV.top, left: RV.left, t: performance.now() / 1000, ss, sk, sel: RV.sel, pops: RV.pops, still: LF.R.reduced });
  };

  /* ---------- input ---------- */
  function pointer(type, e) {
    const T = RV.ptrs, now = performance.now();
    if (type === 'down') {
      T.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: now, m: now });
      if (T.size === 2) { const [a, b] = [...T.values()]; RV.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, k: RV.k, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
      RV.anim = null; RV.vx = RV.vy = 0;
      return;
    }
    const p = T.get(e.pointerId);
    if (!p) return;
    if (type === 'move') {
      const dx = e.clientX - p.x, dy = e.clientY - p.y, dt = Math.max(1, now - p.m) / 1000;
      p.x = e.clientX; p.y = e.clientY; p.m = now;
      if (T.size >= 2 && RV.pinch) {
        const [a, b] = [...T.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        RV.ox += mx - RV.pinch.x; RV.oy += my - RV.pinch.y; RV.pinch.x = mx; RV.pinch.y = my;
        zoomAt(mx, my, (RV.pinch.k * Math.hypot(a.x - b.x, a.y - b.y)) / RV.pinch.d / RV.k);
      } else if (T.size === 1) { RV.ox += dx; RV.oy += dy; clamp(); RV.vx += (dx / dt - RV.vx) * 0.4; RV.vy += (dy / dt - RV.vy) * 0.4; }
      return;
    }
    T.delete(e.pointerId);
    if (T.size < 2) RV.pinch = null;
    if (now - p.m > 70 || type === 'cancel') RV.vx = RV.vy = 0; // it had stopped before the finger left
    if (type === 'up' && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 10 && now - p.t < 600 && T.size === 0) { RV.vx = RV.vy = 0; tap(e.clientX, e.clientY); }
  }
  function zoomAt(sx, sy, f) {
    const nk = clampTo(RV.k * f, 0.4, 1.9), wx = (sx - RV.ox) / RV.k, wy = (sy - RV.oy) / RV.k;
    RV.k = nk; RV.ox = sx - wx * nk; RV.oy = sy - wy * nk; RV.anim = null; clamp(); zoomT = performance.now(); held = 99;
  }
  function tap(sx, sy) {
    if (sy < RV.top) return;
    const wx = (sx - RV.ox) / RV.k, wy = (sy - RV.oy) / RV.k;
    let best = null, bd = Math.max(46, 26 / RV.k);
    for (const n of LF.RESEARCH) { const p = P.pos(n), d = Math.hypot(p.x - wx, Math.max(0, Math.abs(p.y + 8 - wy) - 14)); if (d < bd) { bd = d; best = n; } } // the price and name under it count too
    if (best) { LF.Audio.play('ui'); openNode(best); } else closeNode();
  }

  /* ---------- a node's panel ---------- */
  /* what: '' when it just opens, 'got' for a new level, 'new' when it's yours for the first time */
  function openNode(n, what) {
    const s = $('rsheet'), rt = P.rootOf(n.root), lv = LF.nodeLevel(n.id), unlock = n.kind === 'unlock', tower = unlock && n.unlock.startsWith('tower:') ? n.unlock.split(':')[1] : TYPE[n.id];
    RV.sel = n.id;
    s.style.cssText = LF.tone(rt.color); s.innerHTML = nodeHtml(n, tower); s.classList.remove('off'); s.scrollTop = 0;
    const live = LF.Hero.show($('rbox'), Object.assign({ key: n.id, color: rt.color, zoom: 0.94 }, tower ? { type: tower } : { prop: SHOW[n.id] }, unlock && !lv ? { lv: 0, next: 1 } : { lv: tower && !unlock ? 4 : 1, next: 0 }));
    if (!live) { $('rbox').remove(); LF.glyphIcon(s.querySelector('.glyph'), n.glyph, 76, '#ffffff', rt.color); } else s.querySelector('.glyph').remove();
    s.classList.remove('bump'); LF.snug(s, !!what);
    if (what) { if (what === 'new' && unlock) LF.Hero.upgrade(1, 0); else LF.Hero.flash(); void s.offsetWidth; s.classList.add('bump'); return; }
    // keep the node clear of the panel
    const p = P.pos(n), x = p.x * RV.k + RV.ox, y = p.y * RV.k + RV.oy, side = s.offsetWidth < window.innerWidth * 0.6, box = $('rbox'), top = s.offsetTop + (box ? Math.min(0, box.offsetTop) : 0);
    const X0 = 56, X1 = side ? s.offsetLeft - 60 : window.innerWidth - 56, Y0 = RV.top + 56 * RV.k, Y1 = side ? window.innerHeight - 90 : top - 84 * RV.k;
    const dx = x > X1 ? X1 - x : x < X0 ? X0 - x : 0, dy = y > Y1 ? Y1 - y : y < Y0 ? Y0 - y : 0;
    if (dx || dy) { const ox = RV.ox + dx, oy = RV.oy + dy; glide(ox, oy); if (side) RV.anim.x1 = ox; RV.anim.y1 = oy; }
  }
  function closeNode() { if (!RV.sel) return; RV.sel = null; const s = $('rsheet'); if (s) s.classList.add('off'); LF.Hero.hide(); const b = bounds(); if (RV.ox < b.x0 || RV.ox > b.x1 || RV.oy < b.y0 || RV.oy > b.y1) glide(RV.ox, RV.oy); }
  function nodeHtml(n, tower) {
    const lv = LF.nodeLevel(n.id), st = LF.nodeState(n), rt = P.rootOf(n.root), band = LF.BANDS[n.band - 1];
    let body = '';
    if (n.kind === 'stat') {
      const v = (l) => '+' + (n.per * l % 1 ? (n.per * l).toFixed(1) : n.per * l) + n.unit;
      body = `<div class="now"><span><b>Level ${lv}</b> of ${n.max}</span><span>${lv ? `<b>${v(lv)}</b>` : ''}${lv < n.max ? `<em>${lv ? '&rarr; ' : ''}${v(lv + 1)}</em>` : ''}</span></div>
        <div class="seg2${lv >= n.max ? ' max' : ''}">${Array.from({ length: n.max }, (_, i) => `<i class="${i < lv ? 'on' : i === lv ? 'nx' : ''}"></i>`).join('')}</div>`;
    }
    if (n.kind === 'unlock' && tower && !lv) body = `<div class="meters">${LF.UI.meters(tower)}</div>`;
    if (n.kind === 'fork') {
      const cur = Save.data.forks[n.id];
      body = `<div class="forks">${n.options.map((o) => `<button data-a="rfork" data-o="${o.id}" class="${lv > 0 && cur === o.id ? 'on' : ''}" ${lv > 0 ? '' : 'disabled'}><b>${o.name}</b>${o.desc}</button>`).join('')}</div>`;
    }
    const tw = P.TOWER[n.id];
    if (tw && (lv > 0 || n.id === 'pulseDmg')) {
      const kills = Save.data.kills[tw] || 0, tier = LF.masteryTier(kills), next = LF.MASTERY[tier];
      body += `<div class="mast"><span>${[0, 1, 2].map((i) => `<i class="${i < tier ? 'on' : ''}"></i>`).join('')}</span><p><b>Mastery: +${tier * 5}% ${LF.TOWERS[tw].name} damage.</b> ${LF.fmt(kills)} kills${next ? `, next at ${LF.fmt(next)}` : ''}. Free, just from playing.</p></div>`;
    }
    let acts = '';
    if (lv >= n.max) acts = n.kind === 'fork' ? '' : `<p class="full">${n.kind === 'stat' ? 'Fully researched' : tower ? 'Unlocked. You can build it now.' : 'Unlocked. It is in your ability bar now.'}</p>`;
    else if (st === 'locked') acts = `<p class="full lock">${LF.svg('lock', 'currentColor', 18)}${LF.whyLocked(n)}</p>`;
    else {
      const c = LF.researchCost(n, lv), have = Save.data.res[c.res], ok = have >= c.n;
      let maxTo = lv, spend = 0;
      if (n.kind === 'stat') while (maxTo < n.max) { const q = LF.researchCost(n, maxTo).n; if (spend + q > have) break; spend += q; maxTo++; }
      const what = n.kind === 'unlock' ? 'Unlock' : n.kind === 'fork' ? 'Research' : `Level ${lv + 1}`, price = `<span class="c">${LF.resIcon(c.res, 23)}${LF.fmt(c.n)}</span>`;
      acts = `<div class="acts">${ok ? `<button class="btn gold up" data-a="rbuy">${what}<span class="chev"><i></i><i></i><i></i></span>${price}</button>` : `<button class="btn up save" data-a="rbuy" disabled style="--p:${(have / c.n).toFixed(2)};--cf:${A.shade(rt.color, -0.42)}"><span class="fill"><i></i></span>${what}${price}</button>`}${maxTo > lv + 1 ? `<button class="btn" data-a="rmax" style="${LF.tone(rt.color)}">To level ${maxTo}</button>` : ''}</div>
        <p class="note">${ok ? `You have ${LF.fmt(have)} ${LF.RES[c.res].name}.` : `You have ${LF.fmt(have)} ${LF.RES[c.res].name}. Miners dig it up${c.res === 'jade' ? '' : ` on layer ${c.res === 'cobalt' ? 2 : 3}`}<span class="more">, and every wave you clear earns some</span>.`}</p>`;
    }
    return `<div class="rtop"><div class="hero">${LF.facets(rt.color)}<canvas class="glyph"></canvas><div class="hbox" id="rbox"></div></div>
      <div class="rt"><div class="tt"><div><span class="kick">${rt.name}, layer ${n.band} ${band.name}</span><b>${n.name}</b></div><button class="ib" data-a="rclose" aria-label="Close">${LF.svg('close', '#fff', 20)}</button></div><p class="d">${n.desc}</p></div></div>${body}${acts}`;
  }
  RV.onClick = function (a, b) {
    if (a === 'rback') { closeNode(); LF.UI.showMenu(); return; }
    if (a === 'rclose') { closeNode(); return; }
    if (a === 'rtip') {
      const n = LF.research(b.dataset.id), p = P.pos(n);
      RV.ox = window.innerWidth / 2 - p.x * RV.k; RV.oy = RV.top + 110 * RV.k - p.y * RV.k; RV.anim = null; clamp(); held = 99;
      LF.Audio.play('ui'); openNode(n);
      return;
    }
    if (a === 'rroot') {
      const r = P.rootOf(b.dataset.r); LF.Audio.play('ui');
      glide(window.innerWidth / 2 - r.x * RV.k, RV.oy);
      return;
    }
    const n = RV.sel && LF.research(RV.sel);
    if (!n) return;
    if (a === 'rbuy' || a === 'rmax') {
      const was = LF.nodeLevel(n.id); let any = false;
      do { if (!LF.buyResearch(n.id)) break; any = true; } while (a === 'rmax' && LF.nodeLevel(n.id) < n.max);
      if (!any) { LF.Audio.play('deny'); return; }
      const p = P.pos(n), col = P.rootOf(n.root).color;
      LF.Audio.play('upgrade'); if (navigator.vibrate) try { navigator.vibrate(18); } catch (_) {}
      RV.pops.push({ x: p.x, y: p.y, t: 0, d: 0.75, col, big: true });
      // the first level opens the way: light runs down to whatever comes next
      if (!was) for (const w of P.wiresFrom(n.id)) { RV.pops.push({ wire: w, t: -0.1, d: 0.42, col }); const q = P.pos(w.n); RV.pops.push({ x: q.x, y: q.y, t: -0.42, d: 0.5, col }); }
      RV.updateRes(); openNode(n, was ? 'got' : 'new');
    } else if (a === 'rfork') {
      if (LF.setFork(n.id, b.dataset.o)) { LF.Audio.play('ui'); openNode(n, 'got'); }
    }
  };
})(window.LF);
