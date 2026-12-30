/* Layerfall - the research screen: drag the roots about, pinch or wheel to zoom, tap a node to open its panel.
   roots.js draws the picture. hero.js stands what the node builds in the panel, and drops a new piece on it for every level. */
(function (LF) {
  'use strict';
  const A = LF.Art, Save = LF.Save, P = LF.Roots;
  const RV = (LF.ResearchView = { k: 1, ox: 0, oy: 0, sel: null, ptrs: new Map(), pinch: null, anim: null, pops: [], build: null, hop: null, vx: 0, vy: 0 });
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
    RV.sel = RV.build = RV.hop = null; RV.pops = []; P.hold = 2; RV.ptrs.clear(); RV.pinch = null; RV.anim = null; RV.vx = RV.vy = 0;
    RV.updateRes();
    RV.resize(true);
  };
  RV.busy = () => RV.ptrs.size > 0 || !!RV.anim || RV.pops.length > 0 || !!RV.hop || P.moving || Math.abs(RV.vx) + Math.abs(RV.vy) > 1;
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
    if (RV.hop && (RV.hop.t += h) > 0.5) RV.hop = null;
    if (RV.build && !LF.Hero.on) { const n = LF.research(RV.build.id); RV.build = null; if (RV.sel === n.id) openNode(n); } // the 3D stage went away in the middle of it
    P.draw(cx, { k: RV.k, ox: RV.ox, oy: RV.oy, d: RV.d, vw: window.innerWidth, vh: window.innerHeight, top: RV.top, left: RV.left, t: performance.now() / 1000, ss, sk, sel: RV.sel, pops: RV.pops, still: LF.R.reduced, built: RV.build, hop: RV.hop });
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
    for (const n of LF.RESEARCH) { const p = P.pos(n), d = Math.hypot(p.x - wx, Math.max(0, Math.abs(p.y + 4 - wy) - 20)); if (d < bd) { bd = d; best = n; } } // the price and name under it count too
    if (best) { LF.Audio.play('ui'); openNode(best); } else closeNode();
  }

  /* ---------- a node's panel ---------- */
  function openNode(n) {
    const s = $('rsheet'), rt = P.rootOf(n.root), lv = LF.nodeLevel(n.id);
    RV.sel = n.id; RV.build = null;
    s.style.cssText = LF.tone(rt.color); s.innerHTML = nodeHtml(n); s.classList.remove('off', 'bump', 'fold'); s.scrollTop = 0;
    if (LF.Hero.show($('rbox'), Object.assign({ key: n.id, color: rt.color, lv, next: lv < n.max ? lv + 1 : 0 }, P.thing(n)))) s.querySelector('.glyph').remove();
    else { $('rbox').remove(); if ($('rNext')) $('rNext').remove(); LF.glyphIcon(s.querySelector('.glyph'), n.glyph, 76, '#ffffff', rt.color); }
    LF.snug(s);
    // keep the node clear of the panel
    const p = P.pos(n), x = p.x * RV.k + RV.ox, y = p.y * RV.k + RV.oy, side = s.offsetWidth < window.innerWidth * 0.6, box = $('rbox'), top = s.offsetTop + (box ? Math.min(0, box.offsetTop) : 0);
    const X0 = 56, X1 = side ? s.offsetLeft - 60 : window.innerWidth - 56, Y0 = RV.top + 70 * RV.k, Y1 = side ? window.innerHeight - 90 : top - 84 * RV.k;
    const dx = x > X1 ? X1 - x : x < X0 ? X0 - x : 0, dy = y > Y1 ? Y1 - y : y < Y0 ? Y0 - y : 0;
    if (dx || dy) { const ox = RV.ox + dx, oy = RV.oy + dy; glide(ox, oy); if (side) RV.anim.x1 = ox; RV.anim.y1 = oy; }
  }
  function closeNode() { if (!RV.sel) return; RV.sel = RV.build = null; const s = $('rsheet'); if (s) s.classList.add('off'); LF.Hero.hide(); const b = bounds(); if (RV.ox < b.x0 || RV.ox > b.x1 || RV.oy < b.y0 || RV.oy > b.y1) glide(RV.ox, RV.oy); }

  /* you paid for levels `was` + 1 and up: the button changes now, the number goes up as each piece lands. swap: you only picked the other way */
  function bought(n, was, swap) {
    const lv = LF.nodeLevel(n.id), H = LF.Hero, s = $('rsheet'), had = document.activeElement && $('ract').contains(document.activeElement);
    if (!H.on) { openNode(n); landed(n, lv, true, was, swap); return; }
    s.style.minHeight = s.offsetHeight + 'px'; s.classList.remove('fold'); // it keeps its size while the pieces go on
    $('rmore').innerHTML = moreHtml(n); $('ract').innerHTML = actHtml(n); $('ract').classList.toggle('wait', lv >= n.max); LF.snug(s, true);
    const go = had && $('ract').querySelector('button:not([disabled])'); if (go) go.focus({ preventScroll: true });
    if (n.kind === 'fork') H.show($('rbox'), Object.assign({ key: n.id + Save.data.forks[n.id], color: P.rootOf(n.root).color, lv: 0, next: 0 }, P.thing(n)));
    if (!RV.build) RV.build = { id: n.id, lv: was };
    H.build(was + 1, lv, lv < n.max ? lv + 1 : 0, (l, last) => landed(n, l, last, was, swap));
  }
  function landed(n, lv, last, was, swap) {
    const p = P.pos(n), col = P.rootOf(n.root).color, s = $('rsheet'), full = n.max > 1 && lv >= n.max; if (!s || RV.sel !== n.id) return;
    RV.build = last ? null : { id: n.id, lv }; RV.hop = { id: n.id, t: 0 };
    LF.Audio.play(full ? 'finish' : 'bolt', lv - was); if (navigator.vibrate) try { navigator.vibrate(last ? 22 : 9); } catch (_) {}
    RV.pops.push({ x: p.x, y: p.y, t: 0, d: last ? 0.75 : 0.4, col: full ? '#ffc52e' : col, big: last });
    // the first level opens the way: light runs down to whatever comes next
    if (lv === 1 && !swap) for (const w of P.wiresFrom(n.id)) { RV.pops.push({ wire: w, t: -0.1, d: 0.42, col }); const q = P.pos(w.n); RV.pops.push({ x: q.x, y: q.y, t: -0.42, d: 0.5, col }); }
    if (n.kind === 'stat') { $('rNum').textContent = lv; $('rVal').innerHTML = value(n, lv); $('rSeg').innerHTML = blocks(n, lv, lv - 1); $('rSeg').className = 'seg2' + (full ? ' max' : ''); $('rSeg').setAttribute('aria-label', `Level ${lv} of ${n.max}`); }
    if ($('rNext')) $('rNext').innerHTML = piece(n, lv);
    if (last) { $('ract').classList.remove('wait'); if (lv >= n.max && s.style.minHeight) fold(s); }
    const kick = last ? 'bump' : 'tick'; s.classList.remove('bump', 'tick'); void s.offsetWidth; s.classList.add(kick);
  }

  /* nothing left to buy: the panel closes up round what is left */
  function fold(s) { const h = s.offsetHeight; s.style.minHeight = ''; const to = s.offsetHeight; if (to >= h) return; s.style.minHeight = h + 'px'; void s.offsetHeight; s.classList.add('fold'); s.style.minHeight = to + 'px'; }

  const amount = (n, l) => '+' + (n.per * l % 1 ? (n.per * l).toFixed(1) : n.per * l);
  const unit = (n, l) => (n.per * l === 1 ? n.unit.replace('lives', 'life').replace('jumps', 'jump') : n.unit);
  /* what it gives now, and what the next level makes of that */
  const value = (n, lv) => (lv ? `<b>${amount(n, lv)}${lv < n.max && n.unit !== '%' ? '' : unit(n, lv)}</b>` : '') + (lv < n.max ? `<em>${lv ? '&rarr; ' : ''}${amount(n, lv + 1)}${unit(n, lv + 1)}</em>` : '');
  /* one block per level. from: the ones from here on just landed */
  const blocks = (n, lv, from) => Array.from({ length: n.max }, (_, i) => `<i class="${i < lv ? 'on' : i === lv ? 'nx' : ''}${from !== undefined && i >= from && i < lv ? ' new' : ''}"></i>`).join('');
  /* the name of the piece that floats above it, or of the golden one when it's finished */
  const piece = (n, lv) => {
    if (n.kind === 'unlock') return '';
    if (n.kind === 'fork') return lv ? `<small>In use</small>${LF.WORKS[P.thing(n).work].names[0]}` : `<small>Pick one</small>${n.options.map((o) => o.name).join(' or ')}`;
    return `<small>${lv >= n.max ? 'Last piece' : lv ? 'Next piece' : 'First piece'}</small>${LF.WORKS[n.id].names[Math.min(lv, n.max - 1)]}`;
  };
  function nodeHtml(n) {
    const lv = LF.nodeLevel(n.id), rt = P.rootOf(n.root), stat = n.kind === 'stat';
    return `<div class="rtop"><div class="hero">${LF.facets(rt.color)}<canvas class="glyph"></canvas>${stat ? `<div class="big"><small>Level</small><span id="rNum">${lv}</span></div>` : ''}<div class="hbox" id="rbox"></div><div class="nxt" id="rNext">${piece(n, lv)}</div></div>
      <div class="rt"><div class="tt"><div><span class="kick">${rt.name}, layer ${n.band} ${LF.BANDS[n.band - 1].name}</span><b>${n.name}</b></div><button class="ib" data-a="rclose" aria-label="Close">${LF.svg('close', '#fff', 20)}</button></div><p class="d">${n.desc}</p>
      ${stat ? `<div class="now" id="rVal">${value(n, lv)}</div><div class="seg2${lv >= n.max ? ' max' : ''}" id="rSeg" role="img" aria-label="Level ${lv} of ${n.max}">${blocks(n, lv)}</div>` : ''}</div></div>
      <div id="rmore">${moreHtml(n)}</div><div id="ract">${actHtml(n)}</div>`;
  }
  /* what there is to know besides: how a new tower measures up, the two ways to go, mastery */
  function moreHtml(n) {
    const lv = LF.nodeLevel(n.id), it = P.thing(n), cur = Save.data.forks[n.id], tw = P.TOWER[n.id];
    let html = n.kind === 'fork' ? `<div class="forks">${n.options.map((o) => `<button data-a="rfork" data-o="${o.id}" class="${lv > 0 && cur === o.id ? 'on' : ''}" ${lv > 0 ? '' : 'disabled'}><b>${o.name}</b>${o.desc}</button>`).join('')}</div>` : it.type && !lv ? `<div class="meters">${LF.UI.meters(it.type)}</div>` : '';
    if (tw && (lv > 0 || n.id === 'pulseDmg')) {
      const kills = Save.data.kills[tw] || 0, tier = LF.masteryTier(kills), next = LF.MASTERY[tier];
      html += `<div class="mast"><span>${[0, 1, 2].map((i) => `<i class="${i < tier ? 'on' : ''}"></i>`).join('')}</span><p><b>Mastery: +${tier * 5}% ${LF.TOWERS[tw].name} damage.</b> ${LF.fmt(kills)} kills${next ? `, next at ${LF.fmt(next)}` : ''}. Free, just from playing.</p></div>`;
    }
    return html;
  }
  /* the button, or why there isn't one */
  function actHtml(n) {
    const lv = LF.nodeLevel(n.id), rt = P.rootOf(n.root);
    if (lv >= n.max) return n.kind === 'fork' ? '' : `<p class="full">${n.kind === 'stat' ? 'Fully researched' : P.thing(n).type ? 'Unlocked. You can build it now.' : 'Unlocked. It is in your ability bar now.'}</p>`;
    if (LF.nodeState(n) === 'locked') return `<p class="full lock">${LF.svg('lock', 'currentColor', 18)}${LF.whyLocked(n)}</p>`;
    const c = LF.researchCost(n, lv), have = Save.data.res[c.res], ok = have >= c.n;
    let maxTo = lv, spend = 0;
    if (n.kind === 'stat') while (maxTo < n.max) { const q = LF.researchCost(n, maxTo).n; if (spend + q > have) break; spend += q; maxTo++; }
    const what = n.kind === 'unlock' ? 'Unlock' : n.kind === 'fork' ? 'Research' : `Level ${lv + 1}`, price = `<span class="c">${LF.resIcon(c.res, 23)}${LF.fmt(c.n)}</span>`;
    return `<div class="acts">${ok ? `<button class="btn gold up" data-a="rbuy">${what}<span class="chev"><i></i><i></i><i></i></span>${price}</button>` : `<button class="btn up save" data-a="rbuy" disabled style="--p:${(have / c.n).toFixed(2)};--cf:${A.shade(rt.color, -0.42)}"><span class="fill"><i></i></span>${what}${price}</button>`}${maxTo > lv + 1 ? `<button class="btn" data-a="rmax" style="${LF.tone(rt.color)}">To level ${maxTo}</button>` : ''}</div>
      <p class="note">${ok ? `You have ${LF.fmt(have)} ${LF.RES[c.res].name}.` : `You have ${LF.fmt(have)} ${LF.RES[c.res].name}. Miners dig it up${c.res === 'jade' ? '' : ` on layer ${c.res === 'cobalt' ? 2 : 3}`}<span class="more">, and every wave you clear earns some</span>.`}</p>`;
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
      LF.Audio.play('upgrade'); RV.updateRes(); bought(n, was);
    } else if (a === 'rfork') {
      if (LF.setFork(n.id, b.dataset.o)) { LF.Audio.play('ui'); bought(n, 0, true); }
    }
  };
})(window.LF);
