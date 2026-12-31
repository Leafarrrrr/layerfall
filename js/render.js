/* Layerfall - the board in 3D. Every frame it turns the Game into a picture: gl.js does the drawing, models.js has the shapes.
   Places on screen are in CSS pixels here; only labels and health bars are handed over in real pixels.
   render2d.js answers the same calls for browsers without WebGL2. */
(function (LF) {
  'use strict';
  const Q = LF.Q, TAU = Math.PI * 2, PLAT = LF.PLAT, rgb = LF.rgb, WHITE = [1, 1, 1], STAR = [0.7, 0.6, 0.04], CORE = [1.7, 1.65, 1.35];
  const FLAT = { tilt: 0.4, yaw: 0, dist: 30 }, FAN = { tilt: 0.95, yaw: -0.6, dist: 46 };
  const DEEP = 7; // tiles down to the next layer while you look straight at one
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), fract = (v) => v - Math.floor(v);
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), out = (t) => 1 - Math.pow(1 - t, 3);
  const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const turnTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
  const rnd = (a, b) => a + Math.random() * (b - a);
  /* how a fireball cools, from start to end */
  const HEAT = ['#ffa012', '#ff6a0a', '#f7430a', '#cf2a08', '#8a1806'].map(rgb), heat = (p) => { const q = clamp(p, 0, 0.999) * (HEAT.length - 1), i = Math.floor(q); return mix3(HEAT[i], HEAT[i + 1], q - i); };
  const C = { ice: rgb('#7fdcff'), mist: rgb('#3f9fe8'), fire: rgb('#ff6a18'), hot: rgb('#ffcf87'), gold: rgb('#ffc531'), red: rgb('#ff2a44'), violet: rgb('#9a62ff'), teal: rgb('#1fe0c2'), green: rgb('#4fe06a'), bolt: rgb('#a98bff'), cyan: rgb('#57e6f5'), line: rgb('#dfe6f2'), amber: rgb('#ffa51f'), stat: rgb('#d35cff'), shell: rgb('#5cc4ff'), sky: rgb('#5f8dff'), shut: rgb('#ff6a1c') };
  const layerRgb = (i) => rgb(LF.LAYER_COLORS[i] || '#ffffff');
  const DECK = [[-0.25, 0.08], [-0.25, -0.08], [-0.06, 0.08], [-0.06, -0.08]]; // where a Carrier's Regulars stand
  const GUNS = { flak: 0.2 }; // guns that sit to the side, fired in turn
  const boards = new Map(); // the last few stone boards, so starting a level again is instant

  class Renderer {
    constructor(cv) {
      this.cv = cv;
      this.fine = !!(window.matchMedia && matchMedia('(pointer: fine)').matches);
      this.S = new LF.Stage(cv, { quality: this.fine ? 3 : 2 });
      this.dpr = 1; this.vw = 1; this.vh = 1; this.dprCap = 2;
      this.area = { x: 0, y: 0, w: 1, h: 1 }; this.fit = null; this.box = null;
      this.view = { t: 0, target: 0, hand: 0, sway: 0, dur: 0 };
      this.depth = 0; this.dive = null; // which layer the camera is at, and how it gets to the next one
      this.focus = { x: 0, y: 0, tx: 0, ty: 0 }; this.rig = new LF.Rig(this);
      this.fx = []; this.bits = [];
      this.game = null; this.time = 0; this.clock = 0; this.dt = 0;
      this.sel = null; this.preview = null; this.targeting = null;
      this.reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
      this.shakeOn = true; this.shake = 0; this.split = 0; this.wash = [0, 0, 0, 0]; this.hurt = 0;
      this.foes = new WeakMap(); this.guns = new WeakMap(); this.signs = new WeakMap(); this.vis = []; this.Ls = [];
    }
    /* how much decoration this phone gets */
    get rich() { return [0.35, 0.6, 1, 1.25][this.S.q] * (this.reduced ? 0.5 : 1); }
    resize() {
      const w = window.innerWidth, h = window.innerHeight, most = this.fine ? 4.6e6 : 2.6e6;
      const d = Math.min(this.dprCap, window.devicePixelRatio || 1, Math.sqrt(most / (w * h)));
      this.dpr = d; this.vw = w; this.vh = h;
      this.S.resize(Math.round(w * d), Math.round(h * d));
      this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
      this.computeFit();
    }
    /* The phone can't keep up (main.js decides when): give up the costly extras first, then draw fewer pixels. */
    ease() {
      const S = this.S, cur = Math.min(this.dprCap, window.devicePixelRatio || 1);
      if (S.q > 1) { S.setQuality(S.q - 1); return true; }
      if (cur > 1.5) { this.dprCap = 1.5; this.resize(); return true; }
      if (S.q > 0) { S.setQuality(0); return true; }
      if (cur > 1.05) { this.dprCap = cur > 1.2 ? 1.2 : 1; this.resize(); return true; }
      return false;
    }
    setArea(r) {
      const a = this.area;
      if (Math.abs(a.x - r.x) + Math.abs(a.y - r.y) + Math.abs(a.w - r.w) + Math.abs(a.h - r.h) < 1) return;
      this.area = { x: r.x, y: r.y, w: Math.max(40, r.w), h: Math.max(40, r.h) };
      this.computeFit();
    }
    setGame(g, keepView) {
      this.game = g; this.fx = []; this.bits = []; this.wash[3] = 0; this.shake = this.split = this.hurt = 0;
      this.sel = null; this.preview = null; this.targeting = null; this.dive = null;
      this.focus.x = this.focus.y = this.focus.tx = this.focus.ty = 0;
      if (!g) { this.fit = this.box = null; return; }
      if (!keepView) { this.view.hand = 0; this.view.t = this.view.target = 0; this.view.dur = 0; this.rig.clear(); }
      this.depth = this.view.hand;
      const b = (this.box = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 });
      for (const L of g.layers) for (const c of L.cells.values()) { b.x0 = Math.min(b.x0, c.x); b.y0 = Math.min(b.y0, c.y); b.x1 = Math.max(b.x1, c.x + 1); b.y1 = Math.max(b.y1, c.y + 1); }
      this.S.setBounds(b.x0 - 0.5, b.y0 - 0.5, b.x1 + 0.5, b.y1 + 0.5, -0.8, 1.5);
      this.build();
      this.computeFit();
    }
    /* the stone, and where the lights in it are */
    build() {
      const g = this.game, id = g.map.id, seed = LF.MAPS.indexOf(g.map) + 1;
      let set = boards.get(id);
      const look = LF.stageOf(g.map).look; this.look = LF.LOOKS[look]; this.airs = this.look.air.map(rgb); // the dark around the boards, by depth
      if (set) boards.delete(id); else set = g.layers.map((L) => LF.boardModel(L, seed, look));
      boards.set(id, set);
      if (boards.size > 3) { const [old, gone] = boards.entries().next().value; boards.delete(old); for (const m of gone) this.S.free(m); }
      this.stone = set;
      this.spots = g.layers.map((L) => { const at = (k) => [...L.cells.values()].filter((c) => c.kind === k); return { deps: at('dep'), gates: at('spawn') }; });
      this.flakes = Array.from({ length: 46 }, (_, i) => { const r = LF.rng(i * 31 + 7); r(); return [r(), r(), r(), 0.4 + r() * 0.9, r() * TAU]; });
    }

    /* ---------- camera ---------- */
    computeFit() {
      const g = this.game, a = this.area, b = this.box;
      if (!g || !b) return;
      const n = g.nL, frame = (o, sway, count, gap) => {
        const cam = LF.camera({ tx: (b.x0 + b.x1) / 2, ty: (b.y0 + b.y1) / 2, tz: (-(count - 1) * gap) / 2, yaw: o.yaw + sway, tilt: o.tilt, s: 1, dist: o.dist, cx: 0, cy: 0, vw: 2, vh: 2 });
        const r = [1e9, -1e9, 1e9, -1e9];
        for (let i = 0; i < count; i++) for (const x of [b.x0 - 0.12, b.x1 + 0.12]) for (const y of [b.y0 - 0.12, b.y1 + 0.12]) for (const z of [0.3, -0.35]) { const p = cam.proj(x, y, z - i * gap); r[0] = Math.min(r[0], p[0]); r[1] = Math.max(r[1], p[0]); r[2] = Math.min(r[2], p[1]); r[3] = Math.max(r[3], p[1]); }
        return r;
      };
      const F = frame(FLAT, 0, 1, 0), sFlat = Math.max(4, Math.min(a.w / (F[1] - F[0]), a.h / (F[3] - F[2])));
      // a tall screen has room to spread the layers further apart, so they hide each other less
      let gap = 4.4;
      if (n > 1) { const o = frame(FAN, this.view.sway, 1, 0), s = (a.w * 0.95) / (o[1] - o[0]); gap = clamp(((a.h * 0.95) / s - (o[3] - o[2])) / ((n - 1) * Math.sin(FAN.tilt)), 4.4, 7.6); }
      const K = frame(FAN, this.view.sway, n, gap), sStack = Math.min(a.w / (K[1] - K[0]), a.h / (K[3] - K[2])) * 0.95, mx = a.x + a.w / 2, my = a.y + a.h / 2;
      this.fit = { sFlat, cxF: mx - ((F[0] + F[1]) / 2) * sFlat, cyF: my - ((F[2] + F[3]) / 2) * sFlat, sStack, cxS: mx - ((K[0] + K[1]) / 2) * sStack, cyS: my - ((K[2] + K[3]) / 2) * sStack, stack: [K[0], K[2], K[1], K[3]], gap };
      this.rig.fix();
    }
    /* e: 0 looks straight at a layer, 1 is the Fan. at: where the rig is for each. Over a layer the camera itself moves, so the
       layers below slide by more slowly; the Fan slides as one picture. push: a little closer while it dives down a shaft */
    eye(e, depth, at, dx = 0, dy = 0, sway = 0, push = 1) {
      const f = this.fit, b = this.box, [F, K] = at, [mx, my] = this.rig.mid(), gap = lerp(DEEP, f.gap, e);
      const c = LF.camera({ tx: (b.x0 + b.x1) / 2 + F.x * (1 - e), ty: (b.y0 + b.y1) / 2 + F.y * (1 - e), tz: -lerp(depth, (this.game.nL - 1) / 2, e) * gap, yaw: FAN.yaw * e + sway, tilt: lerp(FLAT.tilt, FAN.tilt, e), s: lerp(f.sFlat * F.k, f.sStack * K.k, e) * push, dist: lerp(FLAT.dist, FAN.dist, e),
        cx: lerp(f.cxF, mx + (f.cxS - mx - K.x * f.sStack) * K.k, e) + dx, cy: lerp(f.cyF, my + (f.cyS - my - K.y * f.sStack) * K.k, e) + dy, vw: this.vw, vh: this.vh });
      c.gap = gap; c.e = e; c.k = lerp(F.k, K.k, e);
      return c;
    }
    cam(dx, dy) { const v = this.view, e = this.reduced ? (v.t >= 0.5 ? 1 : 0) : ease(v.t); return this.eye(e, this.depth, this.rig.at, this.focus.x * (1 - e) + (dx || 0), this.focus.y * (1 - e) + (dy || 0), v.sway * e, this.dive ? 1 + 0.16 * Math.sin(Math.PI * this.dive.t) * (1 - e) : 1); }
    /* for the rig: the tile under a point on the screen, and the edges of what there is to look at */
    under(q, sx, sy) { return this.eye(0, 0, [q, q]).hit(sx, sy, PLAT); }
    room(m) { const b = this.box; return m ? this.fit.stack : [b.x0 + 0.5, b.y0 + 0.5, b.x1 - 0.5, b.y1 - 0.5]; }
    proj(c, x, y, li, dz) { return c.proj(x, y, -li * c.gap + (dz || 0)); }
    tileScreen(li, x, y) { const p = this.proj(this.cam(), x + 0.5, y + 0.5, li, PLAT); return [p[0], p[1]]; }
    tileSize() { return this.cam().s; }
    /* where a tile sits when you look straight at its layer, before the board slides out of a sheet's way */
    spot(li, x, y) { const p = this.eye(0, li, this.rig.to).proj(x + 0.5, y + 0.5, -li * DEEP + PLAT); return [p[0], p[1]]; }
    /* the part of the screen a layer's board takes up when you look straight at it: [left, top, right, bottom] */
    edges(li) {
      const r = [1e9, 1e9, -1e9, -1e9], c = this.eye(0, li, this.rig.to);
      for (const q of this.game.layers[li].cells.values()) for (const x of [q.x, q.x + 1]) for (const y of [q.y, q.y + 1]) { const p = c.proj(x, y, -li * DEEP + PLAT); r[0] = Math.min(r[0], p[0]); r[1] = Math.min(r[1], p[1]); r[2] = Math.max(r[2], p[0]); r[3] = Math.max(r[3], p[1]); }
      return r;
    }
    /* has the camera stopped? */
    still() { const f = this.focus, v = this.view; return !this.dive && v.t === v.target && Math.hypot(f.x - f.tx, f.y - f.ty) < 1 && this.rig.still(); }
    pick(sx, sy) {
      const g = this.game;
      if (!g || !this.fit) return null;
      const c = this.cam(), at = (li) => c.hit(sx, sy, -li * c.gap + PLAT);
      if (this.view.t < 0.5) { const h = this.view.hand, p = at(h); return { layer: h, x: Math.floor(p.x), y: Math.floor(p.y), fx: p.x, fy: p.y, flat: true }; }
      for (let li = 0; li < g.nL; li++) { const p = at(li), x = Math.floor(p.x), y = Math.floor(p.y); if (g.layers[li].cells.has(x + ',' + y)) return { layer: li, x, y, fx: p.x, fy: p.y, stack: true }; }
      return null;
    }

    /* ---------- what just happened ---------- */
    add(k, o) { if (this.fx.length > 260) this.fx.splice(0, 40); o.k = k; o.t = o.t || 0; o.r0 = Math.random(); this.fx.push(o); return o; }
    /* n bits of m flying off from a point */
    burst(n, li, x, y, z, col, o) {
      o = o || {};
      if (this.vis[li] < 0.05) return;
      n = Math.max(1, Math.round(n * this.rich));
      for (let i = 0; i < n && this.bits.length < 240; i++) {
        const a = rnd(0, TAU), v = rnd(0.5, 1) * (o.v || 2.4), ax = LF.vec.norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]);
        this.bits.push({ li, x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(0.4, 1) * (o.up || 3), ax, w: rnd(4, 14), s: rnd(0.6, 1.2) * (o.s || 1), m: o.m || LF.shardModel(i % 3), c: col, t: 0, d: rnd(0.6, 1) * (o.d || 0.75), ember: !!o.ember });
      }
    }
    embers(n, li, x, y, z, col, v) { this.burst(n, li, x, y, z, col, { ember: true, v: v || 3.4, up: 3.2, d: 0.42 }); }
    jolt(k) { if (this.shakeOn && !this.reduced) this.shake = Math.min(1, this.shake + k); }
    /* light up the edge of the screen for a moment */
    tint(col, a) { this.wash = [col[0], col[1], col[2], Math.max(this.wash[3], a)]; }
    gun(t) { let q = this.guns.get(t); if (!q) this.guns.set(t, (q = { aim: t.aim, kick: 0, plunge: 0, born: 9, up: null, side: 1, land: 9 })); return q; }
    muzzle(t, q) { const m = LF.MUZZLE[t.type], s = (GUNS[t.type] || 0) * q.side, ca = Math.cos(t.aim), sa = Math.sin(t.aim); return [t.x + 0.5 + ca * m[0] - sa * s, t.y + 0.5 + sa * m[0] + ca * s, PLAT + m[1]]; }
    consume(events) { if (this.game) for (const v of events) if (ON[v.e]) ON[v.e](this, v, this.game); }

    /* ---------- a frame ---------- */
    frame(dt) {
      const v = this.view, S = this.S, g = this.game, app = LF.App;
      this.time += dt; this.dt = dt;
      if (!(app && app.screen === 'game' && (app.paused || app.modal))) this.clock += dt;
      if (v.t !== v.target) { const dur = v.dur || (v.target > v.t ? 0.5 : 0.42); v.t = v.target > v.t ? Math.min(v.target, v.t + dt / dur) : Math.max(v.target, v.t - dt / dur); if (v.t === v.target) v.dur = 0; }
      this.sink(dt);
      const k = Math.min(1, dt * 9), F = this.focus;
      F.x += (F.tx - F.x) * k; F.y += (F.ty - F.y) * k; this.rig.tick(dt);
      if (!g || !this.fit) { S.begin(LF.camera({ tx: 0, ty: 0, tz: 0, yaw: 0, tilt: 0, s: 40, dist: 30, cx: this.vw / 2, cy: this.vh / 2, vw: this.vw, vh: this.vh }), { t: this.time, tint: [0.1, 0.2, 0.4], glow: 0.02, tile: 60 * this.dpr }); S.render(); return; }
      this.shake = Math.max(0, this.shake - dt * 1.7); this.split = Math.max(0, this.split - dt * 0.02); this.wash[3] = Math.max(0, this.wash[3] - dt * 1.6); this.hurt = Math.max(0, this.hurt - dt * 1.6);
      const j = this.shake * this.shake * 9, c = (this.c = this.cam(rnd(-j, j), rnd(-j, j))), e = c.e, d = this.dpr;
      const li0 = clamp(Math.floor(this.depth), 0, g.nL - 1), tint = mix3(this.airs[li0], this.airs[Math.min(g.nL - 1, li0 + 1)], clamp(this.depth - li0, 0, 1));
      // the dark behind it all is far away, so it hardly moves
      const f = this.fit, [mx, my] = this.rig.mid(), [P, K] = this.rig.at, far = (u) => lerp(P[u] * f.sFlat * P.k, K[u] * f.sStack * K.k, e) * 0.12;
      S.begin(c, { t: this.time, tint, glow: this.look.glow, mid: [(mx - far('x')) * d, (my - far('y')) * d], tile: Math.max(f.sFlat, 24) * d * Math.pow(c.k, 0.2), bloom: 0.62, vig: 0.28, split: this.split, wash: this.wash });
      this.bars = []; this.words = [];
      for (let i = 0; i < g.nL; i++) this.drawLayer(i, c);
      this.drawFalling(c); this.drawTies(c);
      this.drawBits(dt, c);
      this.drawFx(dt, c);
      this.drawChoice(c);
      this.drawWords(c);
      S.render();
    }
    /* sinking to a lower layer (or rising to a higher one) */
    sink(dt) {
      const v = this.view, go = this.dive;
      if (this.depth === v.hand && !go) return;
      if (this.reduced || v.t > 0.9 || !this.game) { this.depth = v.hand; this.dive = null; return; }
      if (!go || go.to !== v.hand) this.dive = { from: this.depth, to: v.hand, t: 0, dur: 0.4 + 0.1 * Math.abs(v.hand - this.depth) };
      const q = this.dive; q.t = Math.min(1, q.t + dt / q.dur);
      this.depth = lerp(q.from, q.to, ease(q.t));
      if (q.t >= 1) { this.depth = q.to; this.dive = null; }
    }
    /* everything below is drawn relative to one layer: this.z is its height, this.k how clearly you see it */
    glow(x, y, z, r, c, k, a, kind, p1, p2, near) { this.S.glow(x, y, this.z + z, r, c, k * this.k, (a || 0) * this.k, kind, p1, p2, near); }
    flat(x, y, z, r, c, k, a, kind, p1, p2) { this.S.flat(x, y, this.z + z, r, c, k * this.k, (a || 0) * this.k, kind, p1, p2); }
    line(a, b, w, c, k, kind, p1, p2) { this.S.line(a[0], a[1], this.z + a[2], b[0], b[1], this.z + b[2], w, c, k * this.k, kind, p1, p2); }
    ring(x, y, z, r, px, c, k, fill) { if (r > 0.02) this.flat(x, y, z, r, c, k, 0, 1, clamp((px * Math.sqrt(Math.max(1, this.c.k))) / (this.c.s * r), 0.004, 0.5), fill || 0); }

    drawLayer(i, c) {
      const g = this.game, S = this.S, G = g.layers[i], e = c.e, o = 1 - e, below = i - this.depth, T = this.clock, sp = this.spots[i];
      const gone = below < 0 ? Math.min(1, -below) * o : 0, dim = below > 0 ? (1 - Math.pow(0.26, below)) * o : 0;
      this.vis[i] = gone > 0 ? (gone > 0.5 ? 0 : 1 - gone * 2) : 1 - dim;
      this.Ls[i] = null;
      if (gone > 0.985 || dim > 0.95) { this.vis[i] = 0; return; }
      const hole = G.vias[0] || G.core || { x: 5, y: 6 }, own = rgb(G.color);
      const L = (this.Ls[i] = S.layer({ z: -i * c.gap, dim, shadow: dim < 0.5 || S.q > 1, iris: gone > 0.004 ? [hole.x + 0.5, hole.y + 0.5, 20 * Math.pow(gone, 1.7), 0] : null, irisC: own }));
      this.z = L.z; this.k = this.vis[i];
      L.board = this.stone[i];
      const live = this.k > 0.1;
      for (const q of sp.gates) {
        const x = q.x + 0.5, y = q.y + 0.5, busy = g.spawnQ.length > 0 && g.started;
        L.put(LF.gateModel(), x, y, 0.045, 1, Q.yaw(T * (busy ? 2.4 : 0.5)));
        L.light(x, y, 0.35, 1.9, C.red, busy ? 2.4 + Math.sin(T * 9) * 0.5 : 1.2);
        if (live) this.glow(x, y, 0.05, 0.75, C.red, busy ? 0.42 : 0.2);
      }
      for (const q of G.vias) {
        const x = q.x + 0.5, y = q.y + 0.5, col = layerRgb(q.down), left = g.sealed[q.key], wide = q.gate ? this.drawDoor(L, q, x, y, live) : 1; // wide: how far open it is
        L.light(x, y, q.up ? 0.5 : 0.1, 1.7, col, (1.3 + 0.3 * Math.sin(T * 3)) * wide);
        if (live) { this.glow(x, y, q.up ? 0.3 : -0.5, 0.6, col, (0.34 + 0.08 * Math.sin(T * 3)) * wide); if (q.up && e < 0.6) S.sprite(x, y, L.z + 0.75, [c.right[0] * 0.34, c.right[1] * 0.34, 0], [0, 0, 0.75], col[0] * 0.8, col[1] * 0.8, col[2] * 0.8, 0, 8, q.x * 3 + q.y, 0, 0); }
        if (left > 0) {
          const drop = clamp((6 - left) / 0.22, 0, 1);
          L.put(LF.lidModel(clamp(Math.ceil(left), 1, 6)), x, y, 0.02 + (1 - drop) * (1 - drop) * 1.6, 1, Q.id, null, drop < 1 ? 0 : clamp(0.9 - (6 - left - 0.22) * 3, 0, 0.8));
          L.light(x, y, 0.5, 1.6, C.cyan, 1.6);
        }
        // light in the shaft: it rains down one, and up a lift
        if (e > 0.3) { const h = (q.up ? c.gap : -c.gap) / 2, k = e * 0.9 * (0.12 + 0.88 * wide); S.sprite(x, y, L.z + h, [c.right[0] * 0.42, c.right[1] * 0.42, 0], [0, 0, h], col[0] * k, col[1] * k, col[2] * k, 0, 8, q.x * 3 + q.y, 0, 0); }
      }
      for (const q of G.arrivals) L.light(q.x + 0.5, q.y + 0.5, 0.4, 1.5, layerRgb(q.from), 0.8);
      for (const f of G.forks) this.drawSign(L, f, own);
      if (g.map.sky && live) for (const p of G.paths) this.drawLane(p.air, c);
      if (G.core) this.drawCore(L, G.core, T, live);
      for (const q of sp.deps) {
        const t = g.towerAt(i, q.x, q.y), col = rgb(LF.RES[q.res].color), x = q.x + 0.5, y = q.y + 0.5;
        L.put(LF.crystalModel((q.x * 3 + q.y) % 4), x, y, t ? -0.2 : 0.02, t ? 1.02 : 1.06, Q.yaw(q.x + q.y * 2), col);
        L.light(x, y, 0.5, 1.5, col, 1.1);
        if (live) this.glow(x, y, 0.25, 0.7, col, 0.2);
      }
      for (const t of g.towers) if (t.layer === i) this.drawTower(L, t, live);
      for (const w of g.enemies) if (!w.dead && w.state !== 'fall' && w.layer === i) this.drawFoe(L, w, w.x, w.y, 0, 1, live);
      if (!live) return;
      for (const b of g.burns) if (b.layer === i) this.drawFire(L, b);
      for (const b of g.strikes) if (b.layer === i) this.drawMeteor(L, b);
      for (const b of g.shells) if (b.layer === i) this.drawShell(L, b, c);
    }
    drawCore(L, q, T, live) {
      const g = this.game, x = q.x + 0.5, y = q.y + 0.5, low = g.lives < g.maxLives * 0.3 && g.maxLives < 1000, col = low ? mix3(C.cyan, C.red, 0.5 + 0.5 * Math.sin(T * 7)) : C.cyan;
      const z = 0.52 + 0.05 * Math.sin(T * 1.7), h = this.hurt;
      L.put(LF.coreModel(), x + (h ? rnd(-0.05, 0.05) * h : 0), y, z, 1 - h * 0.15, Q.yaw(T * 0.8), null, h * 0.8);
      L.put(LF.coreRing(), x, y, z, 1 + h * 0.5, Q.mul(Q.axis(1, 0, 0, 0.35 * Math.sin(T * 0.6)), Q.yaw(-T * (0.6 + h * 4))));
      L.light(x, y, 0.6, 2.6, h > 0.02 ? C.red : col, 2.2 + h * 5);
      if (live) { this.glow(x, y, z, 0.95, h > 0.02 ? C.red : C.violet, 0.34 + h); this.glow(x, y, z, 0.42, col, 0.5); }
    }
    drawTower(L, t, live) {
      const g = this.game, q = this.gun(t), dt = this.dt, T = this.clock, x = t.x + 0.5, y = t.y + 0.5, D = LF.TOWERS[t.type], col = rgb(D.color), gem = t.res ? rgb(LF.RES[t.res].color) : null;
      const z = t.type === 'miner' ? 0.13 : PLAT;
      q.aim = turnTo(q.aim, t.aim, Math.min(1, dt * 20)); q.kick = Math.max(0, q.kick - dt * (q.kick * 9 + 0.1)); q.plunge = Math.max(0, q.plunge - dt * 1.6);
      const x2 = { kick: q.kick, plunge: q.plunge, flash: 0, squash: 0, rise: 0 }, off = t.jam > 0;
      let lv = t.lv; q.spin = (q.spin === undefined ? T + t.id * 0.7 : q.spin) + (off || T === q.t ? 0 : dt); q.t = T; // a stopped tower stops turning
      if (q.born < 0.5) { q.born += dt; const p = clamp(q.born / 0.42, 0, 1); x2.rise = p < 1 ? 0.02 + out(p) * 1.05 : 0; x2.squash = p < 1 ? 0 : 0.12; if (live) L.light(x, y, 0.3 + p * 0.5, 1.7, col, 5 * (1 - p)); }
      if (q.up) { // the new piece drops on, and the tower takes the hit
        const u = q.up; u.t += dt;
        const p = u.t / 0.2;
        if (p < 1) { lv = u.lv - 1; const m = LF.pieceModel(t.type, u.lv), h = z + (1 - p * p) * 1.5, s = 1 + (1 - p) * 0.35, sp = LF.SPIN[t.type]; if (m.base) L.put(m.base, x, y, h, s, Q.id, gem, 0.35); if (m.head) L.put(m.head, x, y, h, s, Q.yaw(q.aim), gem, 0.35); if (m.spin) L.put(m.spin, x + ((sp && sp.x) || 0), y, h, s, Q.yaw(T * ((sp && sp.speed) || 1)), gem, 0.35); }
        else { if (!u.hit) { u.hit = 1; q.land = 0; this.slam(t); } if (p > 2) q.up = null; }
      }
      if (q.land < 0.4) { q.land += dt; const p = clamp(q.land / 0.34, 0, 1); x2.squash = 0.34 * (1 - p) * Math.cos(p * 9); x2.flash = 0.75 * (1 - p) * (1 - p); }
      if (off && !q.up) x2.flash = 2;
      LF.putTower(L, t.type, lv, x, y, z, 1, q.aim, q.spin, gem, x2);
      if (!live) return;
      if (off) { // static crawls over it until it starts again
        const n = Math.round(4 * Math.max(0.6, this.rich)), st = Math.floor(T * 14) + t.id * 31, r = LF.rng(st * 7919); r();
        for (let i = 0; i < n; i++) { const a = r() * TAU, b = a + 0.7 + r(), u = 0.24 + r() * 0.14, v = 0.24 + r() * 0.14, h = PLAT + 0.12 + r() * 0.4; this.line([x + Math.cos(a) * u, y + Math.sin(a) * u, h], [x + Math.cos(b) * v, y + Math.sin(b) * v, h + (r() - 0.5) * 0.24], 0.03, C.stat, 4.2, 10, 0.05, 3); }
        this.ring(x, y, PLAT + 0.03, 0.5 * Math.min(1, t.jam / 2) + 0.06, 3, C.stat, 1.7); return;
      }
      if (g.collapseT > 0 && t.type !== 'miner') { const a = Math.min(1, g.collapseT); this.ring(x, y, PLAT + 0.03, 0.62 + 0.05 * Math.sin(T * 9 + t.id), 3, C.violet, 1.6 * a, 0.5); L.light(x, y, 0.8, 1.7, C.violet, 1.6 * a); }
      if (t.type === 'frost') this.drawMist(t, x, y, T);
      else if (t.type === 'arc') { L.light(x, y, 1, 1.5, col, 0.9 + 0.4 * Math.sin(T * 5 + t.id)); this.glow(x, y, PLAT + 0.6, 0.3, C.bolt, 0.5 + 0.16 * Math.sin(T * 11 + t.id)); }
      else if (t.type === 'miner' && g.started && this.rich > 0.5 && Math.random() < dt * 5) this.embers(1, t.layer, x + 0.42, y + rnd(-0.12, 0.12), 0.2, gem, 1.4);
      else if (t.type === 'anchor') for (const w of g.enemies) if (w.state === 'hold' && w.layer === t.layer && !w.dead && Math.hypot(w.x - x, w.y - y) <= t.s.range + 0.8) { this.line([x, y, PLAT + 0.42], [w.x, w.y, 0.25], 0.035, C.teal, 1.5 + 0.5 * Math.sin(T * 20), 10, 0.03, 4); this.line([x, y, PLAT + 0.42], [w.x, w.y, 0.25], 0.12, C.teal, 0.4, 10, 0.05, 4); }
    }
    /* a shaft that opens and shuts: blades slide in from under the road, and the lamps count down to the next change. Gives back how far open it is */
    drawDoor(L, q, x, y, live) {
      const g = this.game, [open, shut, at] = q.gate, p = (g.time + at) % (open + shut), on = p < open, k = on ? out(Math.min(1, p / 0.34)) : 1 - out(Math.min(1, (p - open) / 0.2)), left = on ? 1 - p / open : 1 - (p - open) / shut, col = on ? layerRgb(q.down) : C.shut;
      for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; L.put(LF.bladeModel(), x + Math.cos(a) * k * 0.45, y + Math.sin(a) * k * 0.45, -k * 0.03, 1, Q.yaw(a)); }
      L.put(LF.lampModel(Math.max(1, Math.ceil(left * LF.LAMPS))), x, y, 0, 1, Q.id, col); if (!on) L.light(x, y, 0.7, 1.5, C.shut, 0.5);
      if (live) this.glow(x, y, 0.05, 0.62, col, on ? 0.08 : 0.1 + (p > open + shut - 1 ? 0.1 * Math.sin(this.clock * 20) : 0));
      return k;
    }
    /* the arrow where a road splits */
    drawSign(L, f, col) {
      const w = this.game.way(f), a = LF.posAt(w, f.at + 0.5)[2]; let q = this.signs.get(f); if (!q) this.signs.set(f, (q = { a, hot: 0 }));
      if (Math.abs(Math.atan2(Math.sin(a - q.a), Math.cos(a - q.a))) > 0.05) q.hot = 1;
      q.a = turnTo(q.a, a, Math.min(1, this.dt * 12)); q.hot = Math.max(0, q.hot - this.dt * 1.4);
      const x = f.x + 0.5, y = f.y + 0.5; L.put(LF.pointModel(), x, y, 0, 1, Q.yaw(q.a), mix3(col, WHITE, 0.25 + 0.5 * q.hot)); L.light(x, y, 0.4, 1.3, col, 0.7 + 2 * q.hot);
    }
    /* where flyers cut across: a line of dashes in the air, moving the way they go */
    drawLane(p, c) {
      const s = p.segs[0], ca = Math.cos(s.ang), sa = Math.sin(s.ang), T = this.clock;
      for (let d = (T * 0.9) % 0.7; d < p.len; d += 0.7) { const k = Math.min(1, d * 1.4, (p.len - d) * 1.4), a = Math.min(p.len, d + 0.34); this.line([s.x0 + ca * d, s.y0 + sa * d, 0.56], [s.x0 + ca * a, s.y0 + sa * a, 0.56], 0.07, C.sky, 2.4 * k, 2, 0.8, 3); }
    }
    slam(t) {
      const D = LF.TOWERS[t.type], col = rgb(D.color), x = t.x + 0.5, y = t.y + 0.5;
      this.add('ring', { layer: t.layer, x, y, z: PLAT, a: 0.35, b: 1.05, col, dur: 0.36, w: 5, p: 2.2 });
      this.add('flash', { layer: t.layer, x, y, z: PLAT + 0.35, r: 0.9, col, dur: 0.24, p: 1.5 });
      this.embers(9, t.layer, x, y, PLAT + 0.3, mix3(col, WHITE, 0.4), 3);
      this.jolt(0.12);
    }
    /* snow drifting off a Frost tower, over a pool of cold light */
    drawMist(t, x, y, T) {
      const R = t.s.range, n = Math.round(9 * this.rich), busy = t.pulse > 0 ? 1 : 0.5;
      this.flat(x, y, 0.016, R * 1.05, C.mist, 0.085 * busy, 0, 0);
      for (let i = 0; i < n; i++) { const u = T * 0.34 + i / n + t.id * 0.13, p = fract(u), a = i * 2.4 + Math.floor(u) * 1.7 + p * 0.7, r = 0.3 + p * (R - 0.35); this.glow(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.35 + p * 0.25, 0.075 + 0.055 * p, C.ice, 1.25 * busy * Math.sin(Math.PI * p), 0, 4); }
    }
    drawFire(L, b) {
      const T = this.clock, a = Math.min(1, b.t), n = Math.round(6 * this.rich);
      L.light(b.x, b.y, 0.4, b.r * 2, C.fire, 2.4 * a + Math.sin(T * 23) * 0.4);
      this.flat(b.x, b.y, 0.014, b.r * 1.15, C.fire, 0.42 * a, 0, 0);
      for (let i = 0; i < n; i++) { const p = fract(T * 1.5 + i / n), q = i * 2.4 + b.x, r = b.r * (0.2 + 0.6 * fract(i * 0.618)); L.put(LF.flameModel(), b.x + Math.cos(q) * r, b.y + Math.sin(q) * r, 0.02 + p * 0.12, 0.21 * a * Math.sin(Math.PI * Math.min(1, p * 1.15 + 0.06)), Q.yaw(q + T * 2), mix3(C.hot, C.fire, p)); }
    }
    drawMeteor(L, b) {
      const p = clamp(1 - b.t / 0.35, 0, 1), z = 9 * (1 - p), x = b.x + (1 - p) * 2.4, y = b.y - (1 - p) * 1.6;
      L.put(LF.meteorModel(), x, y, z + 0.2, 1.15, Q.mul(Q.axis(0.4, 0.6, 0.7, p * 9), Q.id));
      this.line([x + 2.2, y - 1.5, z + 3.4], [x, y, z + 0.2], 0.42, C.fire, 1.3, 2, 1.6, 3); this.line([x + 1.3, y - 0.9, z + 2], [x, y, z + 0.2], 0.16, C.hot, 3, 2, 1.3, 4);
      this.glow(x, y, z + 0.2, 0.8, C.fire, 1.5); L.light(b.x, b.y, 0.6, 2.2 + 2 * p, C.fire, 3.2 * p * p);
      this.flat(b.x, b.y, PLAT + 0.03, b.r * (1.5 - 0.5 * p), C.fire, 1.2, 0, 6, 0.045, 16);
    }
    drawShell(L, b, c) {
      const p = b.t / b.T, at = (k) => [lerp(b.x0, b.x1, k), lerp(b.y0, b.y1, k), lerp(PLAT + 0.6, 0.1, k) + Math.sin(Math.PI * k) * 1.25 + (b.tl - b.layer) * -c.gap * k * k], q = at(p), w = at(Math.max(0, p - 0.13));
      L.put(LF.shellModel(), q[0], q[1], q[2], 1.05, Q.mul(Q.yaw(Math.atan2(b.y1 - b.y0, b.x1 - b.x0)), Q.axis(0, 1, 0, p * 9)));
      this.line(w, q, 0.13, C.fire, 1.3, 2, 1.3, 4); this.glow(q[0], q[1], q[2], 0.26, C.fire, 1);
      if (b.tl === b.layer) this.flat(b.x1, b.y1, 0.02, b.r * (1.25 - 0.25 * p), C.fire, 0.28 + 0.5 * p, 0, 6, 0.035, 14);
      if (this.rich > 0.5 && Math.random() < this.dt * 40) this.add('puff', { layer: b.layer, x: q[0], y: q[1], z: q[2], a: 0.05, b: 0.085, col: C.fire, dur: 0.34, up: 0.1 });
    }
    drawFoe(L, w, x, y, z, s, live) {
      const T = this.clock, dt = this.dt, D = LF.ENEMIES[w.type], col = rgb(D.color);
      let q = this.foes.get(w);
      if (!q) this.foes.set(w, (q = { yaw: w.ang, land: 0, was: w.state, d: w.d, roll: rnd(0, 6) }));
      q.yaw = turnTo(q.yaw, w.ang, Math.min(1, dt * 11));
      if (q.was === 'fall' && w.state !== 'fall') q.land = 1;
      q.was = w.state; q.land = Math.max(0, q.land - dt * 3.4);
      const step = w.d - q.d; q.d = w.d; if (step > 0 && step < 1) q.roll += step;
      const cold = w.frozenT > 0, go = cold ? 0 : 1, ph = w.id * 1.7;
      let rot = Q.yaw(q.yaw), h = 0.02;
      if (w.type === 'regular') { const a = (q.roll / 0.45) * (Math.PI / 2); rot = Q.mul(Q.axis(-Math.sin(q.yaw), Math.cos(q.yaw), 0, a), rot); h = 0.225 * (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a))) + 0.01; }
      else if (w.type === 'fast') { h = 0.09 + 0.02 * Math.sin(T * 9 + ph) * go; if (live && !cold && w.state === 'walk') this.line([x - Math.cos(w.ang) * 0.75, y - Math.sin(w.ang) * 0.75, h + 0.06], [x - Math.cos(w.ang) * 0.1, y - Math.sin(w.ang) * 0.1, h + 0.06], 0.1, col, 0.65, 2, 1.6, 3); }
      else if (w.type === 'flyer') { h = 0.56 + 0.05 * Math.sin(T * 3 + ph) * go; rot = Q.mul(rot, Q.axis(1, 0, 0, 0.16 * Math.sin(T * 2.3 + ph) * go)); }
      else if (w.type === 'armored') rot = Q.yaw(q.yaw + (q.roll * 0.9));
      else if (w.type === 'healer') { h = 0.06 + 0.035 * Math.sin(T * 4 + ph) * go; if (live) this.glow(x, y, z + 0.25, 0.5, C.green, 0.22 + 0.1 * Math.sin(T * 4 + ph)); }
      else if (w.type === 'diver') { h = 0.22; rot = Q.mul(rot, Q.axis(1, 0, 0, q.roll * 4.5)); }
      else if (w.type === 'boss') { h = 0.03; rot = Q.yaw(q.roll * 1.4); L.light(x, y, z + 0.8, 2.4, C.red, 2 + 0.8 * Math.sin(T * 5)); if (live) { const p = fract(T * 0.7 + ph); this.ring(x, y, z + 0.03, 0.5 + p * 0.65, 3, C.red, 1.3 * (1 - p)); this.glow(x, y, z + 0.4, 1, C.red, 0.4); } }
      else if (w.type === 'echo') { rot = Q.yaw(T * 1.7 + ph); h = 0.03 + 0.03 * Math.sin(T * 5 + ph) * go; if (live) { const p = fract(T * 0.8 + ph); this.ring(x, y, z + 0.03, 0.24 + p * 0.34, 2, col, 0.9 * (1 - p)); } }
      else if (w.type === 'carrier') h = 0.6 + 0.04 * Math.sin(T * 2.4 + ph) * go;
      else if (w.type === 'jammer') { const near = clamp(1 - w.cd, 0, 1); rot = Q.yaw(T * (0.8 + near * 5) + ph); L.light(x, y, z + 0.5, 1.1, C.stat, 0.7 + near * 2); if (live) this.glow(x, y, z + 0.38, 0.24 + near * 0.2, C.stat, 0.7 + near * 1.6); }
      else if (w.type === 'eigen') rot = Q.yaw(T * 0.5);
      else if (w.type === 'interrupt') {
        const J = D.jam, near = clamp(1 - w.cd / 1.1, 0, 1); rot = Q.yaw(TAU / 4 + 0.12 * Math.sin(T * 1.3)); h = 0.02 + 0.05 * near; L.light(x, y, z + 0.8, 2.2, C.amber, 0.9 + near * 1.6);
        if (live) { this.flat(x, y, PLAT + 0.03, J.r, C.amber, 0.7 + 1.3 * near, 0, 6, 0.02, 34); this.glow(x, y, z + 0.5, 0.7, C.amber, 0.12 + near * 0.55); if (near > 0) this.ring(x, y, PLAT + 0.04, J.r * (1 - near) + 0.5, 3, C.hot, 1.6 * near); }
      } else if (w.type === 'firmwall') {
        L.light(x, y, z + 0.7, 2, C.red, 1.6 + 0.6 * Math.sin(T * 4));
        if (w.shell > 0) { const f = w.shell / w.shellMax, hit = w.shellT > 0 ? 1 : 0; L.ghost(LF.domeModel(2 * Math.ceil((f * LF.DOME) / 2)), x, y, z, D.cover * s, Q.yaw(T * 0.12), mix3(C.shell, WHITE, 0.12 + 0.5 * hit), (0.42 + 0.3 * hit) * Math.min(1, this.k), true); if (live) this.ring(x, y, z + 0.025, D.cover, 2.4, C.shell, 1.1 + hit, 0.05); }
      }
      if ((w.state === 'hold' || w.wait) && !cold) { x += Math.sin(T * 34 + ph) * 0.02; y += Math.cos(T * 29 + ph) * 0.02; }
      if (w.ghost) { L.ghost(LF.enemyModel(w.type), x, y, z + 0.02, s, rot, null, 0.3); return; } // not the real one
      const pop = 1 - q.land, big = s * (w.boss ? 0.92 : 1.06);
      L.put(LF.enemyModel(w.type), x, y, z + h * s, big, rot, null, w.hitT > 0 ? (D.named ? -0.2 : -0.6) : 0, q.land > 0 ? 0.4 * q.land * Math.abs(Math.cos(pop * 8)) : 0, cold ? 1 : w.slowT > 0 ? 0.5 : 0, 0, ph);
      const lit = w.hitT > 0 ? -0.6 : 0;
      if (w.type === 'carrier') {
        const ca = Math.cos(q.yaw) * big, sa = Math.sin(q.yaw) * big, on = (m, u, v, up, k, r) => L.put(m, x + u * ca - v * sa, y + u * sa + v * ca, z + h * s + up * big, k * big, r, null, lit);
        for (let i = 0; i < Math.min(4, w.cargo); i++) on(LF.enemyModel('regular'), DECK[i][0], DECK[i][1], 0.142, 0.34, rot);
        for (const u of [0.24, -0.28]) for (const v of [0.4, -0.4]) on(LF.rotorModel(), u, v, 0.15, 1, Q.yaw((cold ? 0 : T * 19 * Math.sign(v)) + u));
      } else if (w.type === 'plated') for (let i = 0; i < w.plates; i++) L.put(LF.plateModel(), x, y, z + h * s, big, Q.yaw(T * 0.9 * go + ph + (i * TAU) / 5), null, lit * 0.6);
      else if (w.type === 'eigen') { L.put(LF.haloModel(), x, y, z + 0.75 * s, s, Q.mul(Q.axis(1, 0, 0, 0.2 * Math.sin(T * 0.9)), Q.yaw(-T * 1.4))); L.light(x, y, z + 1.5, 2.4, col, 0.7 + 0.2 * Math.sin(T * 5)); if (live) this.glow(x, y, z + 0.3, 1.1, col, 0.1); }
      if (cold) { L.put(LF.iceModel(), x, y, z + (w.air ? 0.42 : 0), D.r * 1.5 * s, Q.yaw(ph)); if (live) this.glow(x, y, z + 0.25, D.r * 2.2, C.ice, 0.3); }
      if (this.k > 0.6 && live && w.hp < w.maxHp && s > 0.6) this.bars.push([x, y, this.z + z + (w.air ? 0.62 : w.boss ? 0.5 : 0.2), w.boss ? 1.25 : 0.62, Math.max(0, w.hp / w.maxHp), D.r, this.k]);
    }
    /* between two layers */
    drawFalling(c) {
      const g = this.game, e = c.e, h = this.view.hand;
      for (const w of g.enemies) {
        if (w.dead || w.state !== 'fall') continue;
        const f = w.fz, drop = f * f * (1.6 - 0.6 * f), up = w.toLayer < w.layer, z = -(w.layer + (w.toLayer - w.layer) * drop) * c.gap, host = e < 0.5 && w.toLayer === h ? w.toLayer : drop < 0.5 || !this.Ls[w.toLayer] ? w.layer : w.toLayer, L = this.Ls[host] || this.Ls[w.toLayer] || this.Ls[w.layer];
        if (!L) continue;
        const from = e < 0.5 && host === h && w.layer < h ? clamp((f - 0.12) / 0.3, 0, 1) : 1;
        if (from <= 0) continue;
        this.z = L.z; this.k = Math.max(this.vis[host], 0.25) * from;
        const zz = z - L.z, col = rgb(LF.ENEMIES[w.type].color);
        this.drawFoe(L, w, w.x, w.y, zz, from, false);
        this.line([w.x, w.y, zz + (up ? -1.8 : 2.2)], [w.x, w.y, zz + 0.2], 0.16, col, 1.1, 2, 1.8, 3); this.glow(w.x, w.y, zz + 0.15, 0.45, col, 0.5);
      }
    }
    /* what holds the two bodies of an Echo together, and every body of Eigen: you see it in the Fan */
    drawTies(c) {
      if (c.e < 0.3) return;
      for (const w of this.game.enemies) {
        if (w.dead || !w.pals || !w.pals.length || w.state === 'fall') continue;
        const o = w.pals.reduce((a, b) => (b.layer > w.layer && (!a || b.layer < a.layer) ? b : a), null); if (!o || o.state === 'fall') continue; // to the one right below it
        const col = rgb(LF.ENEMIES[w.type].color), k = c.e * (w.hitT > 0 || o.hitT > 0 ? 2.6 : 0.8); this.z = 0; this.k = 1;
        this.line([w.x, w.y, -w.layer * c.gap + 0.2], [o.x, o.y, -o.layer * c.gap + 0.3], 0.05, col, k, 10, 0.06, 4);
      }
    }
    drawBits(dt, c) {
      const keep = [];
      for (const b of this.bits) {
        b.t += dt; if (b.t >= b.d) continue;
        keep.push(b);
        b.vz -= 9.5 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        if (b.z < 0.05 && b.vz < 0) { b.z = 0.05; b.vz *= -0.35; b.vx *= 0.6; b.vy *= 0.6; b.w *= 0.5; }
        const L = this.Ls[b.li]; if (!L || this.vis[b.li] < 0.05) continue;
        const p = b.t / b.d; this.z = L.z; this.k = this.vis[b.li];
        if (b.ember) { const u = 0.045; this.line([b.x - b.vx * u, b.y - b.vy * u, b.z - b.vz * u], [b.x, b.y, b.z], 0.026, b.c, 5 * (1 - p), 2, 0.8, 2); }
        else L.put(b.m, b.x, b.y, b.z, b.s * (p > 0.6 ? 1 - (p - 0.6) / 0.4 : 1), Q.axis(b.ax[0], b.ax[1], b.ax[2], b.t * b.w), b.c, 0, 0, 0, 0, 0);
      }
      this.bits = keep;
    }
    drawFx(dt, c) {
      let any = false;
      for (const f of this.fx) {
        f.t += dt;
        if (f.t < 0) continue;
        if (f.t >= f.dur) { any = true; continue; }
        const li = f.layer, L = this.Ls[li], k = this.vis[li] || 0;
        if ((!L || k < 0.05) && f.k !== 'drill') continue;
        this.z = -li * c.gap; this.k = k;
        const p = f.t / f.dur; FX[f.k](this, f, p, 1 - p, L, c);
      }
      if (any) this.fx = this.fx.filter((f) => f.t < f.dur);
    }
    /* ---------- what you have picked ---------- */
    drawChoice(c) {
      const g = this.game, h = this.view.hand, sel = this.sel, L = this.Ls[h], T = this.time, a = clamp(1 - c.e * 2.5, 0, 1);
      if (a <= 0 || !L || this.dive) return;
      this.z = L.z; this.k = a;
      if (sel && sel.layer === h) {
        const t = sel.tower, type = t ? t.type : this.preview, x = (t ? t.x : sel.x) + 0.5, y = (t ? t.y : sel.y) + 0.5, col = type ? rgb(LF.TOWERS[type].color) : C.line, beat = 0.5 + 0.5 * Math.sin(T * 5);
        if (type === 'drill' && h + 1 < g.nL) this.drawRoadBelow(h + 1);
        const R = t ? t.s.range : type && LF.TOWERS[type].range ? g.stats({ type, lv: 1, landing: false }, 1).range : 0;
        if (R > 0) {
          const soft = mix3(col, WHITE, 0.25);
          if (type === 'drill') this.flat(x, y, PLAT + 0.03, R, C.gold, 1.5, 0, 6, 0.028, 26);
          else { this.ring(x, y, PLAT + 0.03, R, 2.6, soft, 1.6, 0.012); this.flat(x, y, PLAT + 0.025, R, col, 0.03, 0, 9, 0.98); }
        }
        this.flat(x, y, PLAT + 0.04, 0.56 + 0.025 * beat, t ? mix3(col, WHITE, 0.55) : WHITE, 1.9, 0, 7, 0.09, 0.42);
        L.light(x, y, 0.7, 1.3, col, 1.1 + 0.5 * beat);
        if (!t && type) { const m = LF.towerModel(type, 1), res = g.cell(h, sel.x, sel.y), gem = res && res.res ? rgb(LF.RES[res.res].color) : col, z = (type === 'miner' ? 0.13 : PLAT) + 0.05 + 0.03 * beat, sp = LF.SPIN[type], hc = mix3(col, WHITE, 0.2); if (m.base) L.ghost(m.base, x, y, z, 1, Q.id, hc, 0.9 * a); if (m.head) L.ghost(m.head, x, y, z, 1, Q.yaw(-TAU / 4 + Math.sin(T * 0.8) * 0.5), hc, 0.9 * a); if (m.spin) L.ghost(m.spin, x + ((sp && sp.x) || 0), y, z, 1, Q.yaw(T * ((sp && sp.speed) || 1)), type === 'miner' ? gem : hc, 0.9 * a); }
      }
      if (this.targeting === 'seal') for (const v of g.layers[h].vias) { const p = fract(T * 1.1); this.ring(v.x + 0.5, v.y + 0.5, 0.06, 0.55 + 0.35 * p, 4, C.cyan, 2 * (1 - p)); this.flat(v.x + 0.5, v.y + 0.5, 0.06, 0.62, C.cyan, 1.6, 0, 7, 0.12, 0.5); }
    }
    /* a Drill shoots at the next layer down, so show where that road runs under this floor */
    drawRoadBelow(li) {
      const S = this.S, col = rgb(LF.LAYER_COLORS[li]), z = this.z + PLAT + 0.02, k = this.k;
      for (const p of this.game.layers[li].paths) for (const s of p.segs) {
        const x = (s.x0 + s.x1) / 2, y = (s.y0 + s.y1) / 2, ca = Math.cos(s.ang), sa = Math.sin(s.ang), h = s.len / 2 + 0.33;
        S.sprite(x, y, z, [ca * h, sa * h, 0], [-sa * 0.36, ca * 0.36, 0], col[0] * 0.16 * k, col[1] * 0.16 * k, col[2] * 0.16 * k, 0, 10, 0.02, 1.2, 0.0006, true);
        for (let d = 0.25; d < s.len; d += 0.5) { const q = d / s.len; S.sprite(lerp(s.x0, s.x1, q), lerp(s.y0, s.y1, q), z + 0.005, [ca * 0.14, sa * 0.14, 0], [-sa * 0.045, ca * 0.045, 0], col[0] * 1.7 * k, col[1] * 1.7 * k, col[2] * 1.7 * k, 0, 10, 0.05, 2, 0.0006, true); }
      }
    }
    /* health bars, levels and little words: sharp, on top of everything */
    drawWords(c) {
      const S = this.S, d = this.dpr, g = this.game, h = this.view.hand, o = c.e;
      for (const [x, y, z, w, f, r, k] of this.bars) {
        const p = c.proj(x, y, z), W = Math.max(12, p[2] * w) * d, H = clamp(p[2] * 0.075, 2, 8) * d, px = Math.round(p[0] * d - W / 2), py = Math.round((p[1] - p[2] * r) * d - H - 3 * d), b = Math.max(1, Math.round(d));
        const col = f > 0.55 ? [0.36, 0.86, 0.3] : f > 0.28 ? [1, 0.75, 0.16] : [1, 0.22, 0.28];
        S.rect(px - b, py - b, W + b * 2, H + b * 2, [0.03, 0.035, 0.05], 0.9 * k); S.rect(px, py, W * f, H, col, k);
      }
      if (o < 0.3 && !this.dive) {
        const a = 1 - o / 0.3, size = 2 * Math.round(clamp(c.s * 0.3, 9.5, c.k > 1.02 ? 25 : 18) * d / 2); // even sizes: each one is drawn once and kept
        for (const t of g.towers) { if (t.layer !== h || t.lv < 2) continue; const p = c.proj(t.x + 0.83, t.y + 0.86, -h * c.gap + PLAT); S.text(String(t.lv), p[0] * d, p[1] * d, size, t.lv >= LF.MAX_LEVEL ? '#ffd34d' : '#ffffff', a); }
        for (const q of g.layers[h].arrivals) {
          let n = 0;
          for (const w of g.enemies) if (!w.dead && w.state === 'fall' && w.toLayer === h && Math.abs(w.fx1 - q.x - 0.5) < 0.6 && Math.abs(w.fy1 - q.y - 0.5) < 0.6) n++;
          if (!n) continue;
          const p = c.proj(q.x + 0.5, q.y + 0.5, -h * c.gap); S.text('\u25BC' + n, p[0] * d, (p[1] - c.s * 0.75) * d, clamp(c.s * 0.38, 12, 22) * d, LF.LAYER_COLORS[q.from], a);
        }
      }
      for (const w of this.words) S.text(w.s, w.x * d, w.y * d, w.size * d, w.hex, w.a);
    }
  }

  /* ---------- pictures of short events: f is the event, p runs 0 to 1, q back from 1 to 0 ---------- */
  const FX = {
    tracer(R, f, p, q, L, c) {
      const b = [f.b[0], f.b[1], f.b[2] + (f.layer - f.tl) * c.gap], a = f.a;
      if (f.beam) { R.line(a, b, 0.15 + 0.1 * p, f.col, 1.7 * q * q, 10, 0.05, 5); R.line(a, b, 0.045, WHITE, 6 * q * q, 10, 0.02, 4); return; }
      const h = Math.min(1, p * 1.08), n = Math.max(0, h - f.len), at = (k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
      R.line(at(n), at(h), f.w, f.col, 3.2, 2, 1.1, 4); R.line(at(lerp(n, h, 0.45)), at(h), f.w * 0.42, WHITE, 5, 2, 0.9, 3);
      const m = at(h); R.glow(m[0], m[1], m[2], f.w * 2.4, f.col, 1);
    },
    /* light at the end of a barrel */
    flash(R, f, p, q, L) { R.glow(f.x, f.y, f.z, f.r * (0.6 + 0.5 * p), f.col, f.p * q * q); R.glow(f.x, f.y, f.z, f.r * 0.45, WHITE, f.p * 1.3 * q * q * q); L.light(f.x, f.y, f.z + 0.35, f.r * 2.4, f.col, f.p * 1.1 * q); },
    spark(R, f, p, q) {
      R.glow(f.x, f.y, f.z, f.r * (0.7 + 0.6 * p), f.col, 2 * q * q); R.glow(f.x, f.y, f.z, f.r * 0.5, WHITE, 3 * q * q * q);
      const n = f.crit ? 6 : 4; for (let i = 0; i < n; i++) { const a = f.r0 * 6 + (i * TAU) / n, u = f.r * (0.3 + 1.1 * out(p)), w = u + f.r * 0.9 * q; R.line([f.x + Math.cos(a) * u, f.y + Math.sin(a) * u, f.z], [f.x + Math.cos(a) * w, f.y + Math.sin(a) * w, f.z], 0.03, f.col, 3.4 * q, 2, 0.8, 2.5); }
    },
    boom(R, f, p, q, L) {
      const r = f.r, t = f.t; L.light(f.x, f.y, 0.7, r * 2.4, C.fire, 2.6 * q * q * f.p);
      if (t < 0.2) { // a sharp star of light, not a cloud: it snaps open and closes
        const k = t / 0.2, s = r * (k < 0.25 ? 0.5 + 2 * k : Math.pow(1 - (k - 0.25) / 0.75, 0.6)) * (f.big ? 0.66 : 0.58), a = f.r0 * 6 + k * 0.5;
        L.put(LF.burstModel(), f.x, f.y, 0.44, s, Q.yaw(a), STAR); L.put(LF.burstModel(), f.x, f.y, 0.52, s * 0.6, Q.yaw(a + 0.17), CORE); R.glow(f.x, f.y, 0.4, r * 0.5, C.hot, 0.9 * (1 - k) * f.p);
      }
      const g = out(Math.min(1, t / 0.32)); if (t < 0.32) { const k = 1 - t / 0.32; R.ring(f.x, f.y, 0.04, r * (0.25 + 0.95 * g), 4 * k + 1.5, C.hot, 1.8 * k, 0.1); if (f.big) R.ring(f.x, f.y, PLAT + 0.05, r * (0.3 + 1.6 * g), 5 * k + 1.5, C.fire, 1.8 * k); }
    },
    /* a cut ball of fire: swells, cools from white-hot to its own colour, and shrinks to nothing */
    puff(R, f, p, q, L) {
      const g = out(p), z = f.b * (p < 0.22 ? lerp(f.a / f.b, 1, out(p / 0.22)) : Math.pow(1 - (p - 0.22) / 0.78, 0.7)), hot = Math.max(0, 1 - p * 4), fire = f.col === C.fire, c = fire ? heat(p * 1.1) : mix3(f.col, WHITE, hot * 0.5), k = fire ? 0.3 + 0.12 * p : 0.52 + 0.24 * hot;
      if (z > 0.004) L.put(LF.puffModel(Math.floor(f.r0 * 3)), f.x + (f.vx || 0) * g, f.y + (f.vy || 0) * g, f.z + f.up * g, z, Q.axis(0.6, 0.48, 0.64, f.r0 * 6 + p * 2.6), [c[0] * k, c[1] * k, c[2] * k]);
    },
    bolt(R, f, p, q, L, c) {
      const step = Math.floor(f.t / 0.045), rr = LF.rng((f.r0 * 1e6 + step * 77) | 0), a = q * (0.7 + 0.3 * (step % 2)); rr();
      for (let i = 0; i < f.pts.length - 1; i++) {
        const A = f.pts[i], B = f.pts[i + 1], n = 6, dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], l = Math.hypot(dx, dy) || 1; let u = A;
        for (let j = 1; j <= n; j++) { const t = j / n, o = (rr() - 0.5) * l * 0.28 * Math.sin(t * Math.PI), v = [A[0] + dx * t - (dy / l) * o, A[1] + dy * t + (dx / l) * o, A[2] + dz * t + (rr() - 0.5) * 0.12]; if (j === n) { v[0] = B[0]; v[1] = B[1]; } R.line(u, v, 0.14, f.col || C.bolt, 1.1 * a, 10, 0.02, 5); R.line(u, v, 0.034, WHITE, 5.5 * a, 10, 0.01, 3); u = v; }
        R.glow(B[0], B[1], B[2], 0.4, f.col || C.bolt, 1.7 * a); L.light(B[0], B[1], 0.6, 1.6, f.col || C.bolt, 2.4 * a);
      }
    },
    drill(R, f, p, q, L, c) {
      const up = R.vis[f.layer] || 0, dn = R.vis[f.layer + 1] || 0, k = Math.max(up, dn), M = R.Ls[f.layer + 1]; if (k < 0.05) return;
      R.k = k; for (const [x, y] of f.pts) { const b = [x, y, 0.15 - c.gap]; R.line([f.x, f.y, -0.05], b, 0.13, C.gold, 1.6 * q * q, 10, 0.03, 5); R.line([f.x, f.y, -0.05], b, 0.04, WHITE, 5 * q * q, 10, 0.02, 4); }
      if (L) { R.k = up; R.glow(f.x, f.y, PLAT + 0.1, 0.75, C.gold, 1.4 * q); L.light(f.x, f.y, 0.5, 1.6, C.gold, 4 * q); }
      if (M) { R.z = M.z; R.k = dn; for (const [x, y] of f.pts) { R.glow(x, y, 0.2, 0.5 + 0.3 * p, C.gold, 2 * q); R.glow(x, y, 0.2, 0.22, WHITE, 4 * q * q); R.ring(x, y, 0.03, 0.2 + 0.6 * out(p), 4, C.gold, 1.8 * q); M.light(x, y, 0.6, 1.6, C.gold, 2.6 * q); } }
    },
    ring(R, f, p, q) { R.ring(f.x, f.y, (f.z || 0) + 0.03, lerp(f.a, f.b, out(p)), f.w || 3, f.col, (f.p || 1.4) * q, f.fill || 0); },
    beam(R, f, p, q, L, c) { const S = R.S, k = f.p * q * R.k, r = f.r * (0.6 + 0.4 * q); S.sprite(f.x, f.y, R.z + f.h / 2, [c.right[0] * r, c.right[1] * r, 0], [0, 0, f.h / 2], f.col[0] * k, f.col[1] * k, f.col[2] * k, 0, 10, 0.25, 3.2, 0); L.light(f.x, f.y, 0.5, 2, f.col, f.p * 3 * q); },
    snow(R, f, p, q) { const n = Math.round(34 * R.rich), b = R.box; for (let i = 0; i < n; i++) { const m = R.flakes[i % R.flakes.length]; R.glow(b.x0 + fract(m[0] + i * 0.31) * (b.x1 - b.x0), b.y0 + fract(m[1] + i * 0.17) * (b.y1 - b.y0), 0.3 + p * 1.2 * m[3], 0.1 + 0.1 * m[3], C.ice, 1.8 * Math.sin(Math.PI * Math.min(1, p * 1.2 + 0.08)), 0, 4); } },
    text(R, f, p, q, L, c) { const w = c.proj(f.x, f.y, R.z + 0.3), s = c.s; R.words.push({ s: f.s, x: w[0], y: w[1] - s * (0.55 + 0.7 * out(p)), size: clamp(s * f.size, 12, 30) * (p < 0.12 ? 1.35 - p * 2.9 : 1), hex: f.hex, a: Math.min(1, q * 2.2) * R.k }); },
  };

  const ON = {
    shot(R, v) {
      const t = v.t, q = R.gun(t), a = R.muzzle(t, q), sn = t.type === 'sniper', fl = t.type === 'flak', col = sn ? rgb('#5f9dff') : fl ? rgb('#ff5fa2') : rgb('#b6f03a'), b = [v.x1, v.y1, fl ? 0.6 : 0.25];
      q.aim = t.aim; q.kick = sn ? 0.16 : 0.09; q.side = -q.side;
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]), fly = Math.max(0.045, d / 34);
      R.add('flash', { layer: v.layer, x: a[0], y: a[1], z: a[2], r: sn ? 0.42 : 0.26, col, dur: 0.1, p: 1.5 });
      if (sn) { R.add('tracer', { layer: v.layer, tl: v.tl, a, b, beam: true, col, dur: 0.24 }); R.add('spark', { layer: v.tl, x: b[0], y: b[1], z: 0.28, col: v.crit ? C.gold : col, r: v.crit ? 0.62 : 0.4, crit: v.crit, dur: 0.26 }); R.embers(v.crit ? 8 : 5, v.tl, b[0], b[1], 0.3, v.crit ? C.gold : col); }
      else { R.add('tracer', { layer: v.layer, tl: v.tl, a, b, col, w: fl ? 0.085 : 0.07, len: Math.min(1, 0.8 / Math.max(0.2, d)), dur: fly }); R.add('spark', { layer: v.tl, x: b[0], y: b[1], z: b[2], col, r: fl ? 0.4 : 0.26, dur: 0.16, t: -fly }); }
      if (fl) for (let i = 0; i < 3 * R.rich; i++) R.add('puff', { layer: v.tl, x: b[0] + rnd(-0.18, 0.18), y: b[1] + rnd(-0.18, 0.18), z: 0.6, a: 0.03, b: rnd(0.07, 0.13), col, dur: 0.36, up: 0.08, t: -fly });
      if (v.crit) R.add('text', { layer: v.tl, x: v.x1, y: v.y1, s: 'CRIT', hex: '#ffd23f', size: 0.42, dur: 0.7 });
    },
    shoot(R, v) { const t = v.t, q = R.gun(t), a = R.muzzle(t, q); q.aim = t.aim; q.kick = 0.13; R.add('flash', { layer: t.layer, x: a[0], y: a[1], z: a[2], r: 0.5, col: C.fire, dur: 0.16, p: 1.7 }); for (let i = 0; i < 3 * R.rich; i++) R.add('puff', { layer: t.layer, x: a[0], y: a[1], z: a[2], a: 0.03, b: rnd(0.07, 0.12), col: C.fire, dur: 0.36, up: 0.25, vx: Math.cos(t.aim) * rnd(0.1, 0.6), vy: Math.sin(t.aim) * rnd(0.1, 0.6) }); },
    arc(R, v) { const t = v.t, li = v.layer, up = PLAT + LF.MUZZLE.arc[1] + (li - t.layer) * (R.c ? R.c.gap : DEEP); R.add('bolt', { layer: li, pts: [[t.x + 0.5, t.y + 0.5, up], ...v.pts.map((p) => [p[0], p[1], 0.28])], dur: 0.2 }); R.add('flash', { layer: t.layer, x: t.x + 0.5, y: t.y + 0.5, z: PLAT + LF.MUZZLE.arc[1], r: 0.5, col: C.bolt, dur: 0.18, p: 1.6 }); for (const p of v.pts) R.embers(3, li, p[0], p[1], 0.3, C.bolt); },
    drill(R, v) { const t = v.t; R.gun(t).plunge = 0.24; R.add('drill', { layer: t.layer, x: t.x + 0.5, y: t.y + 0.5, pts: v.pts, dur: 0.26 }); R.embers(5, t.layer, t.x + 0.5, t.y + 0.5, 0.25, C.gold, 2.4); for (const p of v.pts) R.embers(5, t.layer + 1, p[0], p[1], 0.2, C.gold); },
    boom(R, v) {
      const big = v.kind === 'strike', r = v.r, n = (big ? 13 : v.kind === 'mini' ? 3 : 7) * R.rich;
      R.add('boom', { layer: v.layer, x: v.x, y: v.y, r, big, p: big ? 1.3 : v.kind === 'mini' ? 0.45 : 1, dur: big ? 0.6 : 0.42 });
      for (let i = 0; i < n; i++) { const a = rnd(0, TAU), d = rnd(0.1, 0.75) * r; R.add('puff', { layer: v.layer, x: v.x + Math.cos(a) * d * 0.4, y: v.y + Math.sin(a) * d * 0.4, z: 0.2, vx: Math.cos(a) * d, vy: Math.sin(a) * d, a: r * 0.08, b: r * rnd(0.15, 0.27), col: C.fire, up: rnd(0.15, big ? 1.1 : 0.55), dur: rnd(0.34, big ? 0.8 : 0.56) }); }
      R.burst(big ? 12 : 5, v.layer, v.x, v.y, 0.15, rgb('#ff9a3d'), { v: big ? 4 : 2.6, up: big ? 5 : 3.6, s: big ? 1.3 : 0.9 }); R.embers(big ? 16 : 7, v.layer, v.x, v.y, 0.2, C.hot, big ? 5 : 3.6);
      if (big) { R.jolt(0.55); R.split = R.reduced ? 0 : 0.006; } else if (v.kind === 'mortar' && R.vis[v.layer] > 0.5) R.jolt(0.07);
    },
    kill(R, v) {
      const D = LF.ENEMIES[v.type], col = rgb(D.color), z = D.air ? 0.55 : 0.2;
      R.add('flash', { layer: v.layer, x: v.x, y: v.y, z, r: v.boss ? 2 : 0.6, col, dur: v.boss ? 0.5 : 0.2, p: v.boss ? 2 : 1.3 }); R.add('ring', { layer: v.layer, x: v.x, y: v.y, z: 0, a: 0.15, b: v.boss ? 2.4 : 0.62, col, w: v.boss ? 7 : 3, p: 1.5, dur: v.boss ? 0.6 : 0.3 });
      R.burst(v.boss ? 26 : 7, v.layer, v.x, v.y, z, col, { v: v.boss ? 4.4 : 2.3, up: v.boss ? 5.5 : 3, s: v.boss ? 1.9 : 1.15, d: v.boss ? 1.1 : 0.7 });
      if (v.also) for (const [x, y, li] of v.also) { R.add('flash', { layer: li, x, y, z, r: v.boss ? 1.4 : 0.5, col, dur: 0.3, p: 1.3 }); R.add('ring', { layer: li, x, y, z: 0, a: 0.15, b: v.boss ? 1.8 : 0.6, col, w: 3, p: 1.5, dur: 0.4 }); R.burst(v.boss ? 12 : 5, li, x, y, z, col, { v: 2.4, up: 3 }); }
      if (v.boss) { R.add('text', { layer: v.layer, x: v.x, y: v.y, s: '+' + v.coins, hex: '#ffc94a', size: 0.62, dur: 1.2 }); R.burst(10, v.layer, v.x, v.y, 0.4, WHITE, { m: LF.coinModel(), s: 0.24, v: 2.6, up: 6, d: 1.1 }); R.jolt(0.7); R.split = R.reduced ? 0 : 0.007; }
    },
    pulse(R, v) { const t = v.t, ice = t.type === 'frost'; R.add('ring', { layer: t.layer, x: t.x + 0.5, y: t.y + 0.5, z: PLAT, a: 0.3, b: t.s.range, col: ice ? C.ice : C.teal, w: 1.8, p: ice ? 0.5 : 0.8, fill: 0.1, dur: 0.8 }); },
    fall(R, v) { const col = rgb(LF.LAYER_COLORS[v.to] || '#ffffff'); R.add('ring', { layer: v.layer, x: v.x, y: v.y, a: 0.62, b: 0.2, col, w: 5, p: 1.8, dur: 0.34 }); if (v.why === 'dive') R.burst(9, v.layer, v.x, v.y, 0.1, rgb(LF.ENEMIES.diver.color), { v: 2.4 }); else if (v.why === 'cargo') R.burst(4, v.layer, v.x, v.y, 0.5, rgb(LF.ENEMIES.carrier.color), { v: 1.6 }); },
    land(R, v) { const col = layerRgb(v.up ? v.layer + 1 : v.layer - 1); R.add('ring', { layer: v.layer, x: v.x, y: v.y, a: 0.2, b: 0.85, col, w: 5, p: 1.8, dur: 0.36 }); R.add('beam', { layer: v.layer, x: v.x, y: v.y, r: 0.36, h: 3, col, p: 0.8, dur: 0.3 }); R.embers(5, v.layer, v.x, v.y, 0.08, mix3(col, WHITE, 0.3), 2.2); },
    dive(R, v) { R.add('ring', { layer: v.layer, x: v.x, y: v.y, a: 0.2, b: 0.8, col: rgb(LF.ENEMIES.diver.color), w: 4, dur: 0.4 }); },
    hold(R, v) { R.add('ring', { layer: v.layer, x: v.x, y: v.y, a: 0.7, b: 0.45, col: C.teal, w: 4, p: 1.8, dur: 0.3 }); },
    /* a Jammer or Interrupt stops some towers */
    jam(R, v) {
      const col = v.boss ? C.amber : C.stat, z = v.boss ? 0.5 : 0.38;
      if (v.boss) { R.add('ring', { layer: v.layer, x: v.x, y: v.y, z: PLAT, a: 0.4, b: v.r, col, w: 9, p: 2.6, fill: 0.2, dur: 0.5 }); R.add('flash', { layer: v.layer, x: v.x, y: v.y, z: 0.5, r: 1.5, col, dur: 0.3, p: 1.6 }); if (R.vis[v.layer] > 0.5) R.jolt(0.3); }
      for (const t of v.ts) { R.add('bolt', { layer: v.layer, col, pts: [[v.x, v.y, z], [t.x + 0.5, t.y + 0.5, PLAT + 0.4]], dur: 0.32 }); R.embers(5, v.layer, t.x + 0.5, t.y + 0.5, PLAT + 0.4, C.stat, 2.4); }
    },
    /* a plate comes off a Plated */
    plate(R, v) { R.burst(v.n, v.layer, v.x, v.y, 0.25, WHITE, { m: LF.plateBit(), s: 1, v: 2.6, up: 4.2, d: 0.8 }); R.embers(3, v.layer, v.x, v.y, 0.25, C.gold, 2.6); if (!v.left) R.add('ring', { layer: v.layer, x: v.x, y: v.y, a: 0.2, b: 0.6, col: C.red, w: 3, p: 1.8, dur: 0.3 }); },
    /* Firmwall's shell breaks, and grows back */
    crack(R, v) { const r = LF.ENEMIES.firmwall.cover; R.add('ring', { layer: v.layer, x: v.x, y: v.y, z: 0.02, a: r * 0.8, b: r * 1.7, col: C.shell, w: 9, p: 2.4, dur: 0.5 }); R.add('flash', { layer: v.layer, x: v.x, y: v.y, z: 0.6, r: 2.2, col: C.shell, dur: 0.35, p: 1.8 }); for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; R.burst(3, v.layer, v.x + Math.cos(a) * r * 0.8, v.y + Math.sin(a) * r * 0.8, 0.5, C.shell, { v: 2.8, up: 3.6, s: 1.7, d: 0.9 }); } if (R.vis[v.layer] > 0.5) R.jolt(0.35); },
    shell(R, v) { R.add('ring', { layer: v.layer, x: v.x, y: v.y, z: 0.02, a: 0.3, b: LF.ENEMIES.firmwall.cover, col: C.shell, w: 7, p: 2.2, fill: 0.2, dur: 0.45 }); },
    /* the real Eigen is on another layer now: the arrow says which */
    jump(R, v) { const col = rgb(LF.ENEMIES.eigen.color); for (const [li, x, y] of [[v.layer, v.x, v.y], [v.to, v.x1, v.y1]]) { R.add('beam', { layer: li, x, y, r: 0.6, h: 6, col, p: 1.8, dur: 0.6 }); R.add('ring', { layer: li, x, y, z: 0.03, a: 0.4, b: 2.2, col, w: 8, p: 2.2, dur: 0.6 }); R.burst(10, li, x, y, 0.7, col, { v: 3.4, up: 4 }); } R.add('text', { layer: v.layer, x: v.x, y: v.y, s: (v.to > v.layer ? '\u25BC' : '\u25B2') + (v.to + 1), hex: LF.LAYER_COLORS[v.to], size: 0.8, dur: 1.6 }); R.jolt(0.35); },
    gate(R, v) { R.add('ring', { layer: v.layer, x: v.x, y: v.y, z: 0.05, a: v.open ? 0.4 : 0.85, b: v.open ? 0.9 : 0.42, col: v.open ? layerRgb(v.to) : C.shut, w: 4, p: 1.5, dur: 0.34 }); },
    heal(R, v) { R.add('ring', { layer: v.layer, x: v.x, y: v.y, z: 0.02, a: 0.2, b: 1.6, col: C.green, w: 2.2, p: 1, fill: 0.22, dur: 0.55 }); },
    leak(R, v, g) { const q = g.layers[v.layer].core, x = q ? q.x + 0.5 : v.x, y = q ? q.y + 0.5 : v.y; R.hurt = 1; R.add('ring', { layer: v.layer, x, y, z: PLAT, a: 0.3, b: 2.6, col: C.red, w: 8, p: 2.4, dur: 0.6 }); R.add('text', { layer: v.layer, x, y, s: '-' + v.n, hex: '#ff5a6a', size: 0.6, dur: 1 }); R.burst(8, v.layer, x, y, 0.5, C.violet, { v: 3 }); R.jolt(v.boss ? 0.8 : 0.35); R.tint([1, 0.015, 0.06], v.boss ? 1.4 : 0.8); },
    build(R, v) { const t = v.t, col = rgb(LF.TOWERS[t.type].color), x = t.x + 0.5, y = t.y + 0.5; R.gun(t).born = 0; R.add('ring', { layer: t.layer, x, y, z: PLAT, a: 0.75, b: 0.45, col, w: 5, p: 2, dur: 0.4 }); R.add('beam', { layer: t.layer, x, y, r: 0.42, h: 2.4, col, p: 0.7, dur: 0.42 }); R.embers(8, t.layer, x, y, PLAT + 0.1, col, 2.6); },
    upgrade(R, v) { R.gun(v.t).up = { t: 0, lv: v.t.lv }; },
    sell(R, v) { const t = v.t, col = rgb(LF.TOWERS[t.type].color), x = t.x + 0.5, y = t.y + 0.5; R.burst(12, t.layer, x, y, 0.45, col, { v: 2.6, up: 3.6, s: 1.2 }); R.burst(4, t.layer, x, y, 0.4, WHITE, { m: LF.coinModel(), s: 0.2, v: 1, up: 5.4, d: 0.8 }); R.add('flash', { layer: t.layer, x, y, z: 0.5, r: 0.8, col, dur: 0.25, p: 1.2 }); },
    wave(R, v, g) { for (const q of R.spots[0].gates) { const x = q.x + 0.5, y = q.y + 0.5; R.add('ring', { layer: 0, x, y, a: 0.3, b: v.boss ? 3 : 1.4, col: C.red, w: v.boss ? 9 : 5, p: 2, dur: v.boss ? 0.9 : 0.5 }); R.add('beam', { layer: 0, x, y, r: v.boss ? 0.8 : 0.45, h: v.boss ? 5 : 3, col: C.red, p: 0.9, dur: 0.6 }); } if (v.boss) { R.jolt(0.45); R.tint([1, 0.015, 0.06], 0.8); } },
    ability(R, v, g) {
      const li = v.o.layer;
      if (v.name === 'freeze') { const b = R.box; R.add('ring', { layer: li, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: PLAT, a: 0.5, b: 11, col: C.ice, w: 16, p: 1.8, dur: 0.75 }); R.add('snow', { layer: li, dur: 1.3 }); R.tint([0.05, 0.42, 1], 0.9); }
      else if (v.name === 'collapse') { const b = R.box; for (let i = 0; i < g.nL; i++) R.add('ring', { layer: i, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: PLAT, a: 10, b: 0.4, col: C.violet, w: 12, p: 1.8, dur: 0.7, t: -i * 0.08 }); R.tint([0.3, 0.06, 1], 0.9); R.jolt(0.3); }
      else if (v.name === 'seal') { const q = v.o.via, x = q.x + 0.5, y = q.y + 0.5; R.add('ring', { layer: li, x, y, a: 0.4, b: 1.2, col: C.cyan, w: 6, p: 2, dur: 0.4, t: -0.2 }); R.jolt(0.12); }
    },
  };
  LF.Renderer = Renderer;
})(window.LF);
