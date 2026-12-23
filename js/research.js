/* Layerfall - research view: the roots. Drag to pan, pinch or wheel to zoom, tap a node. */
(function (LF) {
  'use strict';
  const A = LF.Art, Save = LF.Save, TAU = Math.PI * 2;
  const BT = 130, BH = 124, WW = 1260, WH = BT + 7 * BH + 150;
  const CORE = { x: 630, y: 66 };
  const RV = (LF.ResearchView = { k: 1, ox: 0, oy: 0, sel: null, ptrs: new Map(), pinch: null, drag: null, anim: null, pops: [] });
  const rootOf = (id) => LF.ROOTS.find((r) => r.id === id);
  const nodePos = (n) => ({ x: rootOf(n.root).x + n.dx, y: BT + (n.band - 1) * BH + (n.row === 1 ? 42 : 90) });
  const radius = (n) => (n.kind === 'unlock' ? 21 : 19);
  const px = (size, min) => Math.max(size, min / RV.k).toFixed(1); // font size that never shows smaller than `min` pixels
  const TOWER_OF = { pulseDmg: 'pulse', sniper: 'sniper', mortar: 'mortar', frost: 'frost', arc: 'arc', flak: 'flak', drill: 'drill', anchor: 'anchor' };
  let root, R, deco = null;

  RV.open = function () {
    const S = LF.App, next = LF.CAMPAIGN.find((m) => !LF.cleared(m.id));
    R = LF.R; root = document.getElementById('ui');
    S.screen = 'research'; S.modal = false;
    root.innerHTML = `<div class="rhead" id="rhead"><div class="row"><button class="ib" data-a="rback" aria-label="Back">${LF.svg('back')}</button><h2>Research</h2><div class="res" id="rres"></div></div>
      <div class="rchips">${LF.ROOTS.map((r) => `<button data-a="rroot" data-r="${r.id}" style="--c:${r.color}">${r.name}</button>`).join('')}</div></div>
      <button class="rtip" id="rtip" data-a="rtip"></button>
      <button class="btn white rplay" data-a="play" data-id="${next ? next.id : 'E'}">${LF.svg('play', '#111', 18)}${next ? `Play ${next.id} ${next.name}` : 'Play Endless'}</button>
      <div class="sheet off" id="rsheet"></div>`;
    RV.sel = null; RV.pops = []; RV.ptrs.clear(); RV.pinch = null; RV.anim = null;
    if (!deco) makeDeco();
    RV.updateRes();
    RV.resize(true);
  };
  RV.busy = () => RV.ptrs.size > 0 || !!RV.anim || RV.pops.length > 0;
  RV.updateTip = function () {
    const el = document.getElementById('rtip'), t = LF.suggestResearch();
    if (!el) return;
    el.style.display = t ? '' : 'none';
    if (t) { el.dataset.id = t.n.id; el.innerHTML = t.ok ? `Good next step: <b>${t.n.name}</b>` : `Save up for <b>${t.n.name}</b> <span>${LF.resIcon(t.res, 15)}${LF.fmt(t.have)} of ${LF.fmt(t.cost)}</span>`; }
  };
  RV.updateRes = function () {
    RV.updateTip();
    const el = document.getElementById('rres');
    if (el) el.innerHTML = LF.RES_KEYS.map((r) => `<span title="${LF.RES[r].name}">${LF.resIcon(r, 17)}${LF.fmt(Save.data.res[r])}</span>`).join('');
  };
  RV.resize = function (reset) {
    const vw = window.innerWidth, vh = window.innerHeight;
    const head = document.getElementById('rhead'), hh = head ? head.getBoundingClientRect().height : 100;
    RV.top = hh;
    if (reset || !RV.k) {
      RV.k = vw >= 1300 ? Math.min(1.15, (vw - 60) / WW) : Math.max(0.62, Math.min(1.15, vw / 560));
      RV.ox = vw / 2 - CORE.x * RV.k;
      if (WW * RV.k < vw) RV.ox = (vw - WW * RV.k) / 2;
      RV.oy = hh - 20 * RV.k;
    }
    clamp();
  };
  function clamp() {
    const vw = window.innerWidth, vh = window.innerHeight, w = WW * RV.k, h = WH * RV.k;
    if (w <= vw) RV.ox = (vw - w) / 2; else RV.ox = Math.min(40, Math.max(vw - w - 40, RV.ox));
    RV.oy = Math.min(RV.top + 10, Math.max(vh - h - 90, RV.oy));
  }
  const W2S = (x, y) => [x * RV.k + RV.ox, y * RV.k + RV.oy];
  const S2W = (x, y) => [(x - RV.ox) / RV.k, (y - RV.oy) / RV.k];

  /* ---------- decorative locked roots (bands 4-7) ---------- */
  function makeDeco() {
    deco = { nodes: [], edges: [] };
    const deepest = {};
    for (const n of LF.RESEARCH) { const p = nodePos(n); const r = n.root; if (!deepest[r] || p.y > deepest[r].y) deepest[r] = { x: p.x, y: p.y, n }; }
    LF.ROOTS.forEach((r, i) => {
      let prev = deepest[r.id];
      for (let b = 4; b <= 7; b++) {
        const dx = [-30, 26, -18, 14][b - 4] * (i % 2 ? -1 : 1), y = BT + (b - 1) * BH + 62;
        const node = { x: r.x + dx, y, hex: (b + i) % 3 === 0 };
        deco.nodes.push(node); deco.edges.push([prev, node]); prev = node;
      }
      deco.edges.push([prev, { x: 630, y: BT + 7 * BH + 46, ra: true }]);
    });
  }

  /* ---------- drawing ---------- */
  RV.frame = function (dt) {
    if (!R) return;
    const ctx = R.ctx, d = R.dpr, k = RV.k, t = performance.now() / 1000;
    if (RV.anim) {
      const a = RV.anim; a.t = Math.min(1, a.t + dt / 0.35); const e = 1 - Math.pow(1 - a.t, 3);
      RV.ox = a.x0 + (a.x1 - a.x0) * e; clamp(); if (a.t >= 1) RV.anim = null;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (R.bg) ctx.drawImage(R.bg, 0, 0); else { ctx.fillStyle = '#0a0c11'; ctx.fillRect(0, 0, R.cv.width, R.cv.height); }
    ctx.setTransform(d * k, 0, 0, d * k, d * RV.ox, d * RV.oy);
    // bands
    LF.BANDS.forEach((B, i) => {
      const y = BT + i * BH, open = LF.bandOpen(i + 1);
      const g = ctx.createLinearGradient(0, y, 0, y + BH);
      g.addColorStop(0, A.mix('#191d27', '#120e1e', i / 6)); g.addColorStop(1, A.mix('#141822', '#0d0a16', i / 6));
      ctx.fillStyle = g; ctx.fillRect(-400, y, WW + 800, BH);
      ctx.fillStyle = A.rgba(B.color, open ? 0.6 : 0.2); ctx.fillRect(-400, y, WW + 800, 1.2 / k);
      if (B.res) for (let q = 0; q < 10; q++) { const x = WW - 40 + Math.sin(q * 7.1 + i) * 24, yy = y + BH / 2 + Math.cos(q * 3.7 + i) * 34; ctx.save(); ctx.translate(x, yy); ctx.beginPath(); A.poly(ctx, 6, 3 + (q % 3) * 2, q); ctx.fillStyle = A.rgba(LF.RES[B.res].color, open ? 0.45 : 0.2); ctx.fill(); ctx.restore(); }
    });
    // locked deco
    ctx.lineCap = 'round';
    for (const [a, b] of deco.edges) { bez(ctx, a.x, a.y + 16, b.x, b.y - (b.ra ? 26 : 16)); ctx.strokeStyle = b.ra ? '#2f2633' : '#24272e'; ctx.lineWidth = 3; ctx.stroke(); }
    for (const n of deco.nodes) {
      ctx.save(); ctx.translate(n.x, n.y); ctx.beginPath(); if (n.hex) A.poly(ctx, 6, 19, 0); else ctx.arc(0, 0, 16, 0, TAU);
      ctx.fillStyle = '#121419'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#2a2e37'; ctx.stroke(); ctx.restore();
    }
    const ra = { x: 630, y: BT + 7 * BH + 46 };
    glow(ctx, ra.x, ra.y, 80, '#ff7aa8', 0.22);
    ctx.save(); ctx.translate(ra.x, ra.y); ctx.beginPath(); A.poly(ctx, 6, 27, Math.PI / 6); ctx.fillStyle = '#17121b'; ctx.fill(); ctx.lineWidth = 2.2; ctx.strokeStyle = 'rgba(255,122,168,.6)'; ctx.stroke(); ctx.scale(44, 44); A.glyph(ctx, 'key', 'rgba(255,122,168,.75)'); ctx.restore();
    ctx.fillStyle = 'rgba(255,158,192,.85)'; ctx.font = `600 ${px(16, 13)}px ${A.FONT_NUM}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('Root access', ra.x + 40, ra.y - 9); ctx.fillStyle = '#8f98a7'; ctx.font = `400 ${px(13, 11.5)}px ${A.FONT_NUM}`; ctx.fillText('Deeper roots come in a later update', ra.x + 40, ra.y + 13);
    // real edges
    const order = { locked: 0, reach: 1, avail: 1, done: 2, 'done+': 2, max: 2 };
    const edges = [];
    for (const n of LF.RESEARCH) {
      const p = nodePos(n), st = LF.nodeState(n), lv = LF.nodeLevel(n.id), col = rootOf(n.root).color;
      const sources = n.parents.length ? n.parents.map((id) => ({ n: LF.research(id), p: nodePos(LF.research(id)) })) : [{ core: true, p: CORE }];
      for (const s of sources) edges.push({ s, p, n, st, lv, col, o: lv > 0 ? 2 : order[st] });
    }
    edges.sort((a, b) => a.o - b.o);
    for (const e of edges) {
      const r0 = e.s.core ? 22 : radius(e.s.n), x0 = e.s.p.x, y0 = e.s.p.y + r0, x1 = e.p.x, y1 = e.p.y - radius(e.n);
      const w = e.n.band === 1 ? 6 : e.n.band === 2 ? 4.5 : 3.5;
      if (e.lv > 0) {
        ctx.globalCompositeOperation = 'lighter'; bez(ctx, x0, y0, x1, y1); ctx.strokeStyle = A.rgba(e.col, 0.15); ctx.lineWidth = w + 9; ctx.stroke();
        ctx.globalCompositeOperation = 'source-over'; bez(ctx, x0, y0, x1, y1); ctx.strokeStyle = e.col; ctx.lineWidth = w; ctx.stroke();
      } else { bez(ctx, x0, y0, x1, y1); ctx.strokeStyle = e.st === 'locked' ? '#262931' : '#59606d'; ctx.lineWidth = w - 0.5; ctx.stroke(); }
    }
    // core
    glow(ctx, CORE.x, CORE.y, 90, '#9b5cff', 0.45);
    ctx.save(); ctx.translate(CORE.x, CORE.y);
    ctx.beginPath(); A.poly(ctx, 6, 24, Math.PI / 6); ctx.fillStyle = '#2a1f45'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#a66bff'; ctx.stroke();
    ctx.beginPath(); A.poly(ctx, 6, 15, Math.PI / 6); ctx.fillStyle = '#35c6d6'; ctx.fill();
    ctx.beginPath(); A.poly(ctx, 6, 7, Math.PI / 6); ctx.fillStyle = '#e9fdff'; ctx.fill(); ctx.restore();
    // nodes
    for (const n of LF.RESEARCH) drawNode(ctx, n, t);
    // root tags
    ctx.font = `600 ${px(13, 11.5)}px ${A.FONT_NUM}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    for (const r of LF.ROOTS) { const first = LF.RESEARCH.find((n) => n.root === r.id && n.band === 1 && n.row === 1); const p = nodePos(first); ctx.fillStyle = r.color; ctx.fillText(r.name.toUpperCase(), p.x + 28, p.y - 12); }
    // pops
    for (const pp of RV.pops) { pp.t += dt; const a = 1 - pp.t / 0.5; if (a <= 0) continue; ctx.beginPath(); ctx.arc(pp.x, pp.y, 22 + pp.t * 60, 0, TAU); ctx.strokeStyle = A.rgba(pp.col, a); ctx.lineWidth = 3; ctx.stroke(); }
    RV.pops = RV.pops.filter((pp) => pp.t < 0.5);
    // sticky band labels (screen space)
    ctx.setTransform(d, 0, 0, d, 0, 0);
    LF.BANDS.forEach((B, i) => {
      const [, sy] = W2S(0, BT + i * BH), open = LF.bandOpen(i + 1);
      if (sy > window.innerHeight || sy + BH * k < RV.top) return;
      const y = Math.max(RV.top + 2, sy - 9); // sits on the band's line, in the gap between the nodes
      if (y > sy + BH * k - 22) return;
      const label = `${i + 1} ${B.name.toUpperCase()}`, sub = B.locked ? 'later update' : open ? LF.RES[B.res].name : 'locked';
      ctx.font = `600 12px ${A.FONT_NUM}`; const w1 = ctx.measureText(label).width; ctx.font = `400 12px ${A.FONT_NUM}`; const w2 = ctx.measureText(' \u00b7 ' + sub).width;
      ctx.fillStyle = 'rgba(10,12,17,.78)'; ctx.beginPath(); A.rr(ctx, 4, y, w1 + w2 + 14, 18, 4); ctx.fill();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = `600 12px ${A.FONT_NUM}`; ctx.fillStyle = open ? B.color : A.mix(B.color, '#0a0c11', 0.4); ctx.fillText(label, 11, y + 9.5);
      ctx.font = `400 12px ${A.FONT_NUM}`; ctx.fillStyle = open ? '#c3cad6' : '#7c8493'; ctx.fillText(' \u00b7 ' + sub, 11 + w1, y + 9.5);
    });
  };
  function bez(ctx, x0, y0, x1, y1) { const dy = Math.max(12, y1 - y0); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.bezierCurveTo(x0, y0 + dy * 0.5, x1, y1 - dy * 0.5, x1, y1); }
  function glow(ctx, x, y, r, col, a) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.drawImage(A.glowSprite(col), x - r, y - r, r * 2, r * 2); ctx.restore(); }
  function drawNode(ctx, n, t) {
    const p = nodePos(n), st = LF.nodeState(n), lv = LF.nodeLevel(n.id), col = rootOf(n.root).color, r = radius(n);
    const sel = RV.sel === n.id;
    if (sel) glow(ctx, p.x, p.y, 56, col, 0.45);
    if (st === 'avail' || st === 'done+') glow(ctx, p.x, p.y, 34, '#ffffff', 0.1 + 0.04 * Math.sin(t * 3));
    ctx.save(); ctx.translate(p.x, p.y);
    const glyphCol = lv > 0 ? (n.kind === 'unlock' ? '#fff' : col) : st === 'avail' ? '#dfe4ec' : st === 'reach' ? '#8a93a2' : '#3a3e48';
    if (n.kind === 'unlock') {
      ctx.beginPath(); A.poly(ctx, 6, r * 1.08, 0);
      ctx.fillStyle = lv > 0 ? col : st === 'locked' ? '#14161b' : '#17191e'; ctx.fill(); ctx.lineWidth = 1.8;
      if (st === 'avail') { ctx.setLineDash([4, 3]); ctx.strokeStyle = 'rgba(255,255,255,.8)'; } else ctx.strokeStyle = lv > 0 ? A.shade(col, -0.45) : st === 'reach' ? '#4a4f5b' : '#262931';
      ctx.stroke(); ctx.setLineDash([]);
      ctx.save(); ctx.scale(r * 2.2, r * 2.2); A.glyph(ctx, n.glyph, glyphCol, lv > 0 ? col : '#17191e'); ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = st === 'locked' ? '#121419' : lv > 0 ? '#1d2027' : '#17191e'; ctx.fill();
      if (n.kind === 'fork' && lv > 0) {
        const ch = n.options.findIndex((o) => o.id === Save.data.forks[n.id]);
        ctx.save(); ctx.beginPath(); ctx.rect(ch === 1 ? 0 : -r, -r, r, 2 * r); ctx.clip(); ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = col; ctx.fill(); ctx.restore();
        ctx.fillStyle = '#0b0d12'; ctx.fillRect(-1, -r, 2, 2 * r);
      }
      ctx.lineWidth = 3;
      if (st === 'max') { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.strokeStyle = '#ffc94a'; ctx.stroke(); }
      else if (lv > 0 && n.kind === 'stat') { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.strokeStyle = '#30343d'; ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + (TAU * lv) / n.max); ctx.strokeStyle = col; ctx.stroke(); }
      else if (st === 'avail') { ctx.setLineDash([4, 3]); ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.stroke(); ctx.setLineDash([]); }
      else { ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.strokeStyle = st === 'reach' ? '#4a4f5b' : '#24272e'; ctx.stroke(); }
      if (st === 'done+') { ctx.setLineDash([3, 4]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, r + 5, 0, TAU); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.stroke(); ctx.setLineDash([]); }
      if (n.kind === 'fork') {
        const ch = lv > 0 ? n.options.findIndex((o) => o.id === Save.data.forks[n.id]) : -1;
        [-7, 7].forEach((ox, i) => { ctx.save(); ctx.translate(ox, 0); ctx.scale(r * 1.05, r * 1.05); A.glyph(ctx, i === 0 ? n.glyph : 'blast', ch === i ? '#fff' : glyphCol, '#1d2027'); ctx.restore(); });
      } else { ctx.save(); ctx.scale(r * 2.1, r * 2.1); A.glyph(ctx, n.glyph, glyphCol, '#1d2027'); ctx.restore(); }
    }
    if (sel) { ctx.beginPath(); ctx.arc(0, 0, r + 7, 0, TAU); ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke(); }
    ctx.restore();
    if (n.kind === 'stat' && lv > 0 && lv < n.max) { ctx.font = `700 ${px(11, 10.5)}px ${A.FONT_NUM}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = '#0b0d12'; ctx.fillStyle = '#fff'; ctx.strokeText(lv, p.x + r * 0.78, p.y + r * 0.78); ctx.fillText(lv, p.x + r * 0.78, p.y + r * 0.78); }
    const tw = TOWER_OF[n.id];
    if (tw && (lv > 0 || n.id === 'pulseDmg')) {
      const tier = LF.masteryTier(Save.data.kills[tw]);
      for (let i = 0; i < 3; i++) {
        const x = p.x - 14 + i * 14, y = p.y + r + 11;
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillStyle = i < tier ? col : '#17191e'; ctx.fillRect(-4, -4, 8, 8);
        ctx.lineWidth = 1.4; ctx.strokeStyle = A.rgba(col, 0.7); ctx.strokeRect(-4, -4, 8, 8); ctx.restore();
      }
    }
  }

  /* ---------- input ---------- */
  RV.pointer = function (type, e) {
    const P = RV.ptrs;
    if (type === 'down') {
      P.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() });
      if (P.size === 2) { const [a, b] = [...P.values()]; RV.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: RV.k }; }
      RV.anim = null;
      return;
    }
    const p = P.get(e.pointerId);
    if (!p) return;
    if (type === 'move') {
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (P.size >= 2 && RV.pinch) {
        const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        zoomAt(mx, my, Math.max(0.45, Math.min(1.8, (RV.pinch.k * d) / RV.pinch.d)) / RV.k);
      } else if (P.size === 1) { RV.ox += dx; RV.oy += dy; clamp(); }
      return;
    }
    P.delete(e.pointerId);
    if (P.size < 2) RV.pinch = null;
    if (type === 'up' && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 10 && performance.now() - p.t < 600 && P.size === 0) tap(e.clientX, e.clientY);
  };
  RV.wheel = function (e) { zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 1 / 1.12); };
  function zoomAt(sx, sy, f) {
    const nk = Math.max(0.45, Math.min(1.8, RV.k * f));
    const [wx, wy] = S2W(sx, sy);
    RV.k = nk; RV.ox = sx - wx * nk; RV.oy = sy - wy * nk; clamp();
  }
  function tap(sx, sy) {
    if (sy < RV.top) return;
    const [wx, wy] = S2W(sx, sy);
    let best = null, bd = 34 * 34;
    for (const n of LF.RESEARCH) { const p = nodePos(n), d = (p.x - wx) ** 2 + (p.y - wy) ** 2; if (d < bd) { bd = d; best = n; } }
    if (best) { LF.Audio.play('ui'); openNode(best); } else closeNode();
  }

  /* ---------- node sheet ---------- */
  function openNode(n) {
    RV.sel = n.id;
    const s = document.getElementById('rsheet');
    s.innerHTML = nodeHtml(n); s.classList.remove('off');
    const cv = document.getElementById('rIcon');
    if (cv) { if (n.kind === 'unlock' && n.unlock.startsWith('tower:')) LF.towerIcon(cv, n.unlock.split(':')[1], 44); else LF.glyphIcon(cv, n.glyph, 44, rootOf(n.root).color, '#15171c'); }
    // keep the node visible above/left of the sheet
    const r = s.getBoundingClientRect(), p = nodePos(n), [sx, sy] = W2S(p.x, p.y);
    if (r.width < window.innerWidth * 0.6) { if (sx > r.left - 40) { RV.ox -= sx - (r.left - 60); clamp(); } }
    else if (sy > r.top - 40) { RV.oy -= sy - (r.top - 60); clamp(); }
  }
  function closeNode() { RV.sel = null; const s = document.getElementById('rsheet'); if (s) s.classList.add('off'); }
  function nodeHtml(n) {
    const lv = LF.nodeLevel(n.id), st = LF.nodeState(n), rt = rootOf(n.root), band = LF.BANDS[n.band - 1];
    let body = `<p style="margin:0 0 6px;font:400 16px/1.4 var(--ui);color:var(--ink2)">${n.desc}</p>`;
    if (n.kind === 'stat') {
      const v = (l) => (n.per * l % 1 ? (n.per * l).toFixed(1) : n.per * l) + n.unit;
      body += `<div style="display:flex;justify-content:space-between;align-items:baseline;font:400 15px var(--num);color:var(--ink2)"><span><b style="font:600 20px var(--num);color:#fff">Level ${lv}</b> of ${n.max}</span><span>${lv > 0 ? 'Now +' + v(lv) : 'Not researched'}${lv < n.max ? ` &rarr; <b style="color:${rt.color}">+${v(lv + 1)}</b>` : ''}</span></div>
        <div class="seg2" style="--c:${rt.color}">${Array.from({ length: n.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div>`;
    }
    if (n.kind === 'fork') {
      const cur = Save.data.forks[n.id];
      body += `<div class="forks" style="--c:${rt.color}">${n.options.map((o) => `<button data-a="rfork" data-o="${o.id}" class="${lv > 0 && cur === o.id ? 'on' : ''}" ${lv > 0 ? '' : 'disabled'}><b>${o.name}</b>${o.desc}</button>`).join('')}</div>
        <p class="note">${lv > 0 ? 'Tap the one you want. Swapping is free between levels.' : 'Research this to pick one.'}</p>`;
    }
    const tw = TOWER_OF[n.id];
    if (tw && (lv > 0 || n.id === 'pulseDmg')) {
      const kills = Save.data.kills[tw] || 0, tier = LF.masteryTier(kills), next = LF.MASTERY[tier];
      body += `<p class="note mast">Mastery ${tier} of 3: +${tier * 5}% ${LF.TOWERS[tw].name} damage. ${LF.fmt(kills)} kills${next ? `, next at ${LF.fmt(next)}` : ''}. Free, earned in play.</p>`;
    }
    let acts = '';
    if (lv >= n.max) acts = `<p class="note" style="color:var(--gold)">${n.kind === 'stat' ? 'Maxed out.' : n.kind === 'unlock' ? 'Unlocked.' : ''}</p>`;
    else if (st === 'locked') acts = `<p class="note">${LF.svg('lock', '#8f98a7', 14).replace('class="ic"', 'class="ic" style="display:inline;vertical-align:-2px"')} ${LF.whyLocked(n)}</p>`;
    else {
      const c = LF.researchCost(n, lv), have = Save.data.res[c.res], ok = have >= c.n;
      let maxTo = lv, spend = 0, pool = have;
      if (n.kind === 'stat') while (maxTo < n.max) { const cc = LF.researchCost(n, maxTo).n; if (pool < cc) break; pool -= cc; spend += cc; maxTo++; }
      acts = `<div class="rcost">${LF.resIcon(c.res, 20)} ${LF.fmt(c.n)} ${LF.RES[c.res].name}<small style="color:${ok ? 'var(--ink3)' : '#ff8a94'}">you have ${LF.fmt(have)}</small></div>
        <div class="acts"><button class="btn ${ok ? 'gold' : ''}" data-a="rbuy" ${ok ? '' : 'disabled'}>${n.kind === 'unlock' ? 'Unlock' : n.kind === 'fork' ? 'Research' : 'Research level ' + (lv + 1)}</button>${n.kind === 'stat' && maxTo > lv + 1 ? `<button class="btn" data-a="rmax">Max: to level ${maxTo}</button>` : ''}</div>
        ${ok ? '' : `<p class="note">Need more? Build Miners on the ${LF.RES[c.res].name} crystals${c.res === 'jade' ? '' : ` on layer ${c.res === 'cobalt' ? 2 : 3}`}. Every wave you clear earns some too.</p>`}`;
    }
    return `<div class="shh"><canvas id="rIcon"></canvas><div class="t"><span class="kick" style="color:${rt.color}">${rt.name} &middot; band ${n.band} ${band.name}</span><b>${n.name}</b></div><button class="ib" data-a="rclose" aria-label="Close">${LF.svg('close', '#fff', 18)}</button></div>${body}${acts}`;
  }
  RV.onClick = function (a, b) {
    if (a === 'rback') { closeNode(); LF.UI.showMenu(); return; }
    if (a === 'rclose') { closeNode(); return; }
    if (a === 'rtip') {
      const n = LF.research(b.dataset.id), p = nodePos(n), vw = window.innerWidth;
      RV.ox = vw / 2 - p.x * RV.k; RV.oy = RV.top + 60 - p.y * RV.k + 60; RV.anim = null; clamp();
      LF.Audio.play('ui'); openNode(n);
      return;
    }
    if (a === 'rroot') {
      const r = rootOf(b.dataset.r), vw = window.innerWidth;
      RV.anim = { t: 0, x0: RV.ox, x1: vw / 2 - r.x * RV.k };
      LF.Audio.play('ui');
      return;
    }
    const n = RV.sel && LF.research(RV.sel);
    if (!n) return;
    if (a === 'rbuy' || a === 'rmax') {
      let any = false;
      do { if (!LF.buyResearch(n.id)) break; any = true; } while (a === 'rmax' && LF.nodeLevel(n.id) < n.max);
      if (any) { LF.Audio.play('upgrade'); const p = nodePos(n); RV.pops.push({ x: p.x, y: p.y, t: 0, col: rootOf(n.root).color }); }
      else LF.Audio.play('deny');
      RV.updateRes(); openNode(n);
    } else if (a === 'rfork') {
      if (LF.setFork(n.id, b.dataset.o)) { LF.Audio.play('ui'); openNode(n); }
    }
  };
})(window.LF);
