/* Layerfall - the picture of the roots: a cut through the stone, layer under layer, with light running down the channels
   to the nodes. It has its own units; research.js decides which part of it the screen shows and what a tap opens. */
(function (LF) {
  'use strict';
  const A = LF.Art, Save = LF.Save, TAU = Math.PI * 2;
  const BY = [346, 346, 212, 120, 120, 120, 120].reduce((a, h) => a.concat(a[a.length - 1] + h), [172]); // where each band starts; the last one is where they end
  const W = 1440, CORE = { x: 720, y: 72 }, END = { x: 720, y: BY[7] + 64 }, GAP = 30, SIDE = 60, X0 = -SIDE - 90, X1 = W + SIDE + 90;
  const STONE = ['#2c3550', '#223a47', '#322a4b', '#1b2230', '#1a1e30', '#1d182e', '#251828'];
  const rootOf = (id) => LF.ROOTS.find((r) => r.id === id);
  const pos = new Map();
  for (const n of LF.RESEARCH) {
    const two = LF.RESEARCH.some((m) => m.root === n.root && m.band === n.band && m.row === 2);
    pos.set(n.id, { x: rootOf(n.root).x + n.dx * 1.09, y: BY[n.band - 1] + (two && n.row === 2 ? 232 : 92) });
  }
  const P = (LF.Roots = { W, H: BY[7] + 148, CORE, rootOf, pos: (n) => pos.get(n.id) });
  /* the tower whose kills count towards mastery, for the nodes that show it (Frost and Anchor never get a kill) */
  P.TOWER = { pulseDmg: 'pulse', sniper: 'sniper', mortar: 'mortar', arc: 'arc', flak: 'flak', drill: 'drill' };
  /* what stands on a node: the thing it builds a piece at a time (works.js), or the tower or ability it unlocks. A fork has two: you pick one */
  P.thing = function (n) {
    if (n.kind === 'unlock') { const [k, id] = n.unlock.split(':'); return k === 'tower' ? { type: id } : { prop: id }; }
    if (n.kind === 'fork') return { work: LF.nodeLevel(n.id) ? Save.data.forks[n.id] || n.options[0].id : n.options.map((q) => q.id) };
    return { work: n.id, max: n.max };
  };

  /* ---------- pictures ---------- */
  const imgs = new Map(), sprites = new Map();
  function img(name) { let m = imgs.get(name); if (!m) { m = new Image(); m.onload = () => sprites.clear(); m.src = LF.PICS[name] || ''; imgs.set(name, m); } return m.complete && m.naturalWidth ? m : null; }
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => sprites.clear());
  P.warm = () => { for (const k in LF.PICS) if (/^[trpc]_|^core$/.test(k)) img(k); };

  /* ---------- the stone ---------- */
  let strata = null, wires = null, deep = null, bed = null, bedKey = '', drawn = null, drawnKey = '';
  function face(c, pts, col) { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fillStyle = col; c.fill(); }
  const addPoly = (p, pts) => { pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); };
  /* each band is a board seen from the side: a row of blocks, a line of light, rough rock, and spikes hanging under it */
  function makeStone() {
    const r = LF.rng(20261224);
    strata = LF.BANDS.map((B, i) => {
      const y0 = BY[i], y1 = BY[i + 1] - GAP, base = STONE[i], S = { y0, y1, tris: [], tops: new Path2D(), fronts: [new Path2D(), new Path2D(), new Path2D()], rim: new Path2D(), hangA: new Path2D(), hangB: new Path2D(), gems: [] };
      const N = 6, sh = Array.from({ length: N }, () => new Path2D()), step = 76, rows = Math.max(1, Math.round((y1 - y0 - 24) / step)), cols = Math.ceil((X1 - X0) / step), g = [];
      for (let a = 0; a <= rows; a++) for (let b = 0; b <= cols; b++) g.push([X0 + b * step + (r() - 0.5) * 54, y0 + 24 + (a / rows) * (y1 - y0 - 24) + (a && a < rows ? (r() - 0.5) * 46 : 0)]);
      for (let a = 0; a < rows; a++) for (let b = 0; b < cols; b++) { const p = g[a * (cols + 1) + b], q = g[a * (cols + 1) + b + 1], s = g[(a + 1) * (cols + 1) + b], u = g[(a + 1) * (cols + 1) + b + 1]; (r() < 0.5 ? [[p, q, u], [p, u, s]] : [[p, q, s], [q, u, s]]).forEach((t) => addPoly(sh[Math.floor(r() * N)], t)); }
      S.tris = sh.map((p, k) => [p, A.shade(base, -0.34 + (k / (N - 1)) * 0.46)]);
      S.base = base;
      for (let x = X0; x < X1;) { const w = 58 + r() * 34, up = r() * 6, c = 4; const f = S.fronts[Math.floor(r() * 3)]; addPoly(f, [[x + c, y0 - up], [x + w - 3 - c, y0 - up], [x + w - 3, y0 - up + c], [x + w - 3, y0 + 22], [x, y0 + 22], [x, y0 - up + c]]); addPoly(S.tops, [[x + c, y0 - up], [x + w - 3 - c, y0 - up], [x + w - 4, y0 - up + 3.5], [x + 1, y0 - up + 3.5]]); x += w; }
      S.rim.moveTo(X0, y0 + 25); S.rim.lineTo(X1, y0 + 25);
      for (let x = X0; x < X1;) { const w = 16 + r() * 34, l = 5 + r() * r() * 34, m = x + w * (0.35 + r() * 0.3); addPoly(S.hangA, [[x, y1 - 1], [m, y1 - 1], [m, y1 + l]]); addPoly(S.hangB, [[m, y1 - 1], [x + w, y1 - 1], [m, y1 + l]]); x += w * (0.8 + r() * 0.5); }
      if (B.res) LF.ROOTS.concat({ x: -40 }).forEach((q) => { for (let k = 0; k < 2; k++) if (r() < 0.75) S.gems.push({ x: q.x + 95 + (r() - 0.5) * 70, s: 24 + r() * 26, f: r() < 0.5 ? -1 : 1 }); });
      return S;
    });
  }

  /* ---------- the channels ---------- */
  /* p: a path. seg: the same line as straight pieces: x, y, direction, length, how far along it starts, and how much
     further each end has to reach, per unit of width, so that two pieces meet in a sharp corner */
  function line(pts) {
    const p = new Path2D(), seg = []; let len = 0;
    pts.forEach((q, i) => {
      if (!i) { p.moveTo(q[0], q[1]); return; }
      const a = pts[i - 1], l = Math.hypot(q[0] - a[0], q[1] - a[1]); p.lineTo(q[0], q[1]); if (l < 0.01) return;
      const s = { x: a[0], y: a[1], c: (q[0] - a[0]) / l, s: (q[1] - a[1]) / l, l, at: len, e0: 0, e1: 0 }, o = seg[seg.length - 1];
      if (o) o.e1 = s.e0 = Math.min(1, Math.tan(Math.acos(Math.max(-1, Math.min(1, o.c * s.c + o.s * s.s))) / 2) / 2);
      seg.push(s); len += l;
    });
    return { p, len, seg };
  }
  /* down, slanting across, down again */
  const bent = (a, b, drop) => { if (Math.abs(a.x - b.x) < 1) return line([[a.x, a.y], [b.x, b.y]]); const dy = Math.abs(b.x - a.x) * 0.62, y = Math.min(b.y - dy, a.y + drop); return line([[a.x, a.y], [a.x, y], [b.x, y + dy], [b.x, b.y]]); };
  function makeWires() {
    wires = []; deep = { nodes: [], wires: [] };
    LF.ROOTS.forEach((r, i) => {
      const k = i - 3, first = LF.RESEARCH.filter((n) => n.root === r.id && !n.parents.length);
      for (const n of first) {
        const b = pos.get(n.id), s = Math.sign(k), xs = CORE.x + k * 10, lane = 160 - Math.abs(k) * 11; // the outer roots run on top, so none of them cross
        wires.push(Object.assign({ n, from: null, col: r.color }, k ? line([[CORE.x + k * 3, CORE.y + 14], [xs, Math.min(CORE.y + 48, lane - 8)], [xs, lane - 8], [xs + s * 8, lane], [b.x - s * 8, lane], [b.x, lane + 8], [b.x, b.y]]) : line([[xs, CORE.y + 14], [b.x, b.y]])));
      }
      for (const n of LF.RESEARCH) if (n.root === r.id) for (const id of n.parents) wires.push(Object.assign({ n, from: id, col: r.color }, bent(pos.get(id), pos.get(n.id), 62)));
      let prev = LF.RESEARCH.filter((n) => n.root === r.id).map((n) => pos.get(n.id)).sort((a, b) => b.y - a.y)[0];
      for (let b = 4; b <= 7; b++) { const q = { x: r.x + [-34, 30, -20, 12][b - 4] * (i % 2 ? -1 : 1), y: BY[b - 1] + 64, col: r.color, band: b, big: (b + i) % 3 === 0 }; deep.nodes.push(q); deep.wires.push(bent(prev, q, b === 4 ? 60 : 24)); prev = q; }
      deep.wires.push(bent(prev, { x: END.x + k * 7, y: END.y }, 24 + (3 - Math.abs(k)) * 9));
    });
  }

  /* ---------- cut gems ---------- */
  const reg = (n, r, rot) => Array.from({ length: n }, (_, i) => { const a = rot + (i * TAU) / n; return [Math.cos(a) * r, Math.sin(a) * r]; });
  /* seen from the top, with the light coming from the upper left */
  function gem(c, n, r, rot, col, table) {
    const o = reg(n, r, rot), q = reg(n, r * (table || 0.64), rot);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.cos(rot + ((i + 0.5) * TAU) / n + 2.2); face(c, [o[i], o[j], q[j], q[i]], A.shade(col, l > 0 ? l * 0.52 : l * 0.56)); }
    c.save(); c.beginPath(); q.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fillStyle = A.shade(col, -0.04); c.fill(); c.clip();
    face(c, [[-r, -r], [r * 0.25, -r], [-r * 0.55, r], [-r, r]], 'rgba(255,255,255,.17)'); face(c, [[r, r], [r * 0.1, r], [r * 0.62, -r], [r, -r]], 'rgba(0,0,0,.13)'); c.restore();
  }
  /* the edge of an octagon with radius R, looking out at angle a */
  const RIM = TAU / 16, edge = (a, R) => { const s = TAU / 8, q = ((((a - RIM) % s) + s) % s) - s / 2, d = (R * Math.cos(s / 2)) / Math.cos(q); return [Math.cos(a) * d, Math.sin(a) * d]; };
  /* one block per level round the outside; the ones you have are lit */
  function levels(c, n, lv, r0, r1, col, off) {
    const w = TAU / n, gap = Math.min(0.09, w * 0.22), s = TAU / 8;
    for (let i = 0; i < n; i++) {
      const a = -TAU / 4 + i * w + gap / 2, b = a + w - gap, as = [a]; for (let v = Math.ceil((a - RIM) / s) * s + RIM; v < b - 0.001; v += s) if (v > a + 0.001) as.push(v); as.push(b);
      face(c, as.map((q) => edge(q, r1)).concat(as.reverse().map((q) => edge(q, r0))), i < lv ? col : off);
    }
  }
  /* a slab for a tower or ability to stand on */
  function plinth(c, col, on, dark) {
    const w = 38, h = 21, y = 13, t = 10, top = dark ? '#2a2e38' : '#474e5e', P6 = [[-w, y], [-w / 2, y - h], [w / 2, y - h], [w, y], [w / 2, y + h], [-w / 2, y + h]], dn = (p) => [p[0], p[1] + t];
    c.fillStyle = 'rgba(0,0,0,.42)'; c.beginPath(); c.ellipse(0, y + t + 5, w + 5, h + 3, 0, 0, TAU); c.fill();
    face(c, [P6[0], P6[5], dn(P6[5]), dn(P6[0])], A.shade(top, -0.28)); face(c, [P6[5], P6[4], dn(P6[4]), dn(P6[5])], A.shade(top, -0.46)); face(c, [P6[4], P6[3], dn(P6[3]), dn(P6[4])], A.shade(top, -0.64));
    face(c, P6, top); face(c, [P6[0], P6[1], P6[2], [-w * 0.3, y + h]], 'rgba(255,255,255,.06)');
    c.beginPath(); c.moveTo(P6[0][0], P6[0][1] + 4); [P6[5], P6[4], P6[3]].forEach((p) => c.lineTo(p[0], p[1] + 4)); c.lineWidth = 3; c.lineJoin = 'miter'; c.strokeStyle = col; c.stroke();
    if (on) { c.beginPath(); P6.forEach((p, i) => (i ? c.lineTo(p[0] * 0.86, y + (p[1] - y) * 0.86) : c.moveTo(p[0] * 0.86, y + (p[1] - y) * 0.86))); c.closePath(); c.lineWidth = 1.6; c.strokeStyle = A.rgba(col, 0.75); c.stroke(); }
  }
  const PROP = { freeze: 'p_freeze', seal: 'p_seal', collapse: 'p_collapse' };
  /* a picture, or its shape in the dark when it isn't yours yet */
  function stand(c, name, w, y, q, veil) {
    const m = img(name); if (!m) return;
    const h = (w * m.naturalHeight) / m.naturalWidth, t = A.canvas(w * q, h * q), x = t.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(m, 0, 0, t.width, t.height);
    if (veil) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = veil; x.fillRect(0, 0, t.width, t.height); }
    c.drawImage(t, -w / 2, y - h, w, h);
  }
  const slant = (c, x, y, w, h, s, col) => face(c, [[x + s, y], [x + w, y], [x + w - s, y + h], [x, y + h]], col);
  const ink = (col) => { const c = LF.rgb(col); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 0.4 ? '#161006' : '#ffffff'; };

  /* one node with its price and name. q: pixels per unit; k: zoom, so the writing never gets too small.
     bare: only the writing, because a picture of the real thing goes under it. Without 3D it's a gem with a sign on it instead */
  function paintNode(c, n, st, lv, q, k, bare) {
    const col = rootOf(n.root).color, on = lv > 0, dark = st === 'locked', buy = st === 'avail' || st === 'done+', max = st === 'max', px = (s, m) => Math.max(s, m / k);
    if (bare) { /* see shot() */ }
    else if (n.kind === 'unlock') {
      const type = n.unlock.split(':')[1], tower = n.unlock.startsWith('tower:');
      plinth(c, dark ? '#4a5365' : on || buy ? col : A.mix(col, '#3a4150', 0.5), on, dark);
      stand(c, tower ? 't_' + type : PROP[type], tower ? 82 : 74, tower ? 30 : 28, q, dark ? 'rgba(12,15,21,.8)' : st === 'reach' ? 'rgba(20,24,32,.46)' : '');
    } else {
      const body = on ? col : buy ? A.mix(col, '#232833', 0.3) : dark ? A.mix(col, '#20242d', 0.88) : A.mix(col, '#262b36', 0.62), split = n.kind === 'fork', g = split ? 28 : 24;
      face(c, reg(8, 36, RIM).map((p) => [p[0], p[1] + 2.5]), 'rgba(0,0,0,.45)'); face(c, reg(8, 35, RIM), dark ? '#1b1f28' : '#0b0e13'); c.beginPath(); reg(8, 34.4, RIM).forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.lineWidth = 1.3; c.strokeStyle = max ? '#ffc52e' : dark ? '#2c323e' : 'rgba(255,255,255,.2)'; c.stroke();
      const gi = on || buy ? ink(body) : dark ? 'rgba(255,255,255,.24)' : 'rgba(255,255,255,.66)', shade = gi === '#ffffff' ? 'rgba(0,0,0,.34)' : 'rgba(255,255,255,.28)';
      const mark = (name, x, y, s, colr) => { for (const [dy, cc] of [[1.6, shade], [0, colr]]) { c.save(); c.translate(x, y + dy); c.scale(s, s); A.glyph(c, name, cc, dy ? 'rgba(0,0,0,0)' : body); c.restore(); } };
      if (!split) {
        if (n.max > 1) levels(c, n.max, lv, 27, 32, max ? '#ffc52e' : A.shade(col, 0.12), dark ? '#262b35' : '#303744');
        gem(c, 8, g, RIM, body); mark(n.glyph, 0, 0, g * 1.72, gi);
      } else {
        const pick = on ? n.options.findIndex((o) => o.id === Save.data.forks[n.id]) : -1;
        [0, 1].forEach((h) => { const cc = pick === h ? col : on ? A.mix(col, '#232833', 0.72) : body, s = h ? 1 : -1; c.save(); c.beginPath(); c.rect(h ? 1.8 : -40, -40, 38.2, 80); c.clip(); gem(c, 8, g + 3, RIM, cc, 0.7); c.restore(); mark(h ? 'blast' : n.glyph, s * 12.5, 0, g * 0.98, pick === h ? ink(col) : gi); });
      }
    }
    const low = bare ? 12 : 0, mx = !bare ? 46 : n.dx < 0 || /^(sniper|flak)$/.test(n.id) ? -53 : 53, tw = P.TOWER[n.id]; /* on the side where nothing sticks out */ if (tw && (on || n.id === 'pulseDmg')) { const tier = LF.masteryTier(Save.data.kills[tw]); for (let i = 0; i < 3; i++) { const y = 12 - i * 13; face(c, [[mx, y - 6.5], [mx + 6.5, y], [mx, y + 6.5], [mx - 6.5, y]], '#07090d'); face(c, [[mx, y - 4.6], [mx + 4.6, y], [mx, y + 4.6], [mx - 4.6, y]], i < tier ? '#ffc52e' : '#39414f'); } }
    // what the next step costs: gold when you can pay for it
    let y = bare ? 44 : 40;
    if (!max && !dark) {
      const cost = LF.researchCost(n, lv), txt = LF.fmt(cost.n), f = px(13, 11), h = f + 4.5, y0 = 25 + low, pic = img('r_' + cost.res); c.font = `700 ${f}px ${A.FONT_NUM}`; const w = c.measureText(txt).width + f + 15, x = -w / 2;
      slant(c, x - 1.5, y0 - 1.5, w + 3, h + 3, 6, '#07090d'); slant(c, x, y0, w, h, 5.5, buy ? '#ffc52e' : '#252b37'); if (buy) slant(c, x, y0, 14, h, 5.5, 'rgba(255,255,255,.4)');
      if (pic) { c.globalAlpha = buy ? 1 : 0.7; c.drawImage(pic, x + 7, y0 + (h - f - 2) / 2, f + 2, f + 2); c.globalAlpha = 1; }
      c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = buy ? '#1c1300' : '#aeb7c7'; c.fillText(txt, x + f + 10, y0 + h / 2 + f * 0.06); y = y0 + h + 3;
    }
    if (k > 0.56) {
      const f = px(13.5, 12), h = f + 2.5, rows = n.dx && n.name.includes(' ') ? n.name.split(' ') : [n.name]; c.font = `600 ${f}px ${A.FONT_NUM}`; const w = Math.max(...rows.map((q) => c.measureText(q).width)) + 14;
      slant(c, -w / 2, y, w, h * rows.length + 2, 4, 'rgba(7,9,13,.78)'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = bare && max && n.max > 1 ? '#ffd257' : on || buy ? '#ffffff' : dark ? '#7a8497' : '#c6cedb'; rows.forEach((q, i) => c.fillText(q, 0, y + 1 + h * (i + 0.5) + f * 0.05));
    }
  }
  const SW = 156, SH = 156, SX = 78, SY = 56; // room for a node, its price and its name
  function sprite(n, v, bare) {
    const st = LF.nodeState(n), lv = LF.nodeLevel(n.id), key = `${st}|${lv}|${Save.data.forks[n.id] || ''}|${v.ss.toFixed(3)}|${v.sk.toFixed(3)}|${bare}`;
    let s = sprites.get(n.id);
    if (!s || s.key !== key) { const q = Math.min(3.2, v.ss), c = A.canvas(SW * q, SH * q), x = c.getContext('2d'); x.scale(q, q); x.translate(SX, SY); paintNode(x, n, st, lv, q, v.sk, bare); s = { key, c, st, lv }; sprites.set(n.id, s); }
    return s;
  }

  /* ---------- the real thing on every node: a picture of it as it is now, taken by the stage in hero.js ---------- */
  const PW = 124, PH = 132, PX = 62, PY = 86, shots = new Map(); // how much room it gets, and where in that the middle of the stone is
  const ORDER = LF.RESEARCH.slice().sort((a, b) => { const p = pos.get(a.id), q = pos.get(b.id); return p.y * 2 + Math.abs(p.x - CORE.x) - q.y * 2 - Math.abs(q.x - CORE.x); }); // from the core outwards
  const lvOf = (n, v) => (v.built && v.built.id === n.id ? v.built.lv : LF.nodeLevel(n.id)); // while the pieces go on, as many as you have seen land
  function shot(n, v) {
    const lv = lvOf(n, v), st = LF.nodeState(n), q = Math.max(1, Math.min(3.2, v.ss)), s = shots.get(n.id), key = `${lv || st}|${Save.data.forks[n.id] || ''}`;
    if (s && s.key === key && s.q > q * 0.93 && s.q < q * 1.5 && (!s.rough || LF.Hero.on)) return false;
    const c = A.canvas(PW * q, PH * q), dark = !lv && st === 'locked', got = LF.Hero.photo(c, Object.assign({ color: rootOf(n.root).color, lv: dark ? n.max : lv, dark, ghost: lv || dark ? 0 : st === 'avail' ? 0.85 : 0.6 }, P.thing(n)), q, PX, PY);
    if (!got) return false;
    shots.set(n.id, { key, q, c, born: s ? s.born : v.t, lv, rough: got === 'rough' }); return true; // a rough one is taken again once the panel closes
  }
  /* a few at a time, the ones you can see first. The first time, each one arrives with a little hop.
     P.hold: so many frames without, so that the roots themselves are on the screen before the work begins */
  P.hold = 0;
  function snap(v, seen) {
    if (P.hold > 0) { P.hold--; P.moving = true; return; }
    let n = 0; const t0 = performance.now();
    for (const q of ORDER) if (seen(q) && shot(q, v) && (++n > 1 || performance.now() - t0 > 7)) break;
    if (!n) for (const q of ORDER) if (!seen(q) && shot(q, v)) { n++; break; } // the rest one by one
    P.moving = n > 0;
  }

  /* ---------- drawn once: the stone, the crystals in it, and every channel cut into it ---------- */
  function glow(c, x, y, r, col, a) { c.globalAlpha = a; c.drawImage(A.glowSprite(col), x - r, y - r, r * 2, r * 2); c.globalAlpha = 1; }
  const BQ = 1.3; // it is meant to be a little soft, so the nodes stand out in front
  function makeBed(open) {
    const c0 = A.canvas((W + SIDE * 2) * BQ, P.H * BQ), c = c0.getContext('2d'), x0 = -SIDE, w0 = W + SIDE * 2; c.scale(BQ, BQ); c.translate(SIDE, 0);
    c.fillStyle = '#06080c'; c.fillRect(x0, 0, w0, P.H); c.lineJoin = 'miter'; c.lineCap = 'butt';
    c.globalCompositeOperation = 'lighter'; glow(c, CORE.x, CORE.y, 420, '#5b48d8', 0.34); glow(c, CORE.x, CORE.y, 170, '#3ed3e2', 0.3);
    // from the deepest layer up, so the spikes hang over the one below
    for (let i = strata.length - 1; i >= 0; i--) {
      const S = strata[i], B = LF.BANDS[i];
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = A.shade(S.base, -0.12); c.fillRect(x0, S.y0 + 20, w0, S.y1 - S.y0 - 20);
      for (const [p, col] of S.tris) { c.fillStyle = col; c.fill(p); }
      const f = c.createLinearGradient(0, S.y0 + 20, 0, S.y1); f.addColorStop(0, 'rgba(0,0,0,.05)'); f.addColorStop(0.55, 'rgba(4,5,9,.24)'); f.addColorStop(1, 'rgba(4,5,9,.66)'); c.fillStyle = f; c.fillRect(x0, S.y0 + 20, w0, S.y1 - S.y0 - 20);
      c.fillStyle = A.shade(S.base, -0.52); c.fill(S.hangA); c.fillStyle = A.shade(S.base, -0.74); c.fill(S.hangB);
      c.fillStyle = '#0a0c11'; c.fillRect(x0, S.y0 + 14, w0, 13);
      const top = A.mix(S.base, '#6a7182', open[i] ? 0.34 : 0.1); S.fronts.forEach((p, q) => { c.fillStyle = A.shade(top, -0.1 + q * 0.09); c.fill(p); }); c.fillStyle = A.shade(top, open[i] ? 0.3 : 0.12); c.fill(S.tops);
      const gm = B.res && img('c_' + B.res); if (gm) for (const g of S.gems) { c.save(); c.translate(g.x, S.y0 + 2); c.scale(g.f, 1); if (open[i]) { c.globalCompositeOperation = 'lighter'; glow(c, 0, -g.s * 0.35, g.s * 1.5, LF.RES[B.res].color, 0.36); c.globalCompositeOperation = 'source-over'; } else c.globalAlpha = 0.34; c.drawImage(gm, -g.s / 2, -g.s * 0.86, g.s, (g.s * gm.naturalHeight) / gm.naturalWidth); c.restore(); }
      if (open[i]) { c.globalCompositeOperation = 'lighter'; c.strokeStyle = A.rgba(B.color, 0.05); for (const w of [7, 12, 18, 26]) { c.lineWidth = w; c.stroke(S.rim); } }
    }
    c.globalCompositeOperation = 'source-over';
    // the way down to roots nobody has reached yet
    c.lineWidth = 11; c.strokeStyle = 'rgba(6,8,12,.7)'; for (const w of deep.wires) c.stroke(w.p); c.lineWidth = 4; c.strokeStyle = '#2b303c'; for (const w of deep.wires) c.stroke(w.p);
    for (const n of deep.nodes) { c.save(); c.translate(n.x, n.y); face(c, reg(8, 27, RIM), '#0b0d12'); gem(c, n.big ? 6 : 8, n.big ? 23 : 20, n.big ? TAU / 12 : RIM, A.mix('#272c37', LF.BANDS[n.band - 1].color, 0.13)); c.restore(); }
    c.save(); c.translate(END.x, END.y); face(c, reg(6, 42, TAU / 12), '#0b0d12'); gem(c, 6, 36, TAU / 12, '#a83c69'); c.scale(52, 52); A.glyph(c, 'key', '#ffd9e6'); c.restore();
    // the channels: a pale lip on the lower side, then the dark cut
    c.lineWidth = 15; c.save(); c.translate(1.5, 1.5); c.strokeStyle = 'rgba(255,255,255,.07)'; for (const w of wires) c.stroke(w.p); c.restore(); c.strokeStyle = 'rgba(5,7,10,.86)'; for (const w of wires) c.stroke(w.p);
    return c0;
  }
  /* When something changes, only the change is painted into the stone: 0 a channel nobody can fill yet, 1 one you could
     fill next, 2 one full of light. The light is blurred by painting it small. */
  const LQ = 0.3, grade = (n) => (LF.nodeLevel(n.id) > 0 ? 2 : LF.nodeState(n) !== 'locked' ? 1 : 0);
  function paintChannels() {
    const c = bed.getContext('2d'), now = new Map(LF.RESEARCH.map((n) => [n.id, grade(n)])), fresh = LF.RESEARCH.filter((n) => now.get(n.id) !== drawn.get(n.id)), full = W + SIDE * 2;
    c.setTransform(BQ, 0, 0, BQ, SIDE * BQ, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.lineJoin = 'miter'; c.lineCap = 'butt';
    for (const g of [0, 1]) for (const w of wires) if (now.get(w.n.id) === g && drawn.get(w.n.id) !== g) { c.lineWidth = 4 + g; c.strokeStyle = A.mix(w.col, '#262b36', g ? 0.5 : 0.84); c.stroke(w.p); }
    const got = fresh.filter((n) => now.get(n.id) === 2);
    if (got.length) {
      const c0 = A.canvas(full * LQ, P.H * LQ), x = c0.getContext('2d'); x.scale(LQ, LQ); x.translate(SIDE, 0); x.globalCompositeOperation = 'lighter'; x.lineJoin = 'round';
      for (const n of got) {
        const p = pos.get(n.id), col = rootOf(n.root).color; x.strokeStyle = A.rgba(col, 0.045);
        for (const w of wires) if (w.n === n) for (const q of [16, 24, 33, 43, 54, 66]) { x.lineWidth = q; x.stroke(w.p); }
        glow(x, p.x, p.y, 118, col, 0.18);
      }
      c.globalCompositeOperation = 'lighter'; c.imageSmoothingQuality = 'high'; c.drawImage(c0, -SIDE, 0, full, P.H); c.globalCompositeOperation = 'source-over';
    }
    drawn = now;
  }
  const ready = () => ['core', 'c_jade', 'c_cobalt', 'c_amethyst'].every(img);
  /* have the stone ready before anyone asks for it */
  P.prepare = function () {
    if (!strata) { makeStone(); makeWires(); P.warm(); }
    const open = LF.BANDS.map((_, i) => LF.bandOpen(i + 1)), key = open.join();
    if (!ready() && !bed) return false;
    const have = LF.RESEARCH.map(grade).join(''), less = drawn && LF.RESEARCH.some((n) => grade(n) < drawn.get(n.id)); // less: progress was wiped
    if ((bedKey !== key || less) && ready()) { bed = makeBed(open); bedKey = key; drawn = new Map(); drawnKey = ''; }
    if (drawnKey !== have) { drawnKey = have; paintChannels(); }
    return true;
  };

  /* ---------- drawn every time ---------- */
  const toned = new Map(), tones = (h) => { let q = toned.get(h); if (!q) toned.set(h, (q = [A.shade(h, -0.3), h, A.shade(h, 0.6)])); return q; };
  /* v: { k, ox, oy, d (pixels per screen pixel), vw, vh, top, left, t, ss, sk (the size nodes are drawn at), sel, pops, still,
     built (a node whose pieces are going on: { id, lv }), hop (one that just got a piece: { id, t }) } */
  P.draw = function (c, v) {
    const { k, ox, oy, d, t } = v, vx0 = -ox / k, vx1 = (v.vw - ox) / k, vy0 = (v.top - 20 - oy) / k, vy1 = (v.vh - oy) / k, open = LF.BANDS.map((_, i) => LF.bandOpen(i + 1)), full = W + SIDE * 2;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.fillStyle = '#06080c'; c.fillRect(0, 0, Math.ceil(v.vw * d), Math.ceil(v.vh * d));
    if (!P.prepare()) return;
    c.setTransform(d * k, 0, 0, d * k, d * ox, d * oy); c.lineJoin = 'miter'; c.lineCap = 'butt'; c.imageSmoothingQuality = 'medium';
    // the stone, and its mirror image on either side of a wide screen
    const sheet = (im) => { c.drawImage(im, -SIDE, 0, full, P.H); for (const [on, x] of [[vx0 < -SIDE, -SIDE * 2], [vx1 > W + SIDE, (W + SIDE) * 2]]) if (on) { c.save(); c.translate(x, 0); c.scale(-1, 1); c.drawImage(im, -SIDE, 0, full, P.H); c.restore(); } };
    sheet(bed);
    for (let i = 0; i < strata.length; i++) { const y = strata[i].y0; if (y > vy1 || y + 30 < vy0) continue; c.fillStyle = A.mix('#0a0c11', LF.BANDS[i].color, open[i] ? 1 : 0.36); c.fillRect(vx0, y + 23.8, vx1 - vx0, 2.4); }
    // channels full of light, as plain rectangles: hundreds of those cost a phone less than one long line does
    const z = d * k, live = [];
    for (const w of wires) if (drawn.get(w.n.id) === 2) for (const s of w.seg) { const x = s.x + s.c * s.l, y = s.y + s.s * s.l; if (Math.max(s.x, x) > vx0 - 9 && Math.min(s.x, x) < vx1 + 9 && Math.max(s.y, y) > vy0 - 9 && Math.min(s.y, y) < vy1 + 9) live.push([s, tones(w.col)]); }
    const along = (s) => c.setTransform(z * s.c, z * s.s, -z * s.s, z * s.c, d * (ox + k * s.x), d * (oy + k * s.y));
    for (const q of [0, 1]) for (const [s, col] of live) { const h = q ? 5 : 8; along(s); c.fillStyle = col[q]; c.fillRect(-s.e0 * h, -h / 2, s.l + (s.e0 + s.e1) * h, h); }
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = v.still ? 0.35 : 0.9;
    for (const [s, col] of live) { // and the light running down them
      along(s); c.fillStyle = col[2]; if (v.still) { c.fillRect(0, -1.7, s.l, 3.4); continue; }
      for (let a = ((t * 52) % 90) + Math.floor((s.at - 90) / 90) * 90; a < s.at + s.l; a += 90) { const a0 = Math.max(0, a - s.at), a1 = Math.min(s.l, a + 16 - s.at); if (a1 > a0) c.fillRect(a0, -1.7, a1 - a0, 3.4); }
    }
    c.globalAlpha = 1; c.setTransform(z, 0, 0, z, d * ox, d * oy);
    for (const p of v.pops) if (p.wire && p.t >= 0) { const q = Math.min(1, p.t / 0.42), L = p.wire.len; c.lineWidth = 9; c.strokeStyle = A.shade(p.col, 0.5); c.setLineDash([60, L + 80]); c.lineDashOffset = 60 - (L + 60) * q; c.stroke(p.wire.p); c.setLineDash([]); }
    if (END.y - 130 < vy1) glow(c, END.x, END.y, 120, '#ff7aa8', 0.26 + (v.still ? 0 : 0.06 * Math.sin(t * 1.4)));
    c.globalCompositeOperation = 'source-over'; c.textAlign = 'left'; c.textBaseline = 'middle';
    if (END.y - 60 < vy1) { c.font = `700 ${Math.max(19, 15 / k)}px ${A.FONT_NUM}`; c.fillStyle = '#ffb3cd'; c.fillText('Root access', END.x + 56, END.y - 10); c.font = `400 ${Math.max(14, 12 / k)}px ${A.FONT_NUM}`; c.fillStyle = '#97a1b3'; c.fillText('Deeper roots come in a later update', END.x + 56, END.y + 13); }

    // where it all starts, and the name of each root
    const cr = img('core'), bob = v.still ? 0 : Math.sin(t * 1.5) * 2.5;
    if (cr && vy0 < 160) c.drawImage(cr, CORE.x - 66, CORE.y - 66 + bob, 132, 132);
    if (vy0 < BY[0] + 30) { c.font = `700 ${Math.max(16, 13 / k)}px ${A.FONT_NUM}`; for (const r of LF.ROOTS) { const b = pos.get(LF.RESEARCH.find((n) => n.root === r.id && !n.parents.length).id), w = c.measureText(r.name).width; slant(c, b.x + 11, BY[0] + 1, w + 18, 21, 5, 'rgba(7,9,13,.8)'); c.fillStyle = r.color; c.fillText(r.name, b.x + 20, BY[0] + 12.5); } }

    const real = LF.Hero.can(), seen = (n) => { const p = pos.get(n.id); return p.x > vx0 - 80 && p.x < vx1 + 80 && p.y > vy0 - 90 && p.y < vy1 + 68; };
    if (real) snap(v, seen); else P.moving = false;
    // the writing goes on after all the pictures, so the one below never covers a name
    const near = LF.RESEARCH.filter(seen), up = real ? 8 : 0;
    for (const n of near) {
      const p = pos.get(n.id), s = sprite(n, v, real), col = rootOf(n.root).color, sel = v.sel === n.id;
      if (sel || s.st === 'avail' || s.st === 'done+') { c.globalCompositeOperation = 'lighter'; glow(c, p.x, p.y - up, sel ? 96 : 66 + up, sel ? col : '#ffc52e', sel ? 0.6 : v.still ? 0.2 : 0.16 + 0.12 * Math.sin(t * 2.6 + p.x)); c.globalCompositeOperation = 'source-over'; }
      const ph = real && shots.get(n.id);
      if (ph) {
        const e = v.still ? 1 : (t - ph.born) / 0.42, hop = v.hop && v.hop.id === n.id && !v.still ? v.hop.t / 0.5 : 1; let sx = 1, sy = 1, base = 34;
        if (e < 1) { P.moving = true; const z = 1 - e; sx = sy = 1 + 2.4 * -z * z * z + 1.4 * z * z; c.globalAlpha = Math.min(1, e * 4); base = 6; }
        if (hop < 1) { const z = (1 - hop) * (1 - hop) * Math.cos(hop * 13); sx *= 1 + 0.15 * z; sy *= 1 - 0.2 * z; }
        c.drawImage(ph.c, p.x - PX * sx, p.y + base - (PY - 4 + base) * sy, PW * sx, PH * sy); c.globalAlpha = 1;
      }
    }
    for (const n of near) {
      const p = pos.get(n.id); c.drawImage(sprite(n, v, real).c, p.x - SX, p.y - SY, SW, SH);
      if (v.sel === n.id) { const q = 45 + up * 0.75 + (v.still ? 0 : Math.sin(t * 5) * 1.6), l = 13, py = p.y - up; c.lineWidth = 3; c.strokeStyle = '#ffffff'; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.beginPath(); c.moveTo(p.x + a * q, py + b * (q - l)); c.lineTo(p.x + a * q, py + b * q); c.lineTo(p.x + a * (q - l), py + b * q); c.stroke(); } }
    }
    // the moment you buy one
    c.globalCompositeOperation = 'lighter';
    for (const p of v.pops) {
      if (p.wire || p.t < 0) continue; const q = p.t / p.d; if (q >= 1) continue; const e = 1 - Math.pow(1 - q, 3);
      if (p.big) glow(c, p.x, p.y, 60 + 150 * e, p.col, 0.9 * (1 - q));
      c.beginPath(); reg(8, 34 + (p.big ? 74 : 30) * e, RIM).forEach((a, i) => (i ? c.lineTo(p.x + a[0], p.y + a[1]) : c.moveTo(p.x + a[0], p.y + a[1]))); c.closePath(); c.lineWidth = 6 * (1 - q) + 0.5; c.strokeStyle = A.rgba(A.shade(p.col, 0.3), 1 - q); c.stroke();
      if (p.big && !v.still) for (let i = 0; i < 18; i++) { const a = i * 2.399 + p.x, sp = 60 + ((i * 53) % 70), r0 = 26 + sp * e, r1 = r0 + 16 * (1 - q); c.beginPath(); c.moveTo(p.x + Math.cos(a) * r0, p.y + Math.sin(a) * r0 + 50 * q * q); c.lineTo(p.x + Math.cos(a) * r1, p.y + Math.sin(a) * r1 + 50 * q * q); c.lineWidth = 3.4 * (1 - q); c.strokeStyle = i % 3 ? A.shade(p.col, 0.45) : '#ffffff'; c.stroke(); }
    }
    c.globalCompositeOperation = 'source-over';

    // band names stay at the left edge of the screen
    c.setTransform(d, 0, 0, d, 0, 0); c.textAlign = 'left'; c.textBaseline = 'middle';
    LF.BANDS.forEach((B, i) => {
      const sy = BY[i] * k + oy, ey = (BY[i + 1] - GAP) * k + oy, h = 24, y = Math.max(v.top + 4, sy + 12 * k - h / 2); if (sy > v.vh || y > ey - h) return;
      const x0 = v.left || 0, sub = B.locked ? (i === 3 ? 'Later update' : '') : open[i] ? LF.RES[B.res].name : B.label.replace('Opens when you', '');
      c.font = `700 15px ${A.FONT_NUM}`; const w1 = c.measureText(B.name).width; c.font = `500 13px ${A.FONT_NUM}`; const w2 = sub ? c.measureText(sub).width + 26 : 0, w = 36 + w1 + w2 + 14;
      face(c, [[0, y], [x0 + w + 8, y], [x0 + w, y + h], [0, y + h]], '#090b10'); face(c, [[0, y], [x0 + 27, y], [x0 + 21, y + h], [0, y + h]], open[i] ? B.color : A.mix(B.color, '#20242d', 0.62));
      c.font = `700 16px ${A.FONT_NUM}`; c.fillStyle = open[i] ? '#10131a' : '#c6cedb'; c.fillText(i + 1, x0 + 7, y + h / 2 + 0.8); c.font = `700 15px ${A.FONT_NUM}`; c.fillStyle = open[i] ? '#ffffff' : '#97a1b3'; c.fillText(B.name, x0 + 34, y + h / 2 + 0.8);
      if (sub) { const rp = open[i] && img('r_' + B.res), x = x0 + 34 + w1 + 9; if (rp) c.drawImage(rp, x, y + 4, 16, 16); else { c.save(); c.translate(x + 8, y + h / 2); c.scale(24, 24); A.glyph(c, 'lock', '#97a1b3'); c.restore(); } c.font = `500 13px ${A.FONT_NUM}`; c.fillStyle = open[i] ? '#c6cedb' : '#97a1b3'; c.fillText(sub.trim().replace(/^c/, 'C'), x + 20, y + h / 2 + 0.8); }
    });
  };
  /* the channels that lead on from a node, for the light that runs down them when you buy it */
  P.wiresFrom = (id) => (wires || []).filter((w) => w.from === id);
})(window.LF);
