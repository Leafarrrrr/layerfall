/* Layerfall - the plain 2D board, for the few browsers without WebGL2 (main.js only loads it then).
   Each layer's static art is drawn once into a bitmap, then shown flat (in hand) or fanned into the stack
   with an affine transform per layer. Towers and enemies are pictures of the 3D models. It answers the same calls as render.js. */
(function (LF) {
  'use strict';
  const A = LF.Art, TAU = Math.PI * 2;
  const PHI = 0.96, TH = -0.6, STEP = 4.4, THICK = 0.42, LIP = 0.16;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const key = (x, y) => x + ',' + y;
  const pics = {}, pic = (n) => { let m = pics[n]; if (!m) { m = pics[n] = new Image(); m.src = LF.PICS[n]; } return m.complete && m.naturalWidth ? m : null; };

  class Renderer {
    constructor(cv) {
      this.cv = cv; this.ctx = cv.getContext('2d');
      this.dpr = 1; this.vw = 1; this.vh = 1;
      this.area = { x: 0, y: 0, w: 1, h: 1 }; this.fit = null;
      this.view = { t: 0, target: 0, hand: 0, sway: 0 };
      this.focus = { x: 0, y: 0, tx: 0, ty: 0 }; this.rig = new LF.Rig(this);
      this.fx = []; this.game = null; this.px = 0; this.time = 0; this.shake = 0;
      this.sel = null; this.preview = null; this.targeting = null;
      this.reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.shakeOn = true; this.step = STEP; this.dprCap = 2;
    }
    resize() {
      const dpr = Math.min(this.dprCap, window.devicePixelRatio || 1), w = window.innerWidth, h = window.innerHeight;
      this.dpr = dpr; this.vw = w; this.vh = h;
      this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
      this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
      this.makeBg();
      if (this.game) { this.computeFit(); this.rebuild(); }
    }
    /* the phone can't keep up: draw fewer pixels (main.js decides when) */
    ease() { const cur = Math.min(this.dprCap, window.devicePixelRatio || 1); if (cur <= 1) return false; this.dprCap = cur > 1.5 ? 1.5 : cur > 1.2 ? 1.2 : 1; this.resize(); return true; }
    setArea(r) {
      const a = this.area;
      if (Math.abs(a.x - r.x) + Math.abs(a.y - r.y) + Math.abs(a.w - r.w) + Math.abs(a.h - r.h) < 1) return;
      this.area = { x: r.x, y: r.y, w: Math.max(40, r.w), h: Math.max(40, r.h) };
      if (this.game) { this.computeFit(); this.rebuild(); }
    }
    setGame(g, keepView) {
      this.game = g; this.fx = [];
      if (!g) { this.base = null; this.px = 0; return; }
      if (!keepView) { this.view.hand = 0; this.view.t = this.view.target = 0; this.rig.clear(); }
      this.sel = null; this.preview = null; this.targeting = null;
      this.focus.x = this.focus.y = this.focus.tx = this.focus.ty = 0;
      this.px = 0;
      this.computeFit(); this.rebuild();
    }
    makeBg() {
      const w = this.cv.width, h = this.cv.height, c = A.canvas(w, h), x = c.getContext('2d');
      x.fillStyle = '#0a0c11'; x.fillRect(0, 0, w, h);
      const g = x.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.45, Math.max(w, h) * 0.75);
      g.addColorStop(0, '#151a25'); g.addColorStop(1, '#0a0c11');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      this.bg = c;
    }

    /* ---------- camera ---------- */
    rawCam(e, s, cx, cy, sway, ox = 0, oy = 0) {
      const g = this.game, phi = PHI * e, th = TH * e + (sway || 0), step = this.step * e;
      return { e, phi, th, step, s, cx, cy, tx: g.W / 2 + ox, ty: g.H / 2 + oy, tz: (-(g.nL - 1) * step) / 2, ct: Math.cos(th), st: Math.sin(th), cp: Math.cos(phi), sp: Math.sin(phi) };
    }
    computeFit() {
      const g = this.game, a = this.area;
      if (!g) return;
      const sFlat = Math.max(4, Math.min(a.w / g.W, a.h / g.H) * 0.985);
      const box = (n) => {
        const c = this.rawCam(1, 1, 0, 0, this.view.sway);
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        for (let li = 0; li < n; li++) for (const [x, y] of [[0, 0], [g.W, 0], [0, g.H], [g.W, g.H]]) for (const dz of [0, -THICK]) {
          const p = this.proj(c, x, y, li, dz);
          x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
        }
        return [x0, x1, y0, y1];
      };
      // a tall screen has room to spread the layers further apart, so they hide each other less
      this.step = STEP;
      if (g.nL > 1) {
        const [l, r, t, b] = box(1), s = (a.w * 0.95) / (r - l);
        this.step = Math.max(STEP, Math.min(8.4, ((a.h * 0.95) / s - (b - t)) / ((g.nL - 1) * Math.sin(PHI))));
      }
      const [x0, x1, y0, y1] = box(g.nL);
      const sStack = Math.min(a.w / (x1 - x0), a.h / (y1 - y0)) * 0.95;
      this.fit = { sFlat, cxF: a.x + a.w / 2, cyF: a.y + a.h / 2, sStack, cxS: a.x + a.w / 2 - ((x0 + x1) / 2) * sStack, cyS: a.y + a.h / 2 - ((y0 + y1) / 2) * sStack, stack: [x0, y0, x1, y1] };
      this.rig.fix();
    }
    cam() {
      const v = this.view, f = this.fit;
      const e = this.reduced ? (v.t >= 0.5 ? 1 : 0) : ease(v.t);
      const [F, K] = this.rig.at, [mx, my] = this.rig.mid(), mix = (a, b) => a + (b - a) * e, s = mix(f.sFlat * F.k, f.sStack * K.k);
      const cx = mix(f.cxF, mx + (f.cxS - mx - K.x * f.sStack) * K.k) + this.focus.x * (1 - e), cy = mix(f.cyF, my + (f.cyS - my - K.y * f.sStack) * K.k) + this.focus.y * (1 - e);
      return this.rawCam(e, s, cx, cy, v.sway * e, F.x * (1 - e), F.y * (1 - e));
    }
    /* for the rig: the tile under a point on the screen, and the edges of what there is to look at */
    under(q, sx, sy) { const f = this.fit, g = this.game, s = f.sFlat * q.k; return { x: (sx - f.cxF) / s + g.W / 2 + q.x, y: (sy - f.cyF) / s + g.H / 2 + q.y }; }
    room(m) { const g = this.game; return m ? this.fit.stack : [0.5, 0.5, g.W - 0.5, g.H - 0.5]; }
    proj(c, x, y, zl, dz) {
      const X = x - c.tx, Y = y - c.ty, z = -zl * c.step + (dz || 0);
      const xr = X * c.ct - Y * c.st, yr = X * c.st + Y * c.ct;
      return [c.cx + c.s * xr, c.cy + c.s * (yr * c.cp - (z - c.tz) * c.sp)];
    }
    mat(c, zl, dz) {
      const z = -zl * c.step + (dz || 0), s = c.s;
      const a = s * c.ct, b = s * c.cp * c.st, cc = -s * c.st, d = s * c.cp * c.ct;
      return [a, b, cc, d, c.cx - (a * c.tx + cc * c.ty), c.cy - (b * c.tx + d * c.ty) - s * c.sp * (z - c.tz)];
    }
    unproject(c, zl, sx, sy) {
      const [a, b, cc, d, e0, f0] = this.mat(c, zl), det = a * d - b * cc, dx = sx - e0, dy = sy - f0;
      return { x: (d * dx - cc * dy) / det, y: (-b * dx + a * dy) / det };
    }
    setT(M, k) { const d = this.dpr; k = k || 1; this.ctx.setTransform(d * M[0] * k, d * M[1] * k, d * M[2] * k, d * M[3] * k, d * M[4], d * M[5]); }
    setAt(M, x, y) { const d = this.dpr; this.ctx.setTransform(d * M[0], d * M[1], d * M[2], d * M[3], d * (M[0] * x + M[2] * y + M[4]), d * (M[1] * x + M[3] * y + M[5])); }
    screen() { this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); }

    /* ---------- picking ---------- */
    pick(sx, sy) {
      const g = this.game;
      if (!g || !this.fit) return null;
      const c = this.cam();
      if (this.view.t < 0.5) {
        const h = this.view.hand, p = this.unproject(c, h, sx, sy);
        return { layer: h, x: Math.floor(p.x), y: Math.floor(p.y), fx: p.x, fy: p.y, flat: true };
      }
      for (let li = 0; li < g.nL; li++) {
        const p = this.unproject(c, li, sx, sy), x = Math.floor(p.x), y = Math.floor(p.y);
        if (g.layers[li].cells.has(key(x, y))) return { layer: li, x, y, fx: p.x, fy: p.y, stack: true };
      }
      return null;
    }
    tileScreen(li, x, y) { const c = this.cam(); return this.proj(c, x + 0.5, y + 0.5, li); }
    tileSize() { return this.cam().s; }
    /* the part of the screen a layer's board takes up when you look straight at it: [left, top, right, bottom] */
    edges(li) { const r = [1e9, 1e9, -1e9, -1e9], s = (this.fit.sFlat * this.rig.to[0].k) / 2; for (const c of this.game.layers[li].cells.values()) { const p = this.spot(li, c.x, c.y); r[0] = Math.min(r[0], p[0] - s); r[1] = Math.min(r[1], p[1] - s); r[2] = Math.max(r[2], p[0] + s); r[3] = Math.max(r[3], p[1] + s); } return r; }
    /* has the camera stopped? */
    still() { const f = this.focus, v = this.view; return v.t === v.target && Math.hypot(f.x - f.tx, f.y - f.ty) < 1 && this.rig.still(); }
    /* where a tile sits when you look straight at its layer, before the board slides out of a sheet's way */
    spot(li, x, y) { const f = this.fit, g = this.game, q = this.rig.to[0], s = f.sFlat * q.k; return [f.cxF + (x + 0.5 - g.W / 2 - q.x) * s, f.cyF + (y + 0.5 - g.H / 2 - q.y) * s]; }

    /* ---------- static art ---------- */
    /* how many pixels a tile is drawn with */
    fine() { return Math.max(16, Math.min(120, Math.round(this.fit.sFlat * this.rig.to[0].k * this.dpr))); }
    rebuild() {
      const g = this.game;
      if (!g || !this.fit) return;
      const px = this.fine();
      if (px === this.px && this.base && this.base.g === g) return;
      this.px = px;
      this.base = g.layers.map((L) => this.drawLayerArt(L)); this.base.g = g;
      this.spx = Math.max(8, Math.round(px / 2));
      this.sil = g.layers.map((L) => this.drawSilhouette(L, '#191b21', this.spx));
      this.rim = g.layers.map((L) => this.drawSilhouette(L, A.mix(L.color, '#191b21', 0.35), this.spx));
      this.tBase = {}; this.tGlyph = {};
      for (const t in LF.TOWERS) { this.tBase[t] = A.towerBase(t, px); this.tGlyph[t] = A.towerGlyph(t, px); }
      this.eSprite = {};
      for (const t in LF.ENEMIES) this.eSprite[t] = A.enemySprite(t, Math.max(6, 2 * LF.ENEMIES[t].r * px));
    }
    drawSilhouette(L, color, px) {
      const c = A.canvas(L.W * px, L.H * px), x = c.getContext('2d');
      x.fillStyle = color;
      for (const cell of L.cells.values()) x.fillRect(cell.x * px - 0.5, cell.y * px - 0.5, px + 1, px + 1);
      return c;
    }
    drawLayerArt(L) {
      const g = this.game, px = this.px, c = A.canvas(L.W * px, L.H * px), x = c.getContext('2d');
      x.scale(px, px);
      const tint = (col, k) => A.mix(col, LF.LAYER_TINTS[L.i], k); // each layer carries a little of its own colour
      const kind = LF.stageOf(g.map).look, look = kind === 'slate' ? null : LF.LOOKS[kind], r0 = LF.rng(71 + L.i * 97); // stages 3 and up are cut from their own stone
      const isRoad = (cx, cy) => { const k = L.cells.get(key(cx, cy)); return k && k.kind !== 'plat' && k.kind !== 'dep'; };
      for (const cell of L.cells.values()) { x.fillStyle = look && look.seam ? A.mix(look.floor, '#17191f', 0.3) : tint(look ? look.floor : '#17191f', 0.05); x.fillRect(cell.x - 0.01, cell.y - 0.01, 1.02, 1.02); }
      for (const cell of L.cells.values()) {
        const cx = cell.x, cy = cell.y;
        if (cell.kind === 'plat' && look) this.drawStone(x, cx, cy, tint(look.stone[Math.floor(r0() * 4)], 0.07), look, r0);
        else if (cell.kind === 'plat') {
          x.beginPath(); A.rr(x, cx + 0.06, cy + 0.06, 0.88, 0.88, 0.1);
          const gr = x.createLinearGradient(cx, cy, cx + 1, cy + 1);
          gr.addColorStop(0, tint('#414653', 0.12)); gr.addColorStop(0.5, tint('#2f333d', 0.09)); gr.addColorStop(1, tint('#22252d', 0.06));
          x.fillStyle = gr; x.fill();
          x.beginPath(); A.rr(x, cx + 0.22, cy + 0.22, 0.56, 0.56, 0.07); x.lineWidth = 0.03; x.strokeStyle = 'rgba(0,0,0,0.18)'; x.stroke();
        } else if (cell.kind === 'dep') {
          x.beginPath(); A.rr(x, cx + 0.06, cy + 0.06, 0.88, 0.88, 0.1); x.fillStyle = '#1e2127'; x.fill();
          const col = LF.RES[cell.res].color, r = LF.rng(cx * 31 + cy * 17 + L.i);
          const pts = [[-0.18, -0.15, 0.15], [0.15, -0.19, 0.12], [0.19, 0.14, 0.14], [-0.14, 0.18, 0.12], [0.0, 0.0, 0.11]];
          for (const [dx, dy, s] of pts) {
            const ox = cx + 0.5 + dx, oy = cy + 0.5 + dy, rot = r() * 1;
            x.save(); x.translate(ox, oy);
            x.beginPath(); A.poly(x, 6, s, rot); x.fillStyle = A.shade(col, -0.45); x.fill();
            x.beginPath(); A.poly(x, 6, s * 0.78, rot); x.fillStyle = col; x.fill();
            x.beginPath(); A.poly(x, 6, s * 0.35, rot); x.fillStyle = 'rgba(255,255,255,0.45)'; x.fill();
            x.restore();
          }
        } else {
          x.fillStyle = look ? A.shade(look.road[L.i], -0.38) : tint('#3a3e49', 0.13); x.fillRect(cx - 0.005, cy - 0.005, 1.01, 1.01);
          x.fillStyle = tint('#2a2d35', 0.42);
          if (!isRoad(cx, cy - 1)) x.fillRect(cx, cy, 1, 0.055);
          if (!isRoad(cx + 1, cy)) x.fillRect(cx + 0.945, cy, 0.055, 1);
          if (!isRoad(cx, cy + 1)) x.fillRect(cx, cy + 0.945, 1, 0.055);
          if (!isRoad(cx - 1, cy)) x.fillRect(cx, cy, 0.055, 1);
        }
      }
      // direction dots
      x.fillStyle = tint('#656b7a', look ? 0.75 : 0.5);
      for (const p of L.paths) {
        for (let d = 0.75; d < p.len - 0.4; d += 0.5) {
          const [qx, qy] = LF.posAt(p, d);
          x.beginPath(); x.arc(qx, qy, 0.045, 0, TAU); x.fill();
        }
      }
      // markers
      for (const cell of L.cells.values()) {
        const ox = cell.x + 0.5, oy = cell.y + 0.5;
        if (cell.kind === 'spawn') {
          x.lineWidth = 0.055; x.lineCap = 'round';
          for (let k = 0; k < 3; k++) {
            x.beginPath();
            for (let t = 0; t <= 1; t += 0.05) { const a = k * (TAU / 3) + t * 4.2, rr = 0.05 + t * 0.33; const qx = ox + Math.cos(a) * rr, qy = oy + Math.sin(a) * rr; t ? x.lineTo(qx, qy) : x.moveTo(qx, qy); }
            x.strokeStyle = '#1b1d23'; x.stroke();
          }
          x.beginPath(); x.arc(ox, oy, 0.42, 0, TAU); x.strokeStyle = 'rgba(255,90,110,0.55)'; x.lineWidth = 0.035; x.stroke();
        } else if (cell.kind === 'via' || cell.kind === 'lift') {
          const up = cell.kind === 'lift', col = LF.LAYER_COLORS[L.i + (up ? -1 : 1)] || '#fff';
          const gr = x.createRadialGradient(ox, oy, 0.02, ox, oy, 0.42);
          gr.addColorStop(0, A.rgba(col, 0.85)); gr.addColorStop(0.45, A.rgba(col, 0.22)); gr.addColorStop(0.8, '#05060a'); gr.addColorStop(1, '#05060a');
          x.beginPath(); x.arc(ox, oy, 0.42, 0, TAU); x.fillStyle = gr; x.fill();
          x.lineWidth = 0.05; x.strokeStyle = col; x.stroke();
          x.fillStyle = A.rgba(col, 0.9);
          for (let i = 0; i < 4; i++) { x.save(); x.translate(ox, oy); x.rotate((i * TAU) / 4 + Math.PI / 4); x.beginPath(); x.moveTo(0.47, -0.07); x.lineTo(0.4, 0); x.lineTo(0.47, 0.07); x.lineTo(0.51, 0.07); x.lineTo(0.44, 0); x.lineTo(0.51, -0.07); x.closePath(); x.fill(); x.restore(); }
          if (up) this.chevrons(x, ox, oy, '#ffffff');
        } else if (cell.kind === 'arrive') {
          const col = LF.LAYER_COLORS[L.i + (cell.rise ? 1 : -1)] || '#fff';
          x.setLineDash([0.08, 0.06]); x.lineWidth = 0.045; x.strokeStyle = A.rgba(col, 0.85);
          x.beginPath(); x.arc(ox, oy, 0.38, 0, TAU); x.stroke(); x.setLineDash([]);
          x.beginPath(); x.arc(ox, oy, 0.2, 0, TAU); x.fillStyle = A.rgba(col, 0.2); x.fill();
          if (cell.rise) this.chevrons(x, ox, oy, col);
        } else if (cell.kind === 'core') {
          x.save(); x.translate(ox, oy);
          x.beginPath(); A.poly(x, 6, 0.46, Math.PI / 6); x.fillStyle = '#2a1f45'; x.fill(); x.lineWidth = 0.06; x.strokeStyle = '#a66bff'; x.stroke();
          x.beginPath(); A.poly(x, 6, 0.3, Math.PI / 6); x.fillStyle = '#35c6d6'; x.fill();
          x.beginPath(); A.poly(x, 6, 0.14, Math.PI / 6); x.fillStyle = '#e9fdff'; x.fill();
          x.restore();
        }
      }
      return c;
    }

    /* a slab of the later stages' stone: four facets, and what runs through it */
    drawStone(x, cx, cy, col, look, r) {
      const a = 0.05, b = 0.95, q = 0.2, tri = (pts, c) => { x.beginPath(); pts.forEach(([u, v], i) => (i ? x.lineTo(cx + u, cy + v) : x.moveTo(cx + u, cy + v))); x.closePath(); x.fillStyle = c; x.fill(); };
      const c0 = A.mix(col, '#ffffff', 0.07);
      tri([[a, a], [b, a], [b, b], [a, b]], c0);
      tri([[a, a], [b, a], [1 - q, q], [q, q]], A.mix(c0, '#ffffff', 0.2)); tri([[a, a], [q, q], [q, 1 - q], [a, b]], A.mix(c0, '#ffffff', 0.1));
      tri([[b, a], [b, b], [1 - q, 1 - q], [1 - q, q]], A.shade(c0, -0.22)); tri([[a, b], [q, 1 - q], [1 - q, 1 - q], [b, b]], A.shade(c0, -0.36));
      const line = (pts, w, c) => { x.beginPath(); pts.forEach(([u, v], i) => (i ? x.lineTo(cx + u, cy + v) : x.moveTo(cx + u, cy + v))); x.lineWidth = w; x.strokeStyle = c; x.lineJoin = 'round'; x.stroke(); };
      if (look.inlay === 'bus' && r() < 0.34) { const flip = r() < 0.5; for (const o of [-0.09, 0, 0.09]) line(flip ? [[0.24, 0.5 + o], [0.76, 0.5 + o]] : [[0.5 + o, 0.24], [0.5 + o, 0.76]], 0.028, '#ffc65a'); for (const e of [0.24, 0.76]) { x.fillStyle = '#ffdc96'; x.fillRect(cx + (flip ? e - 0.05 : 0.37), cy + (flip ? 0.37 : e - 0.05), flip ? 0.1 : 0.26, flip ? 0.26 : 0.1); } }
      else if (look.inlay === 'veins' && r() < 0.32) { const k = () => 0.18 + r() * 0.64; line([[0.05, k()], [0.32, k()], [0.62, k()], [0.95, k()]], 0.04, '#e9b658'); }
    }
    /* two arrowheads pointing up: this way leads to the layer above */
    chevrons(x, ox, oy, col) { x.lineWidth = 0.075; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = col; for (const d of [-0.08, 0.1]) { x.beginPath(); x.moveTo(ox - 0.14, oy + d + 0.07); x.lineTo(ox, oy + d - 0.07); x.lineTo(ox + 0.14, oy + d + 0.07); x.stroke(); } x.lineCap = 'butt'; }

    /* ---------- fx from game events ---------- */
    addFx(o) { if (this.fx.length > 450) this.fx.splice(0, 50); o.t = 0; this.fx.push(o); }
    consume(events) {
      const g = this.game;
      for (const v of events) {
        switch (v.e) {
          case 'shot': {
            const col = v.t.type === 'sniper' ? '#9cc4ff' : v.t.type === 'flak' ? '#c9a6ff' : '#e8eef8';
            this.addFx({ k: 'tracer', layer: v.layer, tl: v.tl, x0: v.x0, y0: v.y0, x1: v.x1, y1: v.y1, col, dur: v.t.type === 'sniper' ? 0.16 : 0.08, w: v.t.type === 'sniper' ? 2.2 : 1.4 });
            this.addFx({ k: 'spark', layer: v.tl, x: v.x1, y: v.y1, col: v.crit ? '#ffd23f' : col, r: v.crit ? 0.6 : 0.25, dur: 0.14 });
            if (v.crit) this.addFx({ k: 'text', layer: v.tl, x: v.x1, y: v.y1, s: 'CRIT', col: '#ffd23f', dur: 0.7 });
            break;
          }
          case 'arc': {
            const r = LF.rng((Math.random() * 1e9) | 0), pts = [[v.t.x + 0.5, v.t.y + 0.5], ...v.pts], path = [];
            for (let i = 0; i < pts.length - 1; i++) {
              const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], n = 6, dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
              for (let k = 0; k < n; k++) { const t = k / n, j = (r() - 0.5) * l * 0.25 * Math.sin(t * Math.PI); path.push([x0 + dx * t - (dy / l) * j, y0 + dy * t + (dx / l) * j]); }
            }
            path.push(pts[pts.length - 1]);
            this.addFx({ k: 'bolt', layer: v.layer, from: v.t.layer, path, dur: 0.14 });
            break;
          }
          case 'drill': this.addFx({ k: 'drill', layer: v.t.layer, x: v.t.x + 0.5, y: v.t.y + 0.5, pts: v.pts, dur: 0.18 }); break;
          case 'boom': this.addFx({ k: 'boom', layer: v.layer, x: v.x, y: v.y, r: v.r, col: v.kind === 'strike' ? '#ff8a3d' : '#ff9a3d', dur: v.kind === 'strike' ? 0.5 : 0.35, big: v.kind === 'strike' }); if (v.kind === 'strike' && this.shakeOn) this.shake = Math.min(1, this.shake + 0.35); break;
          case 'kill': {
            const col = LF.ENEMIES[v.type].color, parts = [];
            for (let i = 0; i < (v.boss ? 14 : 5); i++) { const a = Math.random() * TAU, s = 0.6 + Math.random() * 1.2; parts.push([Math.cos(a) * s, Math.sin(a) * s]); }
            this.addFx({ k: 'kill', layer: v.layer, x: v.x, y: v.y, col, parts, dur: v.boss ? 0.8 : 0.4, big: v.boss });
            for (const [x, y, li] of v.also || []) this.addFx({ k: 'kill', layer: li, x, y, col, parts, dur: v.boss ? 0.8 : 0.4, big: v.boss }); // its other bodies go with it
            if (v.boss) { this.addFx({ k: 'text', layer: v.layer, x: v.x, y: v.y, s: '+' + v.coins, col: '#ffc94a', dur: 1.1 }); if (this.shakeOn) this.shake = Math.min(1, this.shake + 0.5); }
            break;
          }
          case 'pulse': this.addFx({ k: 'ring', layer: v.t.layer, x: v.t.x + 0.5, y: v.t.y + 0.5, r0: 0.3, r1: v.t.s.range, col: v.t.type === 'frost' ? '#7fe3ff' : '#4fd0f0', dur: 0.6 }); break;
          case 'fall': this.addFx({ k: 'ring', layer: v.layer, x: v.x, y: v.y, r0: 0.5, r1: 0.1, col: LF.LAYER_COLORS[v.to] || '#fff', dur: 0.4 }); break;
          case 'land': this.addFx({ k: 'ring', layer: v.layer, x: v.x, y: v.y, r0: 0.1, r1: 0.6, col: LF.LAYER_COLORS[v.layer + (v.up ? 1 : -1)] || '#fff', dur: 0.4 }); break;
          case 'jam':
            if (v.boss) this.addFx({ k: 'ring', layer: v.layer, x: v.x, y: v.y, r0: 0.4, r1: v.r, col: '#ffa51f', dur: 0.5, w: 0.14 });
            for (const t of v.ts) this.addFx({ k: 'bolt', layer: v.layer, from: v.layer, path: [[v.x, v.y], [(v.x + t.x + 0.5) / 2 + 0.16, (v.y + t.y + 0.5) / 2 - 0.12], [t.x + 0.5, t.y + 0.5]], col: v.boss ? '#ffa51f' : '#d35cff', dur: 0.3 });
            break;
          case 'plate': this.addFx({ k: 'kill', layer: v.layer, x: v.x, y: v.y, col: '#f3e7c4', parts: Array.from({ length: Math.min(5, v.n) }, () => { const a = Math.random() * TAU; return [Math.cos(a), Math.sin(a)]; }), dur: 0.35 }); break;
          case 'crack': this.addFx({ k: 'boom', layer: v.layer, x: v.x, y: v.y, r: LF.ENEMIES.firmwall.cover, col: '#5cc4ff', dur: 0.5 }); if (this.shakeOn) this.shake = Math.min(1, this.shake + 0.35); break;
          case 'shell': this.addFx({ k: 'ring', layer: v.layer, x: v.x, y: v.y, r0: 0.3, r1: LF.ENEMIES.firmwall.cover, col: '#5cc4ff', dur: 0.45, w: 0.12 }); break;
          case 'jump':
            for (const [li, x, y] of [[v.layer, v.x, v.y], [v.to, v.x1, v.y1]]) this.addFx({ k: 'ring', layer: li, x, y, r0: 0.4, r1: 2.2, col: LF.ENEMIES.eigen.color, dur: 0.6, w: 0.12 });
            this.addFx({ k: 'text', layer: v.layer, x: v.x, y: v.y, s: (v.to > v.layer ? '\u25BC' : '\u25B2') + (v.to + 1), col: LF.LAYER_COLORS[v.to], dur: 1.6 }); break;
          case 'gate': this.addFx({ k: 'ring', layer: v.layer, x: v.x, y: v.y, r0: v.open ? 0.4 : 0.85, r1: v.open ? 0.9 : 0.42, col: v.open ? LF.LAYER_COLORS[v.to] || '#fff' : '#ff6a1c', dur: 0.34 }); break;
          case 'heal': this.addFx({ k: 'ring', layer: v.layer, x: v.x, y: v.y, r0: 0.2, r1: 1.6, col: '#4fd66a', dur: 0.5 }); break;
          case 'leak': this.addFx({ k: 'flash', layer: v.layer, x: v.x, y: v.y, dur: 0.5 }); if (this.shakeOn) this.shake = Math.min(1, this.shake + (v.boss ? 0.6 : 0.25)); break;
          case 'build': case 'upgrade': this.addFx({ k: 'ring', layer: v.t.layer, x: v.t.x + 0.5, y: v.t.y + 0.5, r0: 0.3, r1: 0.75, col: '#ffffff', dur: 0.35 }); break;
          case 'ability':
            if (v.name === 'strike') this.addFx({ k: 'mark', layer: v.o.layer, x: v.o.x, y: v.o.y, r: 1.5, dur: 0.38 });
            if (v.name === 'freeze') this.addFx({ k: 'tint', layer: v.o.layer, col: '#7fe3ff', dur: 0.7 });
            if (v.name === 'collapse') this.addFx({ k: 'tint', layer: -1, col: '#b67dff', dur: 0.9 });
            break;
          default: break;
        }
      }
    }

    /* ---------- frame ---------- */
    frame(dt) {
      const ctx = this.ctx, v = this.view;
      this.time += dt;
      if (v.t !== v.target) {
        const dur = v.target > v.t ? 0.38 : 0.26;
        v.t = v.target > v.t ? Math.min(v.target, v.t + dt / dur) : Math.max(v.target, v.t - dt / dur);
      }
      const k = Math.min(1, dt * 9);
      this.focus.x += (this.focus.tx - this.focus.x) * k; this.focus.y += (this.focus.ty - this.focus.y) * k; this.rig.tick(dt);
      if (this.px && this.fit && this.rig.still() && Math.abs(this.fine() / this.px - 1) > 0.15) this.rebuild(); // sharp again once a zoom has settled
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      if (this.bg) ctx.drawImage(this.bg, 0, 0); else { ctx.fillStyle = '#0a0c11'; ctx.fillRect(0, 0, this.cv.width, this.cv.height); }
      const g = this.game;
      if (!g || !this.fit || !this.base) return;
      for (const f of this.fx) f.t += dt;
      if (this.fx.length && this.fx[0].t >= 0) this.fx = this.fx.filter((f) => f.t < f.dur);
      const c = this.cam();
      if (this.shake > 0) {
        this.shake = Math.max(0, this.shake - dt * 1.4);
        const tr = this.shake * this.shake * 7;
        c.cx += (Math.random() * 2 - 1) * tr; c.cy += (Math.random() * 2 - 1) * tr;
      }
      this.c = c;
      if (c.e < 0.002) this.drawFlat(c); else this.drawStack(c);
      this.drawOverlays(c);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    /* the slab's edge: a lip below the flat board that grows into real thickness as the stack fans out */
    drawEdge(c, li, e) {
      const lip = li === this.view.hand ? LIP * (1 - e) * c.s : 0;
      for (let k = 3; k >= 1; k--) {
        const M = this.mat(c, li, (-THICK * e * k) / 3);
        M[5] += (lip * k) / 3;
        this.drawBitmap(k === 3 ? this.rim[li] : this.sil[li], M, this.spx);
      }
    }
    drawBitmap(img, M, px) { this.setT(M, 1 / (px || this.px)); this.ctx.drawImage(img, 0, 0); }
    drawFlat(c) {
      const g = this.game, h = this.view.hand, ctx = this.ctx, f = this.fit;
      this.glow(f.cxF, f.cyF, f.sFlat * 9.5, LF.LAYER_TINTS[h], 0.16); // a little of the layer's light behind the board
      if (h + 1 < g.nL) { ctx.globalAlpha = 0.14; this.drawBitmap(this.base[h + 1], this.mat(c, h + 1)); ctx.globalAlpha = 1; }
      this.drawEdge(c, h, 0);
      this.drawBitmap(this.base[h], this.mat(c, h));
      this.drawDynamic(c, h, 1, true);
    }
    drawStack(c) {
      const g = this.game, ctx = this.ctx, h = this.view.hand;
      for (let li = g.nL - 1; li >= 0; li--) {
        const alpha = li === h ? 1 : Math.min(1, c.e * 1.7);
        if (alpha <= 0.01) continue;
        ctx.globalAlpha = alpha;
        this.drawEdge(c, li, c.e);
        this.drawBitmap(this.base[li], this.mat(c, li));
        ctx.globalAlpha = 1;
        this.drawDynamic(c, li, alpha, false);
        if (li > 0) this.drawBetween(c, li - 1, Math.min(1, c.e * 1.7));
      }
    }
    glow(x, y, r, col, a) {
      const ctx = this.ctx;
      this.screen(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.max(0, Math.min(1, a));
      ctx.drawImage(A.glowSprite(col), x - r, y - r, r * 2, r * 2);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    drawDynamic(c, li, alpha, flat) {
      const g = this.game, ctx = this.ctx, M = this.mat(c, li), L = g.layers[li], s = c.s, t = this.time;
      // via + core glow
      for (const v of L.vias) {
        const [x, y] = this.proj(c, v.x + 0.5, v.y + 0.5, li);
        const wide = v.gate ? this.drawDoor(M, v, alpha) : 1;
        this.glow(x, y, s * (0.9 + 0.15 * Math.sin(t * 3)), LF.LAYER_COLORS[v.down] || '#fff', 0.35 * alpha * wide);
        if (g.sealed[v.key] > 0) this.drawSeal(c, li, v, g.sealed[v.key]);
      }
      for (const f of L.forks) this.drawSign(M, f, li, alpha);
      if (g.map.sky) for (const p of L.paths) this.drawLane(M, p.air, alpha * (flat ? 1 : 0.6));
      if (L.core) { const [x, y] = this.proj(c, L.core.x + 0.5, L.core.y + 0.5, li); this.glow(x, y, s * 1.3, '#9b5cff', 0.45 * alpha); }
      // burns
      for (const b of g.burns) if (b.layer === li) { const [x, y] = this.proj(c, b.x, b.y, li); this.glow(x, y, b.r * s * 1.2, '#ff6a1a', 0.35 * Math.min(1, b.t)); }
      // towers
      ctx.globalAlpha = alpha;
      for (const tw of g.towers) {
        if (tw.layer !== li) continue;
        if (g.collapseT > 0 && tw.type !== 'miner') { ctx.globalAlpha = 1; const [x, y] = this.proj(c, tw.x + 0.5, tw.y + 0.5, li); this.glow(x, y, s * 0.9, '#b67dff', 0.45); ctx.globalAlpha = alpha; }
        const im = pic('t_' + tw.type);
        if (im) { const [x, y] = this.proj(c, tw.x + 0.5, tw.y + 0.5, li), w = s * 1.34, h = (w * im.naturalHeight) / im.naturalWidth; this.screen(); if (tw.jam > 0) ctx.globalAlpha = alpha * 0.4; ctx.drawImage(im, x - w / 2, y + s * 0.44 - h, w, h); ctx.globalAlpha = alpha; if (tw.jam > 0) this.drawJam(M, tw, alpha); continue; }
        this.setAt(M, tw.x + 0.5, tw.y + 0.5);
        ctx.drawImage(this.tBase[tw.type], -0.45, -0.45, 0.9, 0.9);
        if (LF.TOWERS[tw.type].rotate) ctx.rotate(tw.aim + Math.PI / 2);
        ctx.drawImage(this.tGlyph[tw.type], -0.5, -0.5, 1, 1);
        if (tw.jam > 0) this.drawJam(M, tw, alpha);
      }
      ctx.globalAlpha = 1;
      if (flat && c.e < 0.3) {
        this.screen(); ctx.font = `700 ${Math.max(9, Math.round(s * 0.3))}px ${A.FONT_NUM}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,9,12,0.9)'; ctx.fillStyle = '#fff';
        for (const tw of g.towers) {
          if (tw.layer !== li || tw.lv < 2) continue;
          const [x, y] = this.proj(c, tw.x + 0.84, tw.y + 0.84, li);
          ctx.strokeText(tw.lv, x, y); ctx.fillText(tw.lv, x, y);
        }
      }
      // shells
      for (const sh of g.shells) {
        if (sh.layer !== li) continue;
        const f = sh.t / sh.T, x = sh.x0 + (sh.x1 - sh.x0) * f, y = sh.y0 + (sh.y1 - sh.y0) * f, hh = Math.sin(Math.PI * f) * 1.0;
        const [gx, gy] = this.proj(c, x, y, li);
        const [hx, hy] = flat ? [gx, gy - hh * s] : this.proj(c, x, y, li, hh);
        this.screen(); ctx.globalAlpha = 0.35 * alpha; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(gx, gy, s * 0.1, 0, TAU); ctx.fill(); ctx.globalAlpha = alpha;
        ctx.fillStyle = '#ffd7a8'; ctx.beginPath(); ctx.arc(hx, hy, Math.max(2, s * 0.09), 0, TAU); ctx.fill();
        this.glow(hx, hy, s * 0.35, '#ff9a3d', 0.5 * alpha);
      }
      // enemies
      for (const e of g.enemies) {
        if (e.dead) continue;
        if (e.state === 'fall') {
          if (!flat) continue;
          if (e.layer === li && e.fz < 0.4) this.drawEnemy(c, e, li, e.fx0, e.fy0, 1 - e.fz / 0.4, alpha);
          else if (e.toLayer === li && e.fz > 0.6) this.drawEnemy(c, e, li, e.fx1, e.fy1, (e.fz - 0.6) / 0.4, alpha);
          continue;
        }
        if (e.layer === li) this.drawEnemy(c, e, li, e.x, e.y, 1, alpha);
      }
      // incoming markers (flat)
      if (flat) {
        for (const a of L.arrivals) {
          let n = 0;
          for (const e of g.enemies) if (!e.dead && e.state === 'fall' && e.toLayer === li && Math.abs(e.fx1 - (a.x + 0.5)) < 0.6 && Math.abs(e.fy1 - (a.y + 0.5)) < 0.6) n++;
          if (!n) continue;
          const [x, y] = this.proj(c, a.x + 0.5, a.y + 0.5, li), col = LF.LAYER_COLORS[a.from];
          this.glow(x, y, s * (1 + 0.2 * Math.sin(t * 10)), col, 0.6);
          this.screen(); ctx.font = `700 ${Math.max(11, Math.round(s * 0.36))}px ${A.FONT_NUM}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,9,12,0.9)'; ctx.fillStyle = col;
          ctx.strokeText('\u25BC' + n, x, y - s * 0.7); ctx.fillText('\u25BC' + n, x, y - s * 0.7);
        }
      }
      this.drawFx(c, li, alpha, flat);
    }
    /* a shaft that opens and shuts: a lid in six parts, and lamps around it that count down to the next change. Gives back how far open it is */
    drawDoor(M, v, alpha) {
      const ctx = this.ctx, g = this.game, [open, shut, at] = v.gate, p = (g.time + at) % (open + shut), on = p < open, k = on ? Math.min(1, p / 0.3) : 1 - Math.min(1, (p - open) / 0.2), left = on ? 1 - p / open : 1 - (p - open) / shut, col = on ? LF.LAYER_COLORS[v.down] : '#ff6a1c', N = 12;
      this.setAt(M, v.x + 0.5, v.y + 0.5); ctx.globalAlpha = alpha;
      if (k < 1) for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 0.4 * k, Math.sin(a) * 0.4 * k); ctx.arc(0, 0, 0.41, a, a + TAU / 6); ctx.closePath(); ctx.fillStyle = i % 2 ? '#6d747f' : '#8a929e'; ctx.fill(); ctx.lineWidth = 0.02; ctx.strokeStyle = '#1a1c22'; ctx.stroke(); }
      ctx.lineWidth = 0.075; for (let i = 0; i < N; i++) { const a = -TAU / 4 + (i * TAU) / N; ctx.beginPath(); ctx.arc(0, 0, 0.455, a + 0.06, a + TAU / N - 0.06); ctx.strokeStyle = i < Math.ceil(left * N) ? col : '#23262e'; ctx.stroke(); }
      ctx.globalAlpha = 1; return k;
    }
    /* the arrow where a road splits */
    drawSign(M, f, li, alpha) {
      const ctx = this.ctx; this.setAt(M, f.x + 0.5, f.y + 0.5); ctx.rotate(LF.posAt(this.game.way(f), f.at + 0.5)[2]); ctx.globalAlpha = alpha;
      ctx.beginPath(); ctx.arc(0, 0, 0.36, 0, TAU); ctx.fillStyle = '#14161c'; ctx.fill(); ctx.lineWidth = 0.05; ctx.strokeStyle = LF.LAYER_COLORS[li]; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0.26, 0); ctx.lineTo(0, -0.2); ctx.lineTo(0, -0.075); ctx.lineTo(-0.22, -0.075); ctx.lineTo(-0.22, 0.075); ctx.lineTo(0, 0.075); ctx.lineTo(0, 0.2); ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.globalAlpha = 1;
    }
    /* where flyers cut across */
    drawLane(M, p, alpha) {
      const ctx = this.ctx, q = p.segs[0]; this.setT(M); ctx.globalAlpha = 0.75 * alpha; ctx.strokeStyle = '#7ea4ff'; ctx.lineWidth = 0.07; ctx.setLineDash([0.34, 0.36]); ctx.lineDashOffset = -((this.time * 0.9) % 0.7);
      ctx.beginPath(); ctx.moveTo(q.x0, q.y0); ctx.lineTo(q.x1, q.y1); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0; ctx.globalAlpha = 1;
    }
    /* a stopped tower: sparks crawl over it, and the ring shows how long it still is */
    drawJam(M, tw, alpha) {
      const ctx = this.ctx, r = LF.rng(Math.floor(this.time * 14) * 7919 + tw.id * 31); r(); this.setAt(M, tw.x + 0.5, tw.y + 0.5); ctx.globalAlpha = alpha; ctx.strokeStyle = '#d35cff'; ctx.lineWidth = 0.05;
      for (let i = 0; i < 3; i++) { const a = r() * TAU, b = a + 1 + r(); ctx.beginPath(); ctx.moveTo(Math.cos(a) * 0.36, Math.sin(a) * 0.36); ctx.lineTo((r() - 0.5) * 0.3, (r() - 0.5) * 0.3); ctx.lineTo(Math.cos(b) * 0.36, Math.sin(b) * 0.36); ctx.stroke(); }
      ctx.lineWidth = 0.06; ctx.beginPath(); ctx.arc(0, 0, 0.46, -TAU / 4, -TAU / 4 + TAU * Math.min(1, tw.jam / 3)); ctx.stroke();
    }
    drawEnemy(c, e, li, x, y, scale, alpha, zl) {
      if (e.ghost) alpha *= 0.3; // not the real one
      const ctx = this.ctx, d = this.dpr, sp = this.eSprite[e.type];
      if (!sp || scale <= 0.02) return;
      const [sx, sy0] = this.proj(c, x, y, zl === undefined ? li : zl);
      const dx = Math.cos(e.ang), dy = Math.sin(e.ang);
      const hx = dx * c.ct - dy * c.st, hy = c.cp * (dx * c.st + dy * c.ct);
      const ang = Math.atan2(hy, hx), k = ((c.s * d) / this.px) * scale;
      let sy = sy0;
      if (e.air) {
        this.screen(); ctx.globalAlpha = 0.3 * alpha; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(sx, sy0, c.s * e.r * 0.9 * scale, c.s * e.r * 0.6 * scale, 0, 0, TAU); ctx.fill();
        sy = sy0 - c.s * 0.25 * scale;
      }
      const wob = e.state === 'hold' || e.wait ? Math.sin(this.time * 18 + e.id) * 0.06 : 0;
      ctx.globalAlpha = alpha;
      const im = pic('e_' + e.type);
      if (im) { const w = c.s * e.r * 2.9 * scale, h = (w * im.naturalHeight) / im.naturalWidth; this.screen(); ctx.drawImage(im, sx - w / 2 + wob * w, sy - h * 0.58, w, h); }
      else {
        const ca = Math.cos(ang + wob) * k, sa = Math.sin(ang + wob) * k;
        ctx.setTransform(ca, sa, -sa, ca, d * sx, d * sy);
        ctx.drawImage(sp.c, -sp.c.width / 2, -sp.c.height / 2);
      }
      ctx.globalAlpha = 1;
      const rad = c.s * e.r * scale;
      if (e.hitT > 0) this.glow(sx, sy, rad * 1.7, LF.ENEMIES[e.type].color, 0.6 * alpha);
      if (e.frozenT > 0 || e.slowT > 0) {
        this.screen(); ctx.globalAlpha = alpha * (e.frozenT > 0 ? 0.9 : 0.55); ctx.strokeStyle = '#8fe6ff'; ctx.lineWidth = e.frozenT > 0 ? 2.5 : 1.5;
        ctx.beginPath(); ctx.arc(sx, sy, rad * 1.25, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
      }
      const D = LF.ENEMIES[e.type], circle = (r, col, w, a, dash) => { this.screen(); ctx.globalAlpha = Math.max(0, Math.min(1, a)) * alpha; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.ellipse(sx, sy0, r * c.s, r * c.s * c.cp, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]); };
      if (D.jam && scale > 0.9) { const near = Math.max(0, Math.min(1, 1 - e.cd / 1.1)); if (e.boss) circle(D.jam.r, '#ffa51f', 2, 0.6 + 0.4 * near, [10, 8]); if (near > 0) circle(e.boss ? D.jam.r * (1 - near) + 0.5 : 0.3 + 0.3 * near, e.boss ? '#ffcf87' : '#d35cff', 2.5, near); }
      if (e.shell > 0) { circle(D.cover, '#8fd6ff', e.shellT > 0 ? 4 : 2.5, 0.95); ctx.globalAlpha = (0.1 + 0.2 * (e.shell / e.shellMax)) * alpha; ctx.fillStyle = '#5cc4ff'; ctx.fill(); }
      if (e.plates > 0) { this.screen(); ctx.globalAlpha = alpha; ctx.lineWidth = Math.max(2, c.s * 0.07); ctx.strokeStyle = '#ffe9b0'; for (let i = 0; i < e.plates; i++) { const a = this.time * 0.9 + (i * TAU) / 5; ctx.beginPath(); ctx.arc(sx, sy, rad * 1.3, a, a + TAU / 5 - 0.3); ctx.stroke(); } }
      if (e.cargo > 0) { this.screen(); ctx.globalAlpha = alpha; ctx.fillStyle = LF.ENEMIES.regular.color; const q = Math.max(2, c.s * 0.1); for (let i = 0; i < e.cargo; i++) ctx.fillRect(sx + (i - e.cargo / 2) * q * 1.5 + q * 0.25, sy + rad * 1.05, q, q); }
      ctx.globalAlpha = 1;
      if (e.ghost) return;
      if (e.boss) { this.screen(); ctx.globalAlpha = alpha * 0.8; ctx.strokeStyle = '#ff2d55'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, rad * (1.35 + 0.08 * Math.sin(this.time * 6)), 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
      if (e.hp < e.maxHp && scale > 0.6) {
        const w = Math.max(14, c.s * (e.boss ? 1.2 : 0.62)), f = Math.max(0, e.hp / e.maxHp), by = sy - rad - 6;
        this.screen(); ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(8,9,12,0.85)'; ctx.fillRect(sx - w / 2 - 1, by - 1, w + 2, 4);
        ctx.fillStyle = f > 0.5 ? '#5bd35b' : f > 0.25 ? '#ffc94a' : '#ff4d5a'; ctx.fillRect(sx - w / 2, by, w * f, 2);
        ctx.globalAlpha = 1;
      }
    }
    drawSeal(c, li, v, left) {
      const ctx = this.ctx, M = this.mat(c, li);
      this.setAt(M, v.x + 0.5, v.y + 0.5);
      ctx.beginPath(); ctx.arc(0, 0, 0.44, 0, TAU); ctx.fillStyle = 'rgba(20,60,72,0.92)'; ctx.fill();
      ctx.lineWidth = 0.07; ctx.strokeStyle = '#4fd0f0'; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 0.3, -Math.PI / 2, -Math.PI / 2 + TAU * (left / 6)); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.06; ctx.stroke();
    }
    drawBetween(c, upper, alpha) {
      const g = this.game, ctx = this.ctx, t = this.time;
      // shafts lead down from the upper one, lifts lead up to it
      for (const v of [...g.layers[upper].vias.filter((q) => !q.up), ...g.layers[upper + 1].vias.filter((q) => q.up)]) {
        const col = LF.LAYER_COLORS[v.down] || '#fff'; if (v.gate && g.opensIn(v) > 0) continue; // no light through a shut one
        const [x0, y0] = this.proj(c, v.x + 0.5, v.y + 0.5, upper), [x1, y1] = this.proj(c, v.x + 0.5, v.y + 0.5, upper + 1);
        const half = Math.max(5, c.s * 0.42);
        this.screen(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha;
        const gr = ctx.createLinearGradient(x0 - half, 0, x0 + half, 0);
        gr.addColorStop(0, A.rgba(col, 0)); gr.addColorStop(0.25, A.rgba(col, 0.22)); gr.addColorStop(0.5, A.rgba(col, 0.08)); gr.addColorStop(0.75, A.rgba(col, 0.22)); gr.addColorStop(1, A.rgba(col, 0));
        ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(x0 - half, y0); ctx.lineTo(x0 + half, y0); ctx.lineTo(x1 + half, y1); ctx.lineTo(x1 - half, y1); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = A.rgba(A.shade(col, 0.4), 0.6); ctx.lineWidth = 1.2;
        for (let i = 0; i < 7; i++) {
          const q = (t * 0.9 + i / 7) % 1, f = v.up ? 1 - q : q, ox = Math.sin(i * 12.9) * half * 0.6, yy = y0 + (y1 - y0) * f, len = (y1 - y0) * 0.08;
          ctx.beginPath(); ctx.moveTo(x0 + ox, yy); ctx.lineTo(x0 + ox, yy + len); ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        this.glow(v.up ? x0 : x1, v.up ? y0 : y1, half * 2.2, col, 0.35 * alpha);
      }
      for (const e of g.enemies) {
        if (e.dead) continue;
        if (e.state !== 'fall') { // what holds the bodies of an Echo or Eigen together
          const o = e.layer === upper && e.pals && e.pals.find((q) => q.layer === upper + 1 && q.state !== 'fall'); if (!o) continue;
          const [ax, ay] = this.proj(c, e.x, e.y, upper), [bx, by] = this.proj(c, o.x, o.y, upper + 1); this.beam(ax, ay, bx, by, LF.ENEMIES[e.type].color, 1.4, (e.hitT > 0 || o.hitT > 0 ? 0.9 : 0.4) * alpha, 6); continue;
        }
        const up = e.toLayer < e.layer; if ((up ? e.toLayer : e.layer) !== upper) continue;
        const zl = e.layer + (up ? -1 : 1) * e.fz;
        const [sx, sy] = this.proj(c, e.x, e.y, zl), [tx, ty] = this.proj(c, e.x, e.y, up ? Math.min(upper + 1, zl + 0.35) : Math.max(upper, zl - 0.35));
        this.screen(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = A.rgba(LF.ENEMIES[e.type].color, 0.55 * alpha); ctx.lineWidth = Math.max(2, c.s * 0.15);
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(sx, sy); ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
        this.drawEnemy(c, e, upper, e.x, e.y, 1, alpha, zl);
      }
      for (const f of this.fx) {
        if (f.k !== 'drill' || f.layer !== upper) continue;
        const a = (1 - f.t / f.dur) * alpha, [x0, y0] = this.proj(c, f.x, f.y, upper), [x1, y1] = this.proj(c, f.x, f.y, upper + 1);
        this.beam(x0, y0, x1, y1, '#ffab2e', 3, a, 18);
      }
    }
    beam(x0, y0, x1, y1, col, w, a, gw) {
      const ctx = this.ctx;
      this.screen(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.globalAlpha = Math.max(0, Math.min(1, a));
      ctx.strokeStyle = A.rgba(col, 0.2); ctx.lineWidth = gw; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = A.rgba(col, 0.6); ctx.lineWidth = w * 2.2; ctx.stroke();
      ctx.strokeStyle = A.shade(col, 0.6); ctx.lineWidth = w; ctx.stroke();
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    drawFx(c, li, alpha, flat) {
      const ctx = this.ctx, s = c.s;
      for (const f of this.fx) {
        const p = f.t / f.dur, a = (1 - p) * alpha;
        if (f.k === 'tint') {
          if (f.layer !== li && !(f.layer === -1 && li === this.view.hand)) continue;
          this.setT(this.mat(c, li), 1 / this.spx); ctx.globalAlpha = 0.35 * (1 - p); ctx.globalCompositeOperation = 'lighter';
          ctx.drawImage(this.rim[li], 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
          continue;
        }
        if (f.k === 'drill') {
          if (flat && li === f.layer) { const [x, y] = this.proj(c, f.x, f.y, li); this.glow(x, y, s * 0.9, '#ffab2e', a); }
          if (li === f.layer + 1) for (const [hx, hy] of f.pts) { const [x, y] = this.proj(c, hx, hy, li); this.glow(x, y, s * 0.9, '#ffb03b', a); this.glow(x, y, s * 0.35, '#fff6d8', a); }
          if (flat && li === f.layer + 1) { const [x, y] = this.proj(c, f.x, f.y, li); this.glow(x, y, s * 0.7, '#ffab2e', a * 0.5); }
          continue;
        }
        if (f.k === 'tracer') {
          if (f.layer !== li) continue;
          const [x0, y0] = this.proj(c, f.x0, f.y0, li), [x1, y1] = this.proj(c, f.x1, f.y1, f.tl);
          this.beam(x0, y0, x1, y1, f.col, f.w, a, f.w * 4);
          continue;
        }
        if (f.layer !== li) continue;
        if (f.k === 'spark') { const [x, y] = this.proj(c, f.x, f.y, li); this.glow(x, y, s * f.r * (1 + p), f.col, a); }
        else if (f.k === 'boom') {
          const [x, y] = this.proj(c, f.x, f.y, li), rr = s * f.r * (0.7 + 0.6 * p);
          this.glow(x, y, rr * 1.5, f.col, a * 0.9); this.glow(x, y, rr * 0.6, '#fff6d8', a);
          this.setAt(this.mat(c, li), f.x, f.y); ctx.globalAlpha = a; ctx.lineWidth = 0.06; ctx.strokeStyle = A.shade(f.col, 0.3); ctx.beginPath(); ctx.arc(0, 0, f.r * (0.5 + 0.6 * p), 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
        } else if (f.k === 'bolt') {
          this.screen(); ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round';
          const pts = f.path.map(([x, y], i) => this.proj(c, x, y, i === 0 ? f.from : li));
          for (const [lw, al, col] of [[7, 0.15, f.col || '#3fe0d0'], [3, 0.45, f.col || '#3fe0d0'], [1.3, 1, '#eaffff']]) {
            ctx.globalAlpha = al * a; ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
            pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
          }
          ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        } else if (f.k === 'ring') {
          this.setAt(this.mat(c, li), f.x, f.y); ctx.globalAlpha = a * 0.85; ctx.lineWidth = f.w || 0.05; ctx.strokeStyle = f.col;
          ctx.beginPath(); ctx.arc(0, 0, Math.max(0.01, f.r0 + (f.r1 - f.r0) * p), 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
        } else if (f.k === 'kill') {
          const [x, y] = this.proj(c, f.x, f.y, li);
          this.glow(x, y, s * (f.big ? 2.2 : 0.7) * (0.6 + p), f.col, a * 0.8);
          this.screen(); ctx.globalAlpha = a; ctx.fillStyle = f.col;
          const sz = Math.max(2, s * 0.11);
          for (const [vx, vy] of f.parts) { const [qx, qy] = this.proj(c, f.x + vx * p * 0.8, f.y + vy * p * 0.8, li); ctx.fillRect(qx - sz / 2, qy - sz / 2, sz, sz); }
          ctx.globalAlpha = 1;
        } else if (f.k === 'text') {
          const [x, y] = this.proj(c, f.x, f.y, li);
          this.screen(); ctx.globalAlpha = a; ctx.font = `700 ${Math.max(12, Math.round(s * 0.4))}px ${A.FONT_NUM}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,9,12,0.9)'; ctx.fillStyle = f.col; const yy = y - s * 0.6 - p * s * 0.6;
          ctx.strokeText(f.s, x, yy); ctx.fillText(f.s, x, yy); ctx.globalAlpha = 1;
        } else if (f.k === 'flash') {
          const L = this.game.layers[li], q = L.core || f;
          const [x, y] = this.proj(c, (L.core ? q.x + 0.5 : f.x), (L.core ? q.y + 0.5 : f.y), li);
          this.glow(x, y, s * 2.2, '#ff4d5a', a * 0.8);
        } else if (f.k === 'mark') {
          this.setAt(this.mat(c, li), f.x, f.y); ctx.globalAlpha = 0.9; ctx.lineWidth = 0.06; ctx.strokeStyle = '#ffb36b'; ctx.setLineDash([0.18, 0.12]);
          ctx.beginPath(); ctx.arc(0, 0, f.r * (1 - p * 0.3), 0, TAU); ctx.stroke(); ctx.setLineDash([]);
          ctx.beginPath(); ctx.arc(0, 0, f.r * p, 0, TAU); ctx.fillStyle = 'rgba(255,138,61,0.18)'; ctx.fill(); ctx.globalAlpha = 1;
        }
      }
    }
    /* a Drill shoots at the next layer down, so show where that road runs under this floor */
    drawRoadBelow(M, li, a) {
      const ctx = this.ctx, col = LF.LAYER_COLORS[li];
      this.setT(M); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = col;
      for (const p of this.game.layers[li].paths) {
        ctx.beginPath(); p.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x + 0.5, y + 0.5) : ctx.moveTo(x + 0.5, y + 0.5)));
        ctx.globalAlpha = 0.2 * a; ctx.lineWidth = 0.66; ctx.stroke();
        ctx.globalAlpha = 0.95 * a; ctx.lineWidth = 0.08; ctx.setLineDash([0.26, 0.24]); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.globalAlpha = 1; ctx.lineCap = 'butt';
    }
    drawOverlays(c) {
      const g = this.game, ctx = this.ctx, h = this.view.hand;
      if (c.e > 0.4) return;
      const M = this.mat(c, h), a = 1 - c.e * 2.5;
      const sel = this.sel;
      if (sel && sel.layer === h && h + 1 < g.nL && (sel.tower ? sel.tower.type === 'drill' : this.preview === 'drill')) this.drawRoadBelow(M, h + 1, a);
      if (sel && sel.layer === h) {
        if (sel.tower) {
          const tw = sel.tower, r = tw.s.range;
          if (r > 0) {
            this.setAt(M, tw.x + 0.5, tw.y + 0.5); ctx.globalAlpha = a;
            if (tw.type === 'drill') { ctx.setLineDash([0.2, 0.14]); ctx.strokeStyle = '#ffab2e'; } else ctx.strokeStyle = 'rgba(255,255,255,0.75)';
            ctx.lineWidth = 0.05; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = tw.type === 'drill' ? 'rgba(255,171,46,0.07)' : 'rgba(255,255,255,0.06)'; ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
            ctx.globalAlpha = 1;
          }
          this.setAt(M, tw.x + 0.5, tw.y + 0.5); ctx.lineWidth = 0.07; ctx.strokeStyle = '#41b6ff'; ctx.beginPath(); A.rr(ctx, -0.5, -0.5, 1, 1, 0.14); ctx.stroke();
        } else {
          this.setAt(M, sel.x + 0.5, sel.y + 0.5); ctx.globalAlpha = a * (0.75 + 0.25 * Math.sin(this.time * 6));
          ctx.lineWidth = 0.07; ctx.strokeStyle = '#ffffff'; ctx.beginPath(); A.rr(ctx, -0.48, -0.48, 0.96, 0.96, 0.14); ctx.stroke(); ctx.globalAlpha = 1;
          const pv = this.preview;
          if (pv && LF.TOWERS[pv].range) {
            const tmp = { type: pv, lv: 1, landing: false }, st = g.stats(tmp, 1);
            this.setAt(M, sel.x + 0.5, sel.y + 0.5); ctx.globalAlpha = a * 0.9; ctx.setLineDash(pv === 'drill' ? [0.2, 0.14] : []);
            ctx.lineWidth = 0.05; ctx.strokeStyle = pv === 'drill' ? '#ffab2e' : 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(0, 0, st.range, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
          }
        }
      }
      if (this.targeting === 'seal') {
        for (const v of g.layers[h].vias) {
          this.setAt(M, v.x + 0.5, v.y + 0.5); ctx.globalAlpha = 0.6 + 0.4 * Math.sin(this.time * 8);
          ctx.lineWidth = 0.08; ctx.strokeStyle = '#4fd0f0'; ctx.beginPath(); ctx.arc(0, 0, 0.62, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
        }
      }
      ctx.globalAlpha = 1;
    }
  }
  LF.Renderer2D = Renderer;
})(window.LF);
