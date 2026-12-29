/* Layerfall - every solid thing in the game, built from cut faces in code: towers, enemies, crystals, stone boards.
   Units are board tiles. z is up; a turret points along +x. Colours come from data.js. */
(function (LF) {
  'use strict';
  const TAU = Math.PI * 2, { cross, norm } = LF.vec, A = LF.Art, Q = LF.Q;
  const PLAT = (LF.PLAT = 0.2); // how far platforms stand above the road

  /* ---------- outlines ---------- */
  const reg = (n, r, rot) => Array.from({ length: n }, (_, i) => { const a = (rot || 0) + (i * TAU) / n; return [Math.cos(a) * r, Math.sin(a) * r]; });
  const star = (n, R, r, rot) => Array.from({ length: n * 2 }, (_, i) => { const a = (rot || 0) + (i * Math.PI) / n, q = i % 2 ? r : R; return [Math.cos(a) * q, Math.sin(a) * q]; });
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  /* move every edge out by d (in when negative) */
  function offset(pts, d) {
    const n = pts.length; let area = 0;
    for (let i = 0; i < n; i++) { const [a, b] = pts[i], [c, e] = pts[(i + 1) % n]; area += a * e - c * b; }
    const s = area > 0 ? 1 : -1, nrm = pts.map((p, i) => { const q = pts[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [(s * dy) / l, (-s * dx) / l]; });
    return pts.map((p, i) => { const a = nrm[(i + n - 1) % n], b = nrm[i], k = d / Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k]; });
  }

  /* ---------- the builder ---------- */
  class Model {
    constructor() { this.d = []; this.M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; this.stack = []; this.flap = 0; this.fade = null; this.paint('#808080'); }
    /* glow 0-1 (lights up by itself), gloss 0-1, polish 0-1 (boards only: a soft band of light slides over it as you move), tint 0-1 (how much takes the colour given when drawn) */
    paint(hex, glow, gloss, polish, tint) { const n = parseInt(hex.slice(1), 16); this.c = [(n >> 16) & 255, (n >> 8) & 255, n & 255, Math.round((tint || 0) * 255)]; this.k = [glow || 0, polish || 0, gloss === undefined ? 0.4 : gloss]; return this; }
    get empty() { return !this.d.length; }
    mul(T) { const M = this.M, o = new Array(12); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = M[r * 4] * T[c] + M[r * 4 + 1] * T[4 + c] + M[r * 4 + 2] * T[8 + c] + (c === 3 ? M[r * 4 + 3] : 0); this.M = o; return this; }
    move(x, y, z) { return this.mul([1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]); }
    turn(a) { const c = Math.cos(a), s = Math.sin(a); return this.mul([c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]); }
    /* lean towards +x */
    lean(a) { const c = Math.cos(a), s = Math.sin(a); return this.mul([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]); }
    /* lean towards +y */
    roll(a) { const c = Math.cos(a), s = Math.sin(a); return this.mul([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0]); }
    size(x, y, z) { return this.mul([x, 0, 0, 0, 0, y === undefined ? x : y, 0, 0, 0, 0, z === undefined ? x : z, 0]); }
    at(fn) { this.stack.push(this.M); fn(this); this.M = this.stack.pop(); return this; }
    ring(n, fn, rot) { for (let i = 0; i < n; i++) this.at(() => { this.turn((rot || 0) + (i * TAU) / n); fn(i); }); return this; }
    both(fn) { this.at(() => fn(1)); this.at(() => { this.size(1, -1, 1); fn(-1); }); return this; }
    pt(p) { const M = this.M; return [M[0] * p[0] + M[1] * p[1] + M[2] * p[2] + M[3], M[4] * p[0] + M[5] * p[1] + M[6] * p[2] + M[7], M[8] * p[0] + M[9] * p[1] + M[10] * p[2] + M[11]]; }
    /* one triangle, facing away from `from` (a point inside the shape) */
    tri(a, b, c, from, ao) {
      const p = this.pt(a), q = this.pt(b), r = this.pt(c), f = this.pt(from);
      let n = cross([q[0] - p[0], q[1] - p[1], q[2] - p[2]], [r[0] - p[0], r[1] - p[1], r[2] - p[2]]);
      if (Math.hypot(n[0], n[1], n[2]) < 1e-9) return;
      n = norm(n); if ((p[0] - f[0]) * n[0] + (p[1] - f[1]) * n[1] + (p[2] - f[2]) * n[2] < 0) n = [-n[0], -n[1], -n[2]];
      [p, q, r].forEach((v, i) => { const s = ao ? ao[i] : 1, h = this.fade ? this.fade(v[0], v[1], v[2]) : 1; this.d.push(v[0], v[1], v[2], n[0], n[1], n[2], this.flap, this.c[0], this.c[1], this.c[2], this.c[3], this.k[0], s * h, this.k[1], this.k[2]); });
    }
    quad(a, b, c, d, from, ao) { this.tri(a, b, c, from, ao && [ao[0], ao[1], ao[2]]); this.tri(a, c, d, from, ao && [ao[0], ao[2], ao[3]]); }
    /* a flat face from a loop of points, fanned from its middle, optionally lifted into a low pyramid */
    cap(pts, z, lift, from) { const n = pts.length, m = [0, 0]; for (const p of pts) { m[0] += p[0] / n; m[1] += p[1] / n; } const o = [m[0], m[1], z + (lift || 0)]; for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; this.tri([p[0], p[1], z], [q[0], q[1], z], o, from); } }
    skirt(a, za, b, zb, from) { const n = a.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad([a[i][0], a[i][1], za], [a[j][0], a[j][1], za], [b[j][0], b[j][1], zb], [b[i][0], b[i][1], zb], from); } }
    /* an outline pulled up from z0 to z1, with a cut edge `bev` wide and a top that rises `lift` more */
    prism(pts, z0, z1, bev, lift) {
      const n = pts.length, m = [0, 0]; for (const p of pts) { m[0] += p[0] / n; m[1] += p[1] / n; }
      const from = [m[0], m[1], (z0 + z1) / 2], b = bev || 0, top = b ? offset(pts, -b) : pts, zb = z1 - b * 0.8;
      this.skirt(pts, z0, pts, b ? zb : z1, from); if (b) this.skirt(pts, zb, top, z1, from); this.cap(top, z1, lift, from); return this;
    }
    box(x0, y0, z0, x1, y1, z1, bev, lift) { return this.prism(rect(Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)), z0, z1, bev, lift); }
    /* rings of points at different heights, each turned half a step: the facets of a cut gem */
    gem(n, rows, rot, open) {
      const R = rows.map(([r, z], k) => reg(n, r, (rot || 0) + (k * Math.PI) / n).map((p) => [p[0], p[1], z])), from = [0, 0, (rows[0][1] + rows[rows.length - 1][1]) / 2];
      for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < n; i++) { const a = R[k], b = R[k + 1], j = (i + 1) % n; this.tri(a[i], a[j], b[i], from); this.tri(b[i], b[j], a[j], from); }
      if (!open) { const L = rows.length - 1; if (rows[L][0] > 0.001) this.cap(R[L], rows[L][1], 0, from); if (rows[0][0] > 0.001) this.cap(R[0], rows[0][1], 0, from); }
      return this;
    }
    /* a round bar from a to b */
    tube(a, b, ra, rb, n, open) {
      const w = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), u = norm(cross(Math.abs(w[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], w)), v = cross(w, u), P = (o, r) => Array.from({ length: n }, (_, i) => { const t = ((i + 0.5) * TAU) / n, c = Math.cos(t) * r, s = Math.sin(t) * r; return [o[0] + u[0] * c + v[0] * s, o[1] + u[1] * c + v[1] * s, o[2] + u[2] * c + v[2] * s]; });
      const p = P(a, ra), q = P(b, rb), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (ra > 0.001) this.tri(p[i], p[j], q[i], mid); if (rb > 0.001) this.tri(q[i], q[j], p[j], mid); if (rb > 0.001 && !open) this.tri(q[i], q[j], b, mid); if (ra > 0.001 && !open) this.tri(p[i], p[j], a, mid); }
      return this;
    }
    /* a flat ring between two outlines with the same number of corners */
    collar(outer, inner, z0, z1, bev) {
      const n = outer.length, b = bev || 0, o2 = b ? offset(outer, -b) : outer, i2 = b ? offset(inner, b) : inner;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, mx = (outer[i][0] + outer[j][0] + inner[i][0] + inner[j][0]) / 4, my = (outer[i][1] + outer[j][1] + inner[i][1] + inner[j][1]) / 4, from = [mx, my, (z0 + z1) / 2], P = (p, z) => [p[0], p[1], z];
        this.quad(P(outer[i], z0), P(outer[j], z0), P(outer[j], z1 - b), P(outer[i], z1 - b), from); this.quad(P(inner[i], z0), P(inner[j], z0), P(inner[j], z1 - b), P(inner[i], z1 - b), from);
        if (b) { this.quad(P(outer[i], z1 - b), P(outer[j], z1 - b), P(o2[j], z1), P(o2[i], z1), from); this.quad(P(inner[i], z1 - b), P(inner[j], z1 - b), P(i2[j], z1), P(i2[i], z1), from); }
        this.quad(P(o2[i], z1), P(o2[j], z1), P(i2[j], z1), P(i2[i], z1), from);
      }
      return this;
    }
    /* a chunky hoop lying flat: R across, r thick */
    hoop(R, r, z, n, m) {
      const P = (i, k) => { const a = (i * TAU) / n, t = (k * TAU) / m, q = R + Math.cos(t) * r; return [Math.cos(a) * q, Math.sin(a) * q, z + Math.sin(t) * r]; };
      for (let i = 0; i < n; i++) { const a = ((i + 0.5) * TAU) / n, from = [Math.cos(a) * R, Math.sin(a) * R, z]; for (let k = 0; k < m; k++) this.quad(P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1), from); }
      return this;
    }
    ball(r, x, y, z) {
      const t = 1.618, k = r / Math.hypot(1, t), v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((p) => [x + p[0] * k, y + p[1] * k, z + p[2] * k]);
      for (const [a, b, c] of [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]) this.tri(v[a], v[b], v[c], [x, y, z]);
      return this;
    }
    /* a crystal standing up: n sides, r wide, h tall, pointed for the last part */
    crystal(n, r, h, tip, rot) { const a = reg(n, r * 0.8, rot), b = reg(n, r, rot), from = [0, 0, h * 0.4], z = h * (1 - (tip || 0.35)); this.skirt(a, 0, b, z, from); for (let i = 0; i < n; i++) this.tri([b[i][0], b[i][1], z], [b[(i + 1) % n][0], b[(i + 1) % n][1], z], [r * 0.18, r * 0.1, h], from); return this; }
    pack() {
      const n = this.d.length / 15, buf = new ArrayBuffer(n * 24), f = new Float32Array(buf), b = new Int8Array(buf), u = new Uint8Array(buf), d = this.d, B = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
      for (let i = 0; i < n; i++) {
        const s = i * 15, o = i * 24;
        f[o / 4] = d[s]; f[o / 4 + 1] = d[s + 1]; f[o / 4 + 2] = d[s + 2];
        for (let k = 0; k < 4; k++) { b[o + 12 + k] = Math.round(Math.max(-1, Math.min(1, d[s + 3 + k])) * 127); u[o + 16 + k] = d[s + 7 + k]; }
        for (let k = 0; k < 4; k++) u[o + 20 + k] = B(d[s + 11 + k]);
      }
      return { buf, n };
    }
  }
  LF.Model = Model;

  /* ---------- towers ---------- */
  const INK = '#1b1e26', IRON = '#343945', STEEL = '#6b7488', PALE = '#b9c3d6', GOLD = '#ffbf2e';
  const lift = (h) => (x, y, z) => Math.min(1, 0.45 + z * h); // darker where a thing meets the floor
  const lit = (hex, k) => A.shade(hex, k);

  /* Each upgrade adds one piece, with a name. They are listed for levels 2 to 10. */
  LF.PIECES = {
    pulse: ['Power pack', 'Left wing', 'Right wing', 'Side guns', 'Barrel ring', 'Shoulder cells', 'Crest', 'Cooling rings', 'Gold collar'],
    sniper: ['Scope', 'Muzzle brake', 'Left brace', 'Right brace', 'Tail weight', 'Light rail', 'Charge rings', 'Winglets', 'Gold spine'],
    mortar: ['Left shells', 'Right shells', 'Heavy muzzle', 'Pistons', 'Blast shield', 'Ground feet', 'Heat vents', 'Second tube', 'Gold band'],
    frost: ['First spike', 'Second spike', 'Third spike', 'Fourth spike', 'Fifth spike', 'Sixth spike', 'Floating shards', 'Tall core', 'Gold star'],
    arc: ['First pylon', 'Second pylon', 'Third pylon', 'Wide coil', 'First fin', 'Second fin', 'Third fin', 'Storm crown', 'Gold hoop'],
    flak: ['Left drum', 'Right drum', 'Left gun', 'Right gun', 'Radar', 'Armour wings', 'Flash rings', 'Top guns', 'Gold sights'],
    drill: ['Left motor', 'Right motor', 'Cutter ring', 'Exhausts', 'Brace ring', 'Side bits', 'Heat fins', 'Beacons', 'Gold gear'],
    anchor: ['Chain', 'First barb', 'Second barb', 'Third barb', 'Fourth barb', 'Weight ring', 'High hub', 'Beacon', 'Gold hoop'],
    miner: ['Side cutter', 'Left hopper', 'Right hopper', 'Lamps', 'Roll cage', 'Second saw', 'Fuel tanks', 'Mast', 'Gold teeth'],
  };
  /* where shots leave from: forward, up. */
  LF.MUZZLE = { pulse: [0.52, 0.24], sniper: [0.88, 0.24], mortar: [0.26, 0.62], arc: [0, 0.62], flak: [0.5, 0.36], drill: [0, 0.1], frost: [0, 0.5], anchor: [0, 0.4], miner: [0, 0.3] };

  /* b: stays put, h: turns to aim, s: spins by itself. on(level) says whether that level's piece belongs. */
  const TOWER = {
    pulse(b, h, s, on, C) {
      if (on(1)) {
        b.paint(IRON, 0, 0.3).prism(reg(8, 0.42, TAU / 16), 0, 0.07, 0.03);
        b.paint(C, 0.5, 0.2).collar(reg(8, 0.375, TAU / 16), reg(8, 0.345, TAU / 16), 0.06, 0.082);
        h.paint(C, 0, 0.55).gem(8, [[0.3, 0.06], [0.36, 0.17], [0.2, 0.33]]);
        h.paint(lit(C, 0.45), 0.42, 0.6).gem(6, [[0.12, 0.31], [0.15, 0.37], [0.07, 0.43]]);
        h.paint(STEEL, 0, 0.5).tube([0.16, 0, 0.22], [0.5, 0, 0.22], 0.085, 0.075, 8);
        h.paint(INK, 0, 0.4).tube([0.44, 0, 0.22], [0.53, 0, 0.22], 0.105, 0.095, 8); h.paint(C, 0.85).tube([0.53, 0, 0.22], [0.535, 0, 0.22], 0.055, 0.05, 8);
      }
      if (on(2)) { h.paint(IRON, 0, 0.4).box(-0.5, -0.16, 0.08, -0.27, 0.16, 0.3, 0.035); h.paint(C, 0.75); for (const y of [-0.09, 0, 0.09]) h.box(-0.45, y - 0.022, 0.3, -0.31, y + 0.022, 0.315); }
      const wing = (k) => { h.at(() => { h.size(1, k, 1); h.paint(lit(C, -0.12), 0, 0.5).prism([[-0.24, 0.2], [0.18, 0.26], [0.3, 0.42], [0.02, 0.46], [-0.3, 0.38]], 0.1, 0.2, 0.03, 0.02); h.paint(PALE, 0, 0.6).prism([[0.02, 0.4], [0.24, 0.39], [0.29, 0.42], [0.02, 0.455]], 0.19, 0.22); }); };
      if (on(3)) wing(-1);
      if (on(4)) wing(1);
      if (on(5)) h.both(() => { h.paint(STEEL, 0, 0.5).tube([0.1, 0.17, 0.2], [0.42, 0.17, 0.2], 0.05, 0.045, 6); h.paint(C, 0.8).tube([0.42, 0.17, 0.2], [0.45, 0.17, 0.2], 0.03, 0.028, 6); });
      if (on(6)) h.paint(PALE, 0, 0.7).tube([0.28, 0, 0.22], [0.37, 0, 0.22], 0.12, 0.12, 8);
      if (on(7)) h.both(() => { h.at(() => { h.move(-0.06, 0.32, 0.2); h.paint(IRON, 0, 0.5).prism(reg(6, 0.1), 0, 0.07, 0.02); h.paint(C, 0.7, 0.6).gem(6, [[0.06, 0.07], [0.07, 0.1], [0.03, 0.14]]); }); });
      if (on(8)) h.at(() => { h.paint(lit(C, 0.3), 0.12, 0.6); const p = [[-0.3, 0.2], [-0.2, 0.55], [0.02, 0.4], [0.08, 0.3]]; for (const y of [1]) { const q = p.map((v) => [v[0], 0.028 * y, v[1]]), r = p.map((v) => [v[0], -0.028 * y, v[1]]), f = [-0.12, 0, 0.35]; for (let i = 1; i < 3; i++) { h.tri(q[0], q[i], q[i + 1], f); h.tri(r[0], r[i], r[i + 1], f); } for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; h.quad(q[i], q[j], r[j], r[i], f); } } });
      if (on(9)) { h.paint('#ffffff', 0.5); for (const x of [0.22, 0.4]) h.at(() => { h.move(x, 0, 0.22).lean(Math.PI / 2); h.hoop(0.115, 0.018, 0, 10, 4); }); }
      if (on(10)) { h.paint(GOLD, 0.12, 0.9).collar(reg(8, 0.385), reg(8, 0.33), 0.12, 0.2, 0.015); h.tube([0.5, 0, 0.22], [0.57, 0, 0.22], 0.115, 0.1, 8, true); }
    },
    sniper(b, h, s, on, C) {
      if (on(1)) {
        b.paint(IRON, 0, 0.3).prism(reg(6, 0.4), 0, 0.06, 0.03); b.paint(C, 0.5).collar(reg(6, 0.35), reg(6, 0.32), 0.055, 0.075);
        h.paint(C, 0, 0.6).prism([[0.3, 0.08], [0.02, 0.27], [-0.42, 0.11], [-0.42, -0.11], [0.02, -0.27], [0.3, -0.08]], 0.06, 0.24, 0.075, 0.075);
        h.paint(PALE, 0, 0.7).tube([0.18, 0, 0.23], [0.8, 0, 0.23], 0.05, 0.036, 8);
        h.paint(INK, 0, 0.5).tube([0.76, 0, 0.23], [0.88, 0, 0.23], 0.058, 0.055, 6); h.paint(C, 0.9).tube([0.88, 0, 0.23], [0.885, 0, 0.23], 0.032, 0.03, 6);
        h.paint(INK, 0, 0.5).box(-0.34, -0.05, 0.26, -0.12, 0.05, 0.31, 0.02);
      }
      if (on(2)) { h.paint(INK, 0, 0.6).tube([-0.12, 0, 0.42], [0.18, 0, 0.42], 0.055, 0.065, 8); h.paint('#8fe9ff', 0.8).tube([0.18, 0, 0.42], [0.187, 0, 0.42], 0.05, 0.045, 8); h.paint(STEEL).box(-0.02, -0.025, 0.28, 0.05, 0.025, 0.38); }
      if (on(3)) { h.paint(C, 0, 0.6).prism([[0.84, 0.05], [0.99, 0.12], [1.0, 0.07], [0.9, 0], [1.0, -0.07], [0.99, -0.12], [0.84, -0.05]], 0.2, 0.26, 0.015); }
      const brace = (k) => h.at(() => { h.size(1, k, 1); h.paint(lit(C, -0.25), 0, 0.5).prism([[0.04, 0.2], [0.14, 0.27], [-0.02, 0.46], [-0.24, 0.42], [-0.22, 0.2]], 0.07, 0.15, 0.025, 0.015); h.paint(PALE, 0, 0.7).prism([[-0.03, 0.405], [-0.03, 0.445], [-0.22, 0.41], [-0.21, 0.38]], 0.14, 0.17); });
      if (on(4)) brace(-1);
      if (on(5)) brace(1);
      if (on(6)) { h.paint(STEEL, 0, 0.6).box(-0.58, -0.1, 0.09, -0.4, 0.1, 0.27, 0.035); h.paint(C, 0.7).box(-0.53, -0.06, 0.27, -0.46, 0.06, 0.28); }
      if (on(7)) h.paint(lit(C, 0.4), 0.72).box(0.24, -0.016, 0.275, 0.74, 0.016, 0.3);
      if (on(8)) { h.paint('#d8f0ff', 0.7); for (const x of [0.36, 0.5, 0.64]) h.at(() => { h.move(x, 0, 0.23).lean(Math.PI / 2); h.hoop(0.095, 0.016, 0, 10, 4); }); }
      if (on(9)) h.both(() => { h.paint(lit(C, 0.25), 0, 0.6); const f = [-0.36, 0.2, 0.28], p = [[-0.46, 0.09, 0.2], [-0.2, 0.09, 0.22], [-0.42, 0.32, 0.4], [-0.52, 0.32, 0.4]]; h.quad(p[0], p[1], p[2], p[3], [f[0], f[1], f[2] - 0.2]); h.quad(p[0].map((v, i) => v - (i === 2 ? 0.03 : 0)), p[1].map((v, i) => v - (i === 2 ? 0.03 : 0)), p[2], p[3], [f[0], f[1], f[2] + 0.2]); });
      if (on(10)) { h.paint(GOLD, 0.12, 0.9).prism([[0.2, 0.02], [-0.02, 0.06], [-0.4, 0.03], [-0.4, -0.03], [-0.02, -0.06], [0.2, -0.02]], 0.29, 0.345, 0.012); h.tube([0.7, 0, 0.23], [0.76, 0, 0.23], 0.065, 0.06, 8); }
    },
    mortar(b, h, s, on, C) {
      if (on(1)) {
        b.paint(IRON, 0, 0.3).prism(reg(6, 0.46, TAU / 12), 0, 0.1, 0.04); b.paint(C, 0.45).collar(reg(6, 0.41, TAU / 12), reg(6, 0.375, TAU / 12), 0.09, 0.115);
        h.paint(C, 0, 0.55).gem(6, [[0.36, 0.09], [0.39, 0.19], [0.26, 0.29]]);
        h.both(() => h.paint(STEEL, 0, 0.5).prism([[-0.18, 0.2], [0.14, 0.2], [0.08, 0.3], [-0.12, 0.3]], 0.2, 0.46, 0.03));
        h.at(() => { h.move(-0.1, 0, 0.26).lean(0.62); h.paint(lit(C, 0.08), 0, 0.6).tube([0, 0, -0.04], [0, 0, 0.36], 0.18, 0.2, 10); h.paint(INK, 0, 0.5).tube([0, 0, 0.32], [0, 0, 0.42], 0.23, 0.225, 10); h.paint('#0a0b0f', 0, 0.1).tube([0, 0, 0.42], [0, 0, 0.423], 0.17, 0.165, 10); h.paint('#ff7a1f', 0.72).tube([0, 0, 0.423], [0, 0, 0.425], 0.1, 0.09, 10); });
      }
      const shells = (k) => h.at(() => { h.size(1, k, 1); h.paint(INK).box(-0.36, 0.3, 0.1, -0.04, 0.46, 0.16, 0.02); for (const x of [-0.28, -0.12]) h.at(() => { h.move(x, 0.38, 0.15); h.paint(PALE, 0, 0.8).tube([0, 0, 0], [0, 0, 0.14], 0.055, 0.055, 7); h.paint(C, 0.35, 0.6).gem(7, [[0.055, 0.14], [0.045, 0.2], [0.004, 0.27]], 0, true); }); });
      if (on(2)) shells(-1);
      if (on(3)) shells(1);
      const tube = (fn) => h.at(() => { h.move(-0.1, 0, 0.26).lean(0.62); fn(); });
      if (on(4)) tube(() => { h.paint(PALE, 0, 0.8).collar(reg(10, 0.275), reg(10, 0.2), 0.34, 0.43, 0.02); });
      if (on(5)) h.both(() => { h.paint(PALE, 0, 0.8).tube([0.2, 0.17, 0.2], [0.1, 0.19, 0.5], 0.03, 0.03, 6); h.paint(IRON).tube([0.24, 0.17, 0.12], [0.17, 0.18, 0.32], 0.05, 0.05, 6); });
      if (on(6)) { h.paint(lit(C, -0.2), 0, 0.5); const f = [-0.2, 0, 0.3]; for (const [y0, y1, x0, x1] of [[-0.3, -0.11, -0.3, -0.42], [-0.11, 0.11, -0.42, -0.42], [0.11, 0.3, -0.42, -0.3]]) { h.quad([x0, y0, 0.12], [x1, y1, 0.12], [x1 - 0.06, y1, 0.44], [x0 - 0.06, y0, 0.44], f); h.quad([x0 + 0.03, y0, 0.12], [x1 + 0.03, y1, 0.12], [x1 - 0.06, y1, 0.44], [x0 - 0.06, y0, 0.44], [-0.9, 0, 0.3]); } }
      if (on(7)) b.ring(4, () => { b.paint(STEEL, 0, 0.5).box(0.34, -0.06, 0.03, 0.47, 0.06, 0.13, 0.025); b.paint(GOLD, 0, 0.6).box(0.38, -0.03, 0.13, 0.44, 0.03, 0.145); }, TAU / 8);
      if (on(8)) tube(() => { h.paint('#ffb066', 0.75); h.ring(5, () => h.box(0.185, -0.03, 0.06, 0.205, 0.03, 0.26)); });
      if (on(9)) h.at(() => { h.move(0.2, 0.25, 0.22).lean(0.5); h.paint(lit(C, 0.15), 0, 0.6).tube([0, 0, -0.06], [0, 0, 0.24], 0.075, 0.085, 8); h.paint(INK).tube([0, 0, 0.21], [0, 0, 0.27], 0.105, 0.1, 8); h.paint('#ff7a1f', 0.8).tube([0, 0, 0.27], [0, 0, 0.274], 0.06, 0.05, 8); });
      if (on(10)) { h.paint(GOLD, 0.12, 0.9).collar(reg(6, 0.42), reg(6, 0.35), 0.16, 0.225, 0.015); tube(() => h.collar(reg(10, 0.225), reg(10, 0.17), 0.14, 0.2, 0.012)); }
    },
    frost(b, h, s, on, C) {
      const ICE = '#d9f6ff';
      if (on(1)) {
        b.paint(IRON, 0, 0.4).prism(reg(6, 0.4), 0, 0.05, 0.025);
        s.paint(ICE, 0.12, 0.8); s.ring(6, () => { s.prism([[0.1, 0.045], [0.43, 0.03], [0.47, 0], [0.43, -0.03], [0.1, -0.045]], 0.045, 0.1, 0.018); s.prism([[0.26, 0], [0.38, 0.13], [0.42, 0.11], [0.32, 0], [0.42, -0.11], [0.38, -0.13]], 0.045, 0.085, 0.01); });
        s.paint(C, 0.26, 1).crystal(6, 0.15, 0.6, 0.45);
        s.ring(3, (i) => { s.move(0.12, 0, 0.05).lean(0.32); s.paint(lit(C, 0.2), 0.2, 1).crystal(5, 0.075, 0.34 + i * 0.05, 0.45); }, 0.4);
      }
      for (let i = 0; i < 6; i++) if (on(i + 2)) s.at(() => { s.turn((i * TAU) / 6 + TAU / 12); s.at(() => { s.move(0.26, 0, 0.03).lean(0.55); s.paint(lit(C, 0.1), 0.24, 1).crystal(5, 0.085, 0.42, 0.5); }); s.move(0.34, 0.06, 0.03).lean(0.8); s.paint(ICE, 0.2, 1).crystal(4, 0.045, 0.22, 0.5); });
      if (on(8)) s.ring(6, (i) => { s.move(0.29, 0, 0.5 + (i % 2) * 0.07); s.paint(ICE, 0.5, 1).gem(4, [[0.002, -0.06], [0.04, 0], [0.002, 0.08]], 0, true); });
      if (on(9)) s.at(() => { s.move(0, 0, 0.1); s.paint(lit(C, 0.35), 0.34, 1).crystal(6, 0.185, 0.72, 0.5, 0.5); });
      if (on(10)) { s.paint(GOLD, 0.18, 0.9).collar(star(6, 0.27, 0.2), star(6, 0.2, 0.15), 0.17, 0.225, 0.012); }
    },
    arc(b, h, s, on, C) {
      if (on(1)) {
        b.paint(IRON, 0, 0.35).prism(reg(8, 0.42, TAU / 16), 0, 0.07, 0.03); b.paint(C, 0.55).collar(reg(8, 0.375, TAU / 16), reg(8, 0.345, TAU / 16), 0.06, 0.082);
        b.paint(INK, 0, 0.5).tube([0, 0, 0.05], [0, 0, 0.5], 0.12, 0.07, 8);
        b.paint(C, 0.05, 0.7).hoop(0.25, 0.062, 0.15, 10, 5); b.paint(lit(C, 0.12), 0.05, 0.7).hoop(0.19, 0.054, 0.27, 10, 5); b.paint(lit(C, 0.24), 0.05, 0.7).hoop(0.135, 0.046, 0.375, 10, 5);
        b.paint('#efe6ff', 0.62, 0.8).ball(0.125, 0, 0, 0.56);
      }
      for (let i = 0; i < 3; i++) if (on(i + 2)) b.at(() => { b.turn((i * TAU) / 3 + TAU / 12); b.paint(STEEL, 0, 0.6).tube([0.35, 0, 0.05], [0.38, 0, 0.36], 0.036, 0.026, 6); b.paint(IRON).prism([[0.27, 0.06], [0.44, 0.05], [0.44, -0.05], [0.27, -0.06]], 0.05, 0.11, 0.02); b.paint(lit(C, 0.5), 0.7).ball(0.062, 0.385, 0, 0.41); });
      if (on(5)) b.paint(lit(C, -0.12), 0.08, 0.7).hoop(0.35, 0.05, 0.11, 12, 5);
      for (let i = 0; i < 3; i++) if (on(i + 6)) b.at(() => { b.turn((i * TAU) / 3 - TAU / 12); b.paint(PALE, 0, 0.7); const f = [0.24, 0, 0.3], P = (y) => [[0.1, y, 0.12], [0.42, y, 0.1], [0.36, y, 0.36], [0.12, y, 0.5]], u = P(0.022), v = P(-0.022); b.quad(u[0], u[1], u[2], u[3], f); b.quad(v[0], v[1], v[2], v[3], f); for (let k = 0; k < 4; k++) b.quad(u[k], u[(k + 1) % 4], v[(k + 1) % 4], v[k], f); });
      if (on(9)) { b.paint(PALE, 0, 0.8); b.ring(6, () => b.tube([0.09, 0, 0.6], [0.2, 0, 0.78], 0.026, 0.004, 5)); b.paint('#ffffff', 0.75).ball(0.07, 0, 0, 0.74); }
      if (on(10)) b.paint(GOLD, 0.12, 0.9).hoop(0.27, 0.03, 0.5, 12, 5);
    },
    flak(b, h, s, on, C) {
      const gun = (y, z, r, len) => { h.paint(PALE, 0, 0.7).tube([0.06, y, z], [len, y, z + 0.1], r, r * 0.85, 7); h.paint(INK, 0, 0.5).tube([len - 0.06, y, z + 0.088], [len + 0.03, y, z + 0.105], r * 1.4, r * 1.35, 7); };
      if (on(1)) {
        b.paint(IRON, 0, 0.3).prism([[0.42, 0.18], [0.18, 0.42], [-0.18, 0.42], [-0.42, 0.18], [-0.42, -0.18], [-0.18, -0.42], [0.18, -0.42], [0.42, -0.18]], 0, 0.07, 0.03); b.paint(C, 0.5).collar(reg(8, 0.36, TAU / 16), reg(8, 0.33, TAU / 16), 0.06, 0.08);
        h.paint(C, 0, 0.6).prism([[0.24, 0], [0.1, 0.17], [-0.26, 0.2], [-0.38, 0], [-0.26, -0.2], [0.1, -0.17]], 0.07, 0.29, 0.06, 0.07);
        h.both(() => { h.paint(lit(C, -0.18), 0, 0.6).prism([[0.16, 0.18], [0.2, 0.33], [0.06, 0.44], [-0.26, 0.4], [-0.3, 0.2]], 0.1, 0.3, 0.05, 0.03); gun(0.3, 0.26, 0.05, 0.5); });
        h.paint('#ffd9ec', 0.5).gem(4, [[0.07, 0.35], [0.075, 0.38], [0.03, 0.42]], 0);
      }
      const drum = (k) => h.at(() => { h.size(1, k, 1); h.paint(STEEL, 0, 0.6).tube([-0.3, 0.2, 0.24], [-0.3, 0.46, 0.24], 0.115, 0.115, 9); h.paint(GOLD, 0.1, 0.8).tube([-0.3, 0.27, 0.24], [-0.3, 0.33, 0.24], 0.122, 0.122, 9); });
      if (on(2)) drum(-1);
      if (on(3)) drum(1);
      if (on(4)) gun(-0.18, 0.3, 0.042, 0.56);
      if (on(5)) gun(0.18, 0.3, 0.042, 0.56);
      if (on(6)) { h.paint(STEEL).tube([-0.12, 0, 0.32], [-0.12, 0, 0.5], 0.025, 0.02, 6); h.at(() => { h.move(-0.1, 0, 0.54).lean(0.9); h.paint(PALE, 0, 0.8).gem(8, [[0.04, -0.03], [0.14, 0.04]], 0, true); h.paint(C, 0.8).ball(0.03, 0, 0, 0.06); }); }
      if (on(7)) h.both(() => { h.paint(lit(C, 0.12), 0, 0.6).prism([[0.12, 0.43], [0.16, 0.47], [-0.1, 0.55], [-0.4, 0.5], [-0.34, 0.43]], 0.12, 0.24, 0.025, 0.02); });
      if (on(8)) { h.paint('#ffd0e6', 0.72); h.both(() => { h.at(() => { h.move(0.43, 0.3, 0.345).lean(Math.PI / 2 - 0.2); h.hoop(0.08, 0.016, 0, 9, 4); }); }); }
      if (on(9)) h.both(() => gun(0.075, 0.42, 0.036, 0.48));
      if (on(10)) { h.paint(GOLD, 0.12, 0.9).prism([[0.2, 0], [0.04, 0.09], [-0.3, 0.07], [-0.3, -0.07], [0.04, -0.09]], 0.33, 0.385, 0.015); h.both(() => h.collar(reg(6, 0.07).map(([x, y]) => [x - 0.08, y + 0.31]), reg(6, 0.04).map(([x, y]) => [x - 0.08, y + 0.31]), 0.3, 0.35, 0.01)); }
    },
    drill(b, h, s, on, C) {
      if (on(1)) {
        b.paint('#0b0c10', 0, 0.1).prism(reg(10, 0.27), 0, 0.012); b.paint(C, 0.62).collar(reg(10, 0.29), reg(10, 0.26), 0, 0.03);
        b.ring(4, () => { b.paint(IRON, 0, 0.4).prism([[0.36, 0.075], [0.55, 0.06], [0.55, -0.06], [0.36, -0.075]], 0, 0.1, 0.03); b.paint(C, 0, 0.6).tube([0.47, 0, 0.08], [0.24, 0, 0.44], 0.065, 0.055, 4); b.paint(INK).tube([0.4, 0, 0.19], [0.365, 0, 0.245], 0.069, 0.066, 4, true); b.tube([0.33, 0, 0.3], [0.295, 0, 0.355], 0.066, 0.063, 4, true); }, TAU / 8);
        b.paint(C, 0, 0.6).collar(reg(8, 0.29, TAU / 16), reg(8, 0.18, TAU / 16), 0.4, 0.52, 0.03);
        s.paint(PALE, 0, 0.9); const rows = []; for (let k = 0; k <= 6; k++) rows.push([0.165 - k * 0.024, 0.46 - k * 0.075]); s.gem(5, rows.map(([r, z]) => [Math.max(r, 0.004), z]), 0, true);
        s.paint(STEEL, 0, 0.7).prism(star(8, 0.175, 0.135), 0.46, 0.55, 0.02, 0.02); s.paint(C, 0.5).prism(reg(6, 0.07), 0.55, 0.58, 0.01);
      }
      const motor = (k) => b.at(() => { b.size(1, k, 1); b.paint(STEEL, 0, 0.6).box(-0.15, 0.27, 0.3, 0.15, 0.47, 0.5, 0.04); b.paint(C, 0.3); for (const x of [-0.08, 0, 0.08]) b.box(x - 0.018, 0.3, 0.5, x + 0.018, 0.44, 0.51); });
      if (on(2)) motor(-1);
      if (on(3)) motor(1);
      if (on(4)) { s.paint(PALE, 0, 0.9).collar(star(10, 0.34, 0.29), star(10, 0.24, 0.22), 0.03, 0.09, 0.012); }
      if (on(5)) for (const k of [-1, 1]) b.at(() => { b.move(k * 0.36, 0, 0.34); b.paint(INK, 0, 0.6).tube([0, 0, 0], [0, 0, 0.32], 0.05, 0.045, 7); b.paint('#ff8a3d', 0.65).tube([0, 0, 0.32], [0, 0, 0.324], 0.034, 0.03, 7); });
      if (on(6)) b.paint(STEEL, 0, 0.6).collar(reg(8, 0.46, TAU / 16), reg(8, 0.41, TAU / 16), 0.2, 0.26, 0.015);
      if (on(7)) s.ring(3, () => { s.move(0.12, 0, 0.36); s.paint(GOLD, 0, 0.9).gem(5, [[0.055, 0.1], [0.04, 0], [0.026, -0.1], [0.003, -0.2]], 0, true); });
      if (on(8)) b.ring(8, () => { b.paint('#ff9a4d', 0.4, 0.6).box(0.3, -0.014, 0.42, 0.38, 0.014, 0.56, 0.006); }, TAU / 16);
      if (on(9)) b.ring(4, () => { b.paint(IRON).tube([0.5, 0, 0.08], [0.5, 0, 0.24], 0.024, 0.02, 5); b.paint('#ffe2a0', 0.85).ball(0.045, 0.5, 0, 0.27); }, TAU / 8);
      if (on(10)) s.paint(GOLD, 0.12, 0.9).prism(star(10, 0.255, 0.2), 0.545, 0.6, 0.018, 0.01);
    },
    anchor(b, h, s, on, C) {
      if (on(1)) {
        b.paint(IRON, 0, 0.35).prism(reg(10, 0.32), 0, 0.07, 0.03);
        b.paint(C, 0, 0.6).gem(8, [[0.2, 0.06], [0.24, 0.2], [0.13, 0.4]]);
        b.ring(4, () => { b.paint(STEEL, 0, 0.6).prism([[0.16, 0.07], [0.35, 0.055], [0.35, -0.055], [0.16, -0.07]], 0.08, 0.2, 0.025); b.paint(C, 0, 0.6).prism([[0.33, 0], [0.4, 0.2], [0.47, 0.17], [0.53, 0], [0.47, -0.17], [0.4, -0.2]], 0.03, 0.17, 0.035, 0.03); }, TAU / 8);
        b.at(() => { b.move(0, 0, 0.5).roll(Math.PI / 2); b.paint(PALE, 0, 0.8).hoop(0.095, 0.03, 0, 10, 5); }); b.paint(C, 0.6).collar(reg(8, 0.17), reg(8, 0.14), 0.36, 0.385);
      }
      if (on(2)) b.ring(10, (i) => { b.move(0.265, 0, 0.1 + (i % 2) * 0.03).turn(i % 2 ? 0.5 : -0.4); b.paint(PALE, 0, 0.8).collar([[0.05, 0.03], [0.05, -0.03], [-0.05, -0.03], [-0.05, 0.03]], [[0.028, 0.012], [0.028, -0.012], [-0.028, -0.012], [-0.028, 0.012]], 0, 0.04); });
      for (let i = 0; i < 4; i++) if (on(i + 3)) b.at(() => { b.turn(TAU / 8 + (i * TAU) / 4); b.paint(lit(C, 0.45), 0.35, 0.8).gem(4, [[0.07, 0.16], [0.05, 0.24], [0.003, 0.36]], 0, true); b.move(0.43, 0, 0.17); b.paint(lit(C, 0.5), 0.6, 0.8).gem(4, [[0.055, 0], [0.045, 0.07], [0.003, 0.2]], 0, true); });
      if (on(7)) { b.paint(INK, 0, 0.6).collar(reg(8, 0.31, TAU / 16), reg(8, 0.24, TAU / 16), 0.19, 0.28, 0.02); b.paint(C, 0.7).collar(reg(8, 0.285, TAU / 16), reg(8, 0.265, TAU / 16), 0.28, 0.29); }
      if (on(8)) b.paint(lit(C, 0.2), 0, 0.7).gem(8, [[0.16, 0.38], [0.18, 0.44], [0.1, 0.54]]);
      if (on(9)) b.paint('#c9fff6', 0.7).ball(0.065, 0, 0, 0.62);
      if (on(10)) b.paint(GOLD, 0.12, 0.9).hoop(0.36, 0.03, 0.3, 12, 5);
    },
    miner(b, h, s, on, C) {
      const Y = '#ffc52e';
      if (on(1)) {
        b.both(() => { b.paint(INK, 0, 0.4).prism([[-0.4, 0.22], [0.26, 0.22], [0.32, 0.26], [0.32, 0.4], [0.26, 0.43], [-0.4, 0.43]], 0, 0.15, 0.035); b.paint(STEEL, 0, 0.6); for (const x of [-0.3, -0.14, 0.02, 0.18]) b.box(x - 0.03, 0.24, 0.15, x + 0.03, 0.41, 0.165); });
        b.paint(Y, 0, 0.6).prism([[0.1, 0.2], [-0.4, 0.2], [-0.46, 0.1], [-0.46, -0.1], [-0.4, -0.2], [0.1, -0.2], [0.16, 0]], 0.1, 0.34, 0.05, 0.03);
        b.paint(INK, 0, 0.8).prism([[0.08, 0.1], [-0.12, 0.12], [-0.12, -0.12], [0.08, -0.1]], 0.33, 0.42, 0.03); b.paint('#ffffff', 0.55, 0.4, 0, 1).box(-0.38, -0.1, 0.36, -0.2, 0.1, 0.39, 0.02);
        b.paint(STEEL, 0, 0.6).box(0.12, -0.05, 0.14, 0.3, 0.05, 0.22, 0.02);
        s.paint(PALE, 0, 0.9).prism(star(9, 0.24, 0.17), 0.07, 0.14, 0.02, 0.01); s.paint('#ffffff', 0.5, 0.5, 0, 1).prism(reg(6, 0.08), 0.14, 0.2, 0.02);
      }
      if (on(2)) b.both(() => { b.at(() => { b.move(0.4, 0.3, 0.04); b.paint(PALE, 0, 0.9).prism(star(7, 0.13, 0.09), 0, 0.07, 0.015); }); });
      const hopper = (k) => b.at(() => { b.size(1, k, 1); b.paint(IRON, 0, 0.5).box(-0.34, 0.22, 0.17, 0.04, 0.42, 0.32, 0.03); b.paint('#ffffff', 0.4, 0.8, 0, 1); for (const [x, y, r] of [[-0.26, 0.3, 0.07], [-0.14, 0.34, 0.08], [-0.03, 0.3, 0.06]]) b.at(() => { b.move(x, y, 0.3); b.gem(5, [[r, 0], [r * 0.9, 0.06], [r * 0.3, 0.12]]); }); });
      if (on(3)) hopper(-1);
      if (on(4)) hopper(1);
      if (on(5)) b.both(() => { b.paint(INK).box(0.08, 0.1, 0.3, 0.16, 0.19, 0.38, 0.015); b.paint('#fff3c4', 0.9).box(0.16, 0.115, 0.315, 0.168, 0.175, 0.365); });
      if (on(6)) { b.paint(PALE, 0, 0.7); b.both(() => { b.tube([0.06, 0.13, 0.36], [0.0, 0.11, 0.56], 0.02, 0.02, 5); b.tube([-0.14, 0.13, 0.36], [-0.1, 0.11, 0.56], 0.02, 0.02, 5); b.tube([0.0, 0.11, 0.56], [-0.1, 0.11, 0.56], 0.02, 0.02, 5); }); b.tube([0, -0.11, 0.56], [0, 0.11, 0.56], 0.02, 0.02, 5); b.tube([-0.1, -0.11, 0.56], [-0.1, 0.11, 0.56], 0.02, 0.02, 5); }
      if (on(7)) s.paint(STEEL, 0, 0.9).prism(star(9, 0.18, 0.125, 0.35), 0.18, 0.24, 0.015, 0.01);
      if (on(8)) b.both(() => { b.paint('#d8414a', 0, 0.7).tube([-0.5, 0.05, 0.24], [-0.5, 0.18, 0.24], 0.075, 0.075, 8); b.paint(PALE).tube([-0.5, 0.1, 0.24], [-0.5, 0.13, 0.24], 0.079, 0.079, 8); });
      if (on(9)) { b.paint(STEEL).tube([-0.42, 0, 0.34], [-0.42, 0, 0.72], 0.018, 0.012, 5); b.paint('#ffffff', 0.85, 0.4, 0, 1).ball(0.045, -0.42, 0, 0.75); }
      if (on(10)) s.paint(GOLD, 0.12, 0.95).collar(star(9, 0.27, 0.2), star(9, 0.15, 0.13), 0.09, 0.155, 0.012);
    },
  };
  /* the miner's saw spins in front of it, everything else spins in the middle */
  LF.SPIN = { frost: { speed: 0.35 }, drill: { speed: 5 }, miner: { speed: 3.2, x: 0.3 } };
  const cache = new Map();
  const memo = (k, fn) => { let v = cache.get(k); if (!v) cache.set(k, (v = fn())); return v; };
  function assemble(type, on) {
    const C = LF.TOWERS[type].color, p = [new Model(), new Model(), new Model()];
    p[0].fade = lift(1.5);
    TOWER[type](p[0], p[1], p[2], on, C);
    return { base: p[0].empty ? null : p[0], head: p[1].empty ? null : p[1], spin: p[2].empty ? null : p[2] };
  }
  LF.towerModel = (type, lv) => memo(`t|${type}|${lv}`, () => assemble(type, (l) => l <= lv));
  LF.pieceModel = (type, lv) => memo(`p|${type}|${lv}`, () => assemble(type, (l) => l === lv));

  /* draw a whole tower into a layer. gem: linear colour of the crystals a Miner sits on. x2: { flash, squash, rise, kick } */
  LF.putTower = function (L, type, lv, x, y, z, s, aim, t, gem, x2) {
    const m = LF.towerModel(type, lv), o = x2 || {}, f = o.flash || 0, q = o.squash || 0, r = o.rise || 0, Y = Q.yaw(aim), k = (o.kick || 0) * s, sp = LF.SPIN[type];
    if (m.base) L.put(m.base, x, y, z, s, Q.id, gem, f, q, 0, r);
    if (m.head) L.put(m.head, x - Math.cos(aim) * k, y - Math.sin(aim) * k, z, s, Y, gem, f, q, 0, r);
    if (m.spin) L.put(m.spin, x + ((sp && sp.x) || 0) * s, y, z - (o.plunge || 0) * s, s, Q.yaw(t * ((sp && sp.speed) || 1)), gem, f, q, 0, r);
  };

  /* ---------- enemies (they face +x) ---------- */
  const ENEMY = {
    regular(m, C) { const r = 0.225, b = 0.05; m.paint(C, 0.1, 0.65); m.move(0, 0, -r); m.prism(rect(-r, -r, r, r), b, r * 2, b); m.size(1, 1, -1).move(0, 0, -r * 2); m.prism(rect(-r, -r, r, r), r * 1.98, r * 2, b); },
    fast(m, C) { m.paint(C, 0.12, 0.7); const n = [0.34, 0, 0.02], l = [-0.2, 0.25, 0], r = [-0.2, -0.25, 0], t = [-0.12, 0, 0.17], k = [-0.08, 0, -0.03], f = [0, 0, 0.03]; m.tri(n, l, t, f); m.tri(n, r, t, f); m.tri(l, k, t, f); m.tri(r, k, t, f); m.tri(n, l, k, f); m.tri(n, r, k, f); m.paint('#fff6d0', 0.7).tri([-0.105, 0.05, 0.05], [-0.105, -0.05, 0.05], [-0.13, 0, 0.12], [0.3, 0, 0.05]); },
    tank(m, C) { m.fade = (x, y, z) => Math.min(1, 0.5 + z * 2); m.paint(lit(C, -0.18), 0.04, 0.5).prism(reg(6, 0.36, TAU / 12), 0, 0.2, 0.05); m.paint(C, 0.08, 0.6).prism(reg(6, 0.26, 0), 0.2, 0.36, 0.05, 0.03); m.paint('#ffd2c4', 0.5).prism(reg(6, 0.09), 0.38, 0.42, 0.02); m.paint(INK, 0, 0.6); m.ring(3, () => m.box(0.27, -0.05, 0.19, 0.34, 0.05, 0.25, 0.015), TAU / 12); },
    flyer(m, C) {
      m.paint(C, 0.1, 0.7).gem(4, [[0.003, -0.07], [0.12, 0], [0.003, 0.11]], 0, true); const f = [0, 0, -1], g = [0, 0, 1];
      m.paint(lit(C, 0.12), 0.1, 0.6).tri([0.34, 0, 0.0], [-0.02, 0.08, 0.03], [-0.02, -0.08, 0.03], [0.1, 0, -0.3]); m.tri([-0.05, 0.07, 0], [-0.05, -0.07, 0], [-0.3, 0, 0.02], [-0.1, 0, -0.3]);
      m.flap = 0.9; m.both(() => { m.paint(lit(C, 0.1), 0.1, 0.7).tri([0.16, 0.04, 0.01], [-0.06, 0.05, 0.01], [-0.12, 0.24, 0.02], f); m.paint(lit(C, -0.12), 0.08, 0.7).tri([0.16, 0.04, 0.01], [-0.12, 0.24, 0.02], [-0.24, 0.4, 0.03], f); m.paint(lit(C, -0.3)).tri([0.16, 0.04, 0.0], [-0.06, 0.05, 0.0], [-0.24, 0.4, 0.02], g); }); m.flap = 0;
      m.paint('#e4ecff', 0.7).gem(4, [[0.045, 0.07], [0.04, 0.1], [0.002, 0.13]], 0, true);
    },
    armored(m, C) {
      m.fade = (x, y, z) => Math.min(1, 0.5 + z * 2); m.paint('#ff7a3d', 0.72).prism(reg(5, 0.25), 0.02, 0.22, 0.03);
      m.ring(5, () => { m.paint(C, 0, 0.9).prism([[0.17, 0.12], [0.31, 0.175], [0.34, 0], [0.31, -0.175], [0.17, -0.12], [0.1, 0]], 0.03, 0.27, 0.045, 0.03); }, TAU / 10); m.paint(lit(C, 0.2), 0, 0.9).prism(reg(5, 0.1, TAU / 10), 0.24, 0.33, 0.03, 0.02);
    },
    healer(m, C) { const a = 0.115, r = 0.29, P = [[-a, -r], [a, -r], [a, -a], [r, -a], [r, a], [a, a], [a, r], [-a, r], [-a, a], [-r, a], [-r, -a], [-a, -a]]; m.paint(C, 0.12, 0.65).prism(P, 0, 0.2, 0.045, 0.02); const b = 0.04, q = 0.17; m.paint('#eafff0', 0.72).prism([[-b, -q], [b, -q], [b, -b], [q, -b], [q, b], [b, b], [b, q], [-b, q], [-b, b], [-q, b], [-q, -b], [-b, -b]], 0.21, 0.235); },
    diver(m, C) { const P = (k) => [[0.36, 0.002], [0.2, 0.09], [0.02, 0.17], [-0.16, 0.2], [-0.27, 0.11]].map(([x, r], i) => reg(6, r, i * 0.42 + k).map(([y, z]) => [x, y, z])), R = P(0), f = [0, 0, 0]; m.paint(C, 0.12, 0.75); for (let k = 0; k < 4; k++) for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; m.paint(i % 2 ? C : lit(C, 0.22), 0.12, 0.75); m.tri(R[k][i], R[k][j], R[k + 1][i], f); m.tri(R[k + 1][i], R[k + 1][j], R[k][j], f); } m.paint('#ffe0f4', 0.7); for (let i = 0; i < 6; i++) m.tri(R[4][i], R[4][(i + 1) % 6], [-0.27, 0, 0], f); },
    boss(m, C) {
      m.fade = (x, y, z) => Math.min(1, 0.5 + z * 1.6); m.paint(lit(C, -0.35), 0.04, 0.7).prism(star(6, 0.56, 0.36), 0.02, 0.2, 0.05); m.paint(C, 0.1, 0.7).prism(star(6, 0.45, 0.3, TAU / 12), 0.2, 0.36, 0.05, 0.03);
      m.ring(6, () => { m.move(0.42, 0, 0.16).lean(0.5); m.paint('#ffb3c0', 0.15, 0.9).gem(4, [[0.05, 0], [0.04, 0.1], [0.002, 0.26]], 0, true); }); m.paint('#fff0f3', 0.78, 0.8).gem(6, [[0.12, 0.34], [0.16, 0.42], [0.08, 0.54]]);
    },
  };
  LF.enemyModel = (type) => memo('e|' + type, () => { const m = new Model(); ENEMY[type](m, LF.ENEMIES[type].color); return m; });
  /* bits that fly off */
  /* airy: sparks, shards and fire throw no shadow, or they would leave dark specks on the road */
  LF.shardModel = (k) => memo('shard|' + k, () => { const m = new Model(); m.airy = true; m.paint('#ffffff', 0.16, 0.6, 0, 1); if (k === 0) m.gem(3, [[0.003, -0.06], [0.055, 0], [0.003, 0.05]], 0, true); else if (k === 1) m.gem(4, [[0.03, -0.04], [0.045, 0.02], [0.01, 0.05]]); else m.box(-0.04, -0.03, -0.02, 0.04, 0.03, 0.02, 0.01); return m; });
  /* fire and flak: chunky cut gems that swell and shrink, and flames that lick up */
  LF.puffModel = (k) => memo('puff|' + k, () => { const m = new Model(); m.airy = true; m.paint('#ffffff', 0.34, 0.3, 0, 1); if (k) m.gem(6, [[0.42, -0.8], [0.98, -0.12], [0.82, 0.44], [0.3, 0.86]], k); else m.ball(1, 0, 0, 0); return m; });
  LF.burstModel = () => memo('burst', () => { const m = new Model(); m.airy = true; m.paint('#ffffff', 0.62, 0, 0, 1).cap(star(9, 1, 0.52), 0, 0.2, [0, 0, -1]); return m; });
  LF.flameModel = () => memo('flame', () => { const m = new Model(); m.airy = true; m.paint('#ffffff', 0.56, 0.2, 0, 1).gem(5, [[0.5, 0], [0.62, 0.34], [0.34, 0.9], [0.004, 1.7]]); return m; });
  LF.shellModel = () => memo('shell', () => { const m = new Model(); m.paint('#3a3f4c', 0, 0.8).ball(0.085, 0, 0, 0); m.paint('#ff8a2a', 0.8).hoop(0.08, 0.018, 0, 8, 4); return m; });
  /* a lid over a shaft: six wedges, one goes every second */
  LF.lidModel = (k) => memo('lid|' + k, () => { const m = new Model(); for (let i = 0; i < k; i++) m.at(() => { m.turn(-TAU / 4 + (i + 0.5) * TAU / 6); m.paint('#1d5a6c', 0.06, 0.8).prism([[0.05, 0], [0.44, 0.23], [0.5, 0], [0.44, -0.23]], 0.03, 0.13, 0.03); m.paint('#5fe4ff', 0.8).prism([[0.16, 0.03], [0.36, 0.03], [0.36, -0.03], [0.16, -0.03]], 0.13, 0.142); }); return m; });
  /* what a Strike drops */
  LF.meteorModel = () => memo('meteor', () => { const m = new Model(); m.paint('#ff7a2a', 0.5, 0.5).gem(6, [[0.05, -0.34], [0.26, -0.12], [0.24, 0.1], [0.1, 0.36]]); m.paint('#ffe9b0', 0.85).gem(5, [[0.14, -0.4], [0.16, -0.3], [0.05, -0.2]]); return m; });
  LF.iceModel = () => memo('ice', () => { const m = new Model(); m.paint('#bfeeff', 0.22, 1); const r = LF.rng(5); m.ring(7, () => { m.move(0.8 + r() * 0.2, 0, 0).lean(0.35 + r() * 0.3); m.crystal(4, 0.16 + r() * 0.1, 0.55 + r() * 0.5, 0.55, r() * 3); }); return m; });

  /* ---------- crystals, core, gate ---------- */
  LF.crystalModel = (seed) => memo('c|' + seed, () => {
    const m = new Model(), r = LF.rng(seed * 977 + 3); m.fade = (x, y, z) => Math.min(1, 0.5 + z * 2.5);
    for (let i = 0; i < 7; i++) m.at(() => { const a = i * 0.9 + r(), d = 0.24 + r() * 0.16; m.move(Math.cos(a) * d, Math.sin(a) * d, -0.02).turn(r() * 6); m.paint(i % 2 ? '#2b2f39' : '#363b47', 0, 0.2, 0.7).prism(reg(5, 0.09 + r() * 0.06), 0, 0.05 + r() * 0.08, 0.025, 0.02); });
    [[0, 0, 0.13, 0.42, 0], [0.19, 0.08, 0.095, 0.3, 0.35], [-0.17, 0.12, 0.1, 0.33, 0.4], [-0.08, -0.19, 0.085, 0.27, 0.45], [0.14, -0.16, 0.07, 0.22, 0.5], [0.02, 0.24, 0.065, 0.19, 0.5]].forEach(([x, y, w, h, t]) => m.at(() => { m.move(x, y, 0).turn(Math.atan2(y, x)).lean(t * (0.7 + r() * 0.6)); m.paint('#ffffff', 0.27, 1, 0, 1).crystal(6, w, h * (0.9 + r() * 0.3), 0.42, r() * 2); }));
    return m;
  });
  LF.gemModel = () => memo('gem', () => { const m = new Model(); m.paint('#ffffff', 0.24, 1, 0, 1).gem(6, [[0.003, -0.34], [0.26, -0.02], [0.24, 0.08], [0.12, 0.2]]); return m; });
  LF.coreModel = () => memo('core', () => { const m = new Model(); m.paint('#57e6f5', 0.3, 1).gem(6, [[0.003, -0.32], [0.2, 0], [0.003, 0.34]], 0, true); m.paint('#ffffff', 0.62, 1).gem(6, [[0.003, -0.13], [0.09, 0], [0.003, 0.14]], 0.4, true); return m; });
  LF.coreRing = () => memo('core2', () => { const m = new Model(); m.ring(6, () => { m.move(0.36, 0, 0); m.paint('#b58bff', 0.3, 0.9).gem(4, [[0.003, -0.09], [0.045, 0], [0.003, 0.09]], 0, true); }); return m; });
  LF.gateModel = () => memo('gate', () => { const m = new Model(); m.ring(7, () => { m.paint('#ff4b63', 0.2, 0.6).prism([[0.12, 0], [0.38, 0.13], [0.44, 0.02], [0.4, -0.05]], 0.0, 0.05, 0.015, 0.01); }); return m; });
  /* pictures for the panels: coin, heart, star, energy */
  LF.coinModel = () => memo('coin', () => { const m = new Model(); m.paint('#ffc531', 0.05, 0.95).prism(reg(6, 0.42, TAU / 12), -0.09, 0.09, 0.07); m.paint('#ffe48a', 0.1, 0.95).prism(reg(6, 0.2, TAU / 12), 0.09, 0.14, 0.04, 0.02); return m; });
  LF.heartModel = () => memo('heart', () => { const m = new Model(); m.paint('#ff3b52', 0.06, 0.8).prism([[0, 0.42], [-0.42, 0.02], [-0.42, -0.2], [-0.24, -0.36], [0, -0.2], [0.24, -0.36], [0.42, -0.2], [0.42, 0.02]], -0.1, 0.1, 0.09, 0.08); return m; });
  LF.starModel = () => memo('star', () => { const m = new Model(); m.paint('#ffc024', 0.06, 0.95).prism(star(5, 0.48, 0.21, -TAU / 4), -0.08, 0.06, 0.02, 0.17); return m; });

  /* ---------- what a piece of research is about, when it isn't a tower ---------- */
  const coinAt = (m, r, h) => { m.paint('#ffc531', 0.05, 0.95).prism(reg(6, r, TAU / 12), -h, h, h * 0.8); m.paint('#ffe48a', 0.12, 0.95).prism(reg(6, r * 0.5, TAU / 12), h, h * 1.5, h * 0.4, h * 0.2); };
  const disc = (m, z, r, hole, rim) => { const o = reg(8, r, TAU / 16); m.paint('#4b5262', 0, 0.2, 1); if (hole) m.collar(o, reg(8, hole, TAU / 16), z, z + 0.1, 0.02); else m.prism(o, z, z + 0.1, 0.02); m.paint(rim, 0.62, 0.3).collar(reg(8, r + 0.02, TAU / 16), reg(8, r - 0.005, TAU / 16), z + 0.03, z + 0.065); };
  /* flat shapes stood on edge: points are [up, right] */
  const upright = (m, z, pts, d, bev, lift) => m.at(() => { m.move(0, 0, z).lean(TAU / 4); m.prism(pts.map(([u, r]) => [-u, r]), -d, d, bev, lift); });
  const down = [[-0.2, 0], [0.02, 0.19], [0.02, 0.085], [0.2, 0.085], [0.2, -0.085], [0.02, -0.085], [0.02, -0.19]];
  const cube = (m, r) => m.paint('#ff4263', 0.1, 0.65).box(-r, -r, -r, r, r, r, r * 0.22);
  const PROP = {
    coins(m) { [[-0.2, 0.12, 5], [0.21, 0.14, 3], [0.02, -0.24, 2]].forEach(([x, y, n]) => { for (let i = 0; i < n; i++) m.at(() => { m.move(x + (i % 2 ? 0.012 : -0.012), y, 0.04 + i * 0.085).turn(i * 0.5 + x); coinAt(m, 0.19, 0.036); }); }); },
    bounty(m) { m.at(() => { m.move(0, 0, 0.17).turn(0.35); cube(m, 0.17); }); m.at(() => { m.move(0, 0, 0.66).lean(TAU / 4); coinAt(m, 0.25, 0.05); }); },
    bonus(m) { [[-0.3, 1], [0, 3], [0.3, 5]].forEach(([y, n]) => { for (let i = 0; i < n; i++) m.at(() => { m.move(0, y, 0.045 + i * 0.1); coinAt(m, 0.16, 0.042); }); }); },
    shield(m, s) { m.at(() => { m.move(0, 0, 0.44).size(1.12); m.paint('#57e6f5', 0.3, 1).gem(6, [[0.003, -0.32], [0.2, 0], [0.003, 0.34]], 0, true); m.paint('#ffffff', 0.62, 1).gem(6, [[0.003, -0.13], [0.09, 0], [0.003, 0.14]], 0.4, true); }); s.ring(5, () => { s.move(0.44, 0, 0.42); s.paint('#aab6cc', 0, 0.95).box(-0.03, -0.17, -0.2, 0.03, 0.17, 0.2, 0.025); s.paint('#57e6f5', 0.7).box(0.03, -0.1, -0.02, 0.036, 0.1, 0.02); }); },
    blast(m) { m.at(() => { m.move(0, 0, 0.36); m.paint('#3a3f4c', 0, 0.8).ball(0.2, 0, 0, 0); m.paint('#ffb04a', 0.8).hoop(0.19, 0.035, 0, 8, 4); }); m.ring(9, (i) => { m.move(0.3, 0, 0.0).lean(0.85); m.paint(i % 2 ? '#ff6a1f' : '#ffb93a', 0.42, 0.6).gem(4, [[0.075, 0], [0.065, 0.09], [0.003, i % 2 ? 0.36 : 0.26]], 0, true); }); },
    fall(m) { disc(m, 0, 0.44, 0, '#3ed3e2'); disc(m, 0.58, 0.44, 0.2, '#f2dfb4'); m.at(() => { m.move(0, 0, 0.36).turn(0.5).lean(0.5); cube(m, 0.105); }); m.paint('#ffffff', 0.8); m.ring(4, () => { m.move(0.13, 0, 0.44); m.box(-0.008, -0.008, -0.12, 0.008, 0.008, 0.12); }); },
    landing(m, s) { m.paint('#3ed3e2', 0.62, 0.3).collar(reg(8, 0.48, TAU / 16), reg(8, 0.42, TAU / 16), 0, 0.05); m.paint('#ffffff', 0.5).collar(reg(8, 0.25, TAU / 16), reg(8, 0.21, TAU / 16), 0, 0.05); m.ring(4, () => { m.move(0.33, 0, 0); m.paint('#3ed3e2', 0.5).prism([[-0.06, 0], [0.04, 0.07], [0.02, 0], [0.04, -0.07]], 0, 0.05); }); s.paint('#3ed3e2', 0.2, 0.9); upright(s, 0.52, down, 0.07, 0.03, 0.02); },
    tracking(m, s) { m.at(() => { m.move(-0.02, 0, 0.42).size(1.2); ENEMY.flyer(m, LF.ENEMIES.flyer.color); }); s.ring(4, () => { s.move(0.52, 0, 0.42); s.paint('#ffd257', 0.75).box(-0.02, -0.15, -0.02, 0.02, 0.15, 0.02); s.box(-0.1, -0.02, -0.02, 0.02, 0.02, 0.02); }, TAU / 8); },
    energy(m) { m.paint('#46dcff', 0.36, 0.9); upright(m, 0.5, [[14, 1.5], [4, 14], [10.5, 14], [9, 22.5], [20, 9.5], [13.4, 9.5]].map(([x, y]) => [(12 - y) * 0.042, (x - 12) * 0.042]), 0.09, 0.045, 0.02); },
    freeze(m) { m.at(() => { m.move(0, 0, 0.2).turn(0.4); cube(m, 0.13); }); const r = LF.rng(5); m.ring(7, () => { m.move(0.2 + r() * 0.08, 0, 0).lean(0.3 + r() * 0.35); m.paint('#bfeeff', 0.22, 1).crystal(5, 0.085 + r() * 0.04, 0.34 + r() * 0.3, 0.5, r() * 3); }); },
    strike(m) { m.at(() => { m.move(0.02, 0, 0.5).lean(0.45).size(1.02); m.paint('#ff7a2a', 0.5, 0.5).gem(6, [[0.05, -0.34], [0.26, -0.12], [0.24, 0.1], [0.1, 0.36]]); m.paint('#ffe9b0', 0.85).gem(5, [[0.14, -0.4], [0.16, -0.3], [0.05, -0.2]]); }); const r = LF.rng(8); m.ring(7, () => { m.move(0.3 + r() * 0.14, 0, 0.03).turn(r() * 6); m.paint('#4b5262', 0, 0.3, 0.8).gem(5, [[0.05, -0.03], [0.07, 0.03], [0.03, 0.09]]); }); },
    seal(m) { disc(m, 0, 0.52, 0.43, '#3ed3e2'); for (let i = 0; i < 6; i++) m.at(() => { m.turn((i + 0.5) * TAU / 6); m.paint('#2fa3c4', 0.08, 0.9).prism([[0.05, 0], [0.38, 0.2], [0.43, 0], [0.38, -0.2]], 0.09, 0.2, 0.03, 0.02); m.paint('#d5f8ff', 0.75).prism([[0.16, 0.026], [0.33, 0.026], [0.33, -0.026], [0.16, -0.026]], 0.2, 0.226); }); },
    collapse(m, s) { [['#b67dff', 0], ['#3ed3e2', 0.2], ['#f2dfb4', 0.4]].forEach(([c, z]) => disc(m, z, 0.42 - z * 0.12, 0, c)); s.paint('#ff7aa8', 0.3, 0.9); upright(s, 0.8, down, 0.06, 0.025, 0.02); },
  };
  LF.SPIN.landing = LF.SPIN.collapse = { speed: 1.1 }; LF.SPIN.shield = { speed: 0.8 }; LF.SPIN.tracking = { speed: -0.7 };
  LF.propModel = (name) => memo('prop|' + name, () => { const m = new Model(), s = new Model(); PROP[name](m, s); return { base: m, head: null, spin: s.empty ? null : s }; });

  /* ---------- the stone boards ---------- */
  /* walk round the outside (and any holes) of a set of tiles */
  function loops(cells, has) {
    const from = new Map(), add = (a, b) => { const k = a.join(); if (!from.has(k)) from.set(k, []); from.get(k).push(b); };
    for (const { x, y } of cells) { if (!has(x, y - 1)) add([x, y], [x + 1, y]); if (!has(x + 1, y)) add([x + 1, y], [x + 1, y + 1]); if (!has(x, y + 1)) add([x + 1, y + 1], [x, y + 1]); if (!has(x - 1, y)) add([x, y + 1], [x, y]); }
    const out = [];
    while (from.size) {
      const start = from.keys().next().value.split(',').map(Number), L = [start]; let cur = start, dir = null;
      for (;;) {
        const k = cur.join(), opts = from.get(k); if (!opts) break;
        let i = 0; if (opts.length > 1 && dir) i = opts.findIndex((o) => (o[0] - cur[0]) * -dir[1] + (o[1] - cur[1]) * dir[0] > 0); // keep to the same side where corners touch
        const nx = opts.splice(Math.max(0, i), 1)[0]; if (!opts.length) from.delete(k);
        dir = [nx[0] - cur[0], nx[1] - cur[1]]; cur = nx; if (cur[0] === start[0] && cur[1] === start[1]) break; L.push(cur);
      }
      out.push(L.filter((p, i) => { const a = L[(i + L.length - 1) % L.length], b = L[(i + 1) % L.length]; return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) !== 0; }));
    }
    return out;
  }
  /* cool charcoal slabs, and a smooth paler road with a little of its layer's colour */
  const STONE = ['#353a46', '#3e4451', '#2f333e', '#464d5c'], ROAD = ['#7a7f8b', '#5a7681', '#6c6784', '#796776'];
  LF.boardModel = function (L, seed) {
    const m = new Model(), r = LF.rng(seed * 7919 + L.i * 104729 + 11), at = (x, y) => L.cells.get(x + ',' + y), has = (x, y) => !!at(x, y), cells = [...L.cells.values()], own = LF.LAYER_COLORS[L.i];
    const up = (x, y) => { const c = at(x, y); return !!c && c.kind === 'plat'; }, jig = (k) => (r() - 0.5) * k, mix = (h) => A.mix(h, LF.LAYER_TINTS[L.i], 0.045);
    const down = [0, 0, -9];
    // the floor under everything, seen only in the gaps between stones
    for (const { x, y, kind } of cells) if (kind === 'plat' || kind === 'dep') { m.paint('#101217', 0, 0, 0.3); m.quad([x, y, -0.03], [x + 1, y, -0.03], [x + 1, y + 1, -0.03], [x, y + 1, -0.03], [x, y, -9]); }
    for (const c of cells) {
      const { x, y, kind } = c, cx = x + 0.5, cy = y + 0.5;
      if (kind === 'plat') {
        const g = 0.028, h = PLAT + jig(0.022), q = [[x + g + r() * 0.018, y + g + r() * 0.018], [x + 1 - g - r() * 0.018, y + g + r() * 0.018], [x + 1 - g - r() * 0.018, y + 1 - g - r() * 0.018], [x + g + r() * 0.018, y + 1 - g - r() * 0.018]], k = r();
        m.paint(mix(STONE[Math.floor(r() * 4)]), 0, 0, 1);
        if (k < 0.1) { // a stone with one corner knocked off
          const i = Math.floor(r() * 4), p = q[i], a = q[(i + 3) % 4], b = q[(i + 1) % 4], t = 0.24 + r() * 0.14; q.splice(i, 1, [p[0] + (a[0] - p[0]) * t, p[1] + (a[1] - p[1]) * t], [p[0] + (b[0] - p[0]) * t, p[1] + (b[1] - p[1]) * t]);
        }
        m.prism(q, -0.04, h, 0.05, jig(0.03));
        if (k > 0.9) { m.paint(mix('#2f333c'), 0, 0, 0.8); for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.at(() => { m.move(cx + dx * 0.32, cy + dy * 0.32, h - 0.01); m.prism(reg(6, 0.045), 0, 0.03, 0.012); }); } // bolted down
        else if (k > 0.8) { m.paint(mix('#33373f'), 0, 0, 0.8); for (const d of [-0.12, 0, 0.12]) m.box(cx - 0.24, cy + d - 0.022, h, cx + 0.24, cy + d + 0.022, h + 0.012, 0.006); } // ribbed
      } else if (kind === 'dep') {
        m.paint(mix('#2b2e36'), 0, 0, 1); const o = [[x + 0.03, y + 0.03], [x + 0.97, y + 0.03], [x + 0.97, y + 0.97], [x + 0.03, y + 0.97]], q = offset(o, -0.1); m.collar(o, q, -0.03, 0.15, 0.03);
        m.paint('#1a1c22', 0, 0, 1).quad([q[0][0], q[0][1], 0.02], [q[1][0], q[1][1], 0.02], [q[2][0], q[2][1], 0.02], [q[3][0], q[3][1], 0.02], [cx, cy, -9]);
        for (let i = 0; i < 5; i++) m.at(() => { m.move(cx + jig(0.7), cy + jig(0.7), 0.0).turn(r() * 6); m.paint(mix(i % 2 ? '#31353f' : '#262931'), 0, 0, 1).prism(reg(5, 0.09 + r() * 0.08), 0, 0.05 + r() * 0.06, 0.02, 0.015); });
      } else {
        // road: a slab with darker edges where the platforms stand over it
        const wall = [up(x, y - 1), up(x + 1, y), up(x, y + 1), up(x - 1, y)], cor = [up(x - 1, y - 1), up(x + 1, y - 1), up(x + 1, y + 1), up(x - 1, y + 1)];
        const ao = (u, v) => { const k = (d) => 1 - 0.62 * Math.exp(-d * 9); let s = 1; if (wall[0]) s *= k(v); if (wall[1]) s *= k(1 - u); if (wall[2]) s *= k(1 - v); if (wall[3]) s *= k(u); if (cor[0]) s *= k(Math.hypot(u, v) * 1.2); if (cor[1]) s *= k(Math.hypot(1 - u, v) * 1.2); if (cor[2]) s *= k(Math.hypot(1 - u, 1 - v) * 1.2); if (cor[3]) s *= k(Math.hypot(u, 1 - v) * 1.2); return Math.max(0.22, s); };
        m.paint(ROAD[L.i], 0, 1, 0.45);
        const P = (u, v) => [x + u, y + v, 0], hole = kind === 'via' ? 0.405 : kind === 'spawn' ? 0.42 : 0;
        if (hole) {
          const oct = reg(8, hole, TAU / 16), sq = oct.map(([a, b]) => { const k = 0.5 / Math.max(Math.abs(a), Math.abs(b)); return [a * k, b * k]; });
          for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, a = oct[i], b = oct[j], p = sq[i], q = sq[j], AO = (s) => ao(s[0] + 0.5, s[1] + 0.5) * 0.9, cp = i % 2 ? null : [Math.sign(a[0] + b[0]) * 0.5, Math.sign(a[1] + b[1]) * 0.5]; m.quad([cx + a[0], cy + a[1], 0], [cx + b[0], cy + b[1], 0], [cx + q[0], cy + q[1], 0], [cx + p[0], cy + p[1], 0], down, [AO(a), AO(b), AO(q), AO(p)]); if (cp && Math.abs(p[0] - q[0]) > 0.01 && Math.abs(p[1] - q[1]) > 0.01) m.tri([cx + p[0], cy + p[1], 0], [cx + q[0], cy + q[1], 0], [cx + cp[0], cy + cp[1], 0], down, [AO(p), AO(q), AO(cp)]); }
          const glow = kind === 'via' ? LF.LAYER_COLORS[L.i + 1] || '#ffffff' : '#ff4058', deep = kind === 'via' ? -1.5 : -0.34, steps = kind === 'via' ? 4 : 1;
          for (let s = 0; s < steps; s++) { const z0 = (deep * s) / steps, z1 = (deep * (s + 1)) / steps, f = (s + 0.6) / steps; m.paint(A.mix('#14161c', glow, 0.25 + 0.5 * f), kind === 'via' ? 0.1 + 0.42 * f : 0.16, 0, 0); const rr = reg(8, hole * (1 + s * 0.02), TAU / 16); for (let i = 0; i < 8; i++) { const a = rr[i], b = rr[(i + 1) % 8]; m.quad([cx + a[0], cy + a[1], z0], [cx + b[0], cy + b[1], z0], [cx + b[0], cy + b[1], z1], [cx + a[0], cy + a[1], z1], [cx + a[0] * 9, cy + a[1] * 9, z0]); } }
          if (kind === 'spawn') { m.paint('#1c0a0f', 0.2, 0, 0); m.at(() => { m.move(cx, cy, 0); m.cap(reg(8, hole, TAU / 16), deep, 0, down); }); }
          m.at(() => { m.move(cx, cy, 0); m.paint('#2a2e38', 0, 0, 0.5).collar(reg(8, hole + 0.075, TAU / 16), reg(8, hole, TAU / 16), -0.01, 0.045, 0.018); m.paint(glow, 0.62, 0, 0).collar(reg(8, hole + 0.03, TAU / 16), reg(8, hole + 0.004, TAU / 16), 0.03, 0.055); });
        } else {
          const S = [0, 0.12, 0.35, 0.65, 0.88, 1]; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const a = [S[i], S[j]], b = [S[i + 1], S[j]], d = [S[i + 1], S[j + 1]], e = [S[i], S[j + 1]]; m.quad(P(...a), P(...b), P(...d), P(...e), down, [ao(...a), ao(...b), ao(...d), ao(...e)]); }
        }
        if (kind === 'arrive') m.at(() => { m.move(cx, cy, 0); const col = LF.LAYER_COLORS[L.i - 1] || '#ffffff'; m.paint(col, 0.5, 0, 0); m.ring(8, () => { m.prism([[0.33, 0.085], [0.4, 0.1], [0.4, -0.1], [0.33, -0.085]], 0, 0.014); }); m.ring(4, () => m.prism([[0.14, 0], [0.25, 0.075], [0.25, -0.075]], 0, 0.014), TAU / 8); });
        if (kind === 'core') m.at(() => { m.move(cx, cy, 0); m.paint('#2b2440', 0, 0, 0.3).prism(reg(6, 0.47, TAU / 12), 0, 0.09, 0.03); m.paint('#a66bff', 0.62, 0, 0).collar(reg(6, 0.41, TAU / 12), reg(6, 0.375, TAU / 12), 0.085, 0.105); m.paint('#1b172b', 0, 0, 0.2).prism(reg(6, 0.3, 0), 0.09, 0.16, 0.03); m.paint('#57e6f5', 0.5, 0, 0).prism(reg(6, 0.14, 0), 0.16, 0.17); });
      }
    }
    // chevrons set into the road, lit in turn so the light runs the way enemies walk
    for (const p of L.paths) for (let d = 0.55; d < p.len - 0.5; d += 0.5) {
      const [x, y, a] = LF.posAt(p, d), c = at(Math.floor(x), Math.floor(y)); if (!c || c.kind !== 'road') continue;
      const near = p.segs.some((s) => Math.abs(d - s.s) < 0.3 && s.s > 0); if (near) continue; // none on the corners
      m.at(() => { m.move(x, y, 0.004).turn(a); m.paint(own, 0.55, 0.03 + 0.46 * ((d / 8) % 1), 0); const w = 0.075, t = 0.04; for (const s of [1, -1]) m.quad([w * 0.55, 0, 0], [w * 0.55 - t, 0, 0], [-w * 0.55 - t, s * w, 0], [-w * 0.55, s * w, 0], [0, 0, -9]); });
    }
    // round the outside: a dark ledge, a thin line of the layer's light, a wall, and rough rock hanging below
    const lp = loops(cells, has);
    for (const P of lp) {
      const g = 0.075, o1 = offset(P, g), o2 = offset(P, g + 0.028), o3 = offset(P, g + 0.05), o4 = offset(P, -0.16), n = P.length;
      const V = (p, z) => [p[0], p[1], z];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, a = P[i], b = P[j], nx = b[1] - a[1], ny = a[0] - b[0], l = Math.hypot(nx, ny) || 1, inn = [(a[0] + b[0]) / 2 - (nx / l) * 3, (a[1] + b[1]) / 2 - (ny / l) * 3, -0.2], under = [a[0], a[1], -9];
        m.paint(mix('#23262e'), 0, 0, 0.6); m.quad(V(a, -0.03), V(b, -0.03), V(o1[j], -0.03), V(o1[i], -0.03), under);
        m.quad(V(a, -0.03), V(b, -0.03), V(b, PLAT - 0.06), V(a, PLAT - 0.06), inn);
        m.paint(own, 0.62, 0, 0); m.quad(V(o1[i], -0.02), V(o1[j], -0.02), V(o2[j], -0.02), V(o2[i], -0.02), under); m.quad(V(o2[i], -0.02), V(o2[j], -0.02), V(o2[j], -0.06), V(o2[i], -0.06), inn);
        m.paint(mix('#2c3039'), 0, 0, 0.8); m.quad(V(o3[i], -0.06), V(o3[j], -0.06), V(o3[j], -0.3), V(o3[i], -0.3), inn, [1, 1, 0.75, 0.75]); m.quad(V(o2[i], -0.06), V(o2[j], -0.06), V(o3[j], -0.06), V(o3[i], -0.06), under);
        m.paint(mix('#23262e'), 0, 0, 1); m.quad(V(o3[i], -0.3), V(o3[j], -0.3), V(o4[j], -0.58), V(o4[i], -0.58), inn, [0.75, 0.75, 0.45, 0.45]);
        // hanging rock with a few crystals in it
        const ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
        for (let t = 0.25; t < l; t += 0.38 + r() * 0.3) {
          const w = 0.12 + r() * 0.16, h = 0.18 + r() * r() * 0.75, bx = a[0] + ux * t - (nx / l) * (0.06 + r() * 0.12), by = a[1] + uy * t - (ny / l) * (0.06 + r() * 0.12);
          m.at(() => { m.move(bx, by, -0.42).turn(r() * 6).size(1, 1, -1); m.fade = (x, y, z) => Math.max(0.3, 0.8 + (z + 0.4) * 0.6); m.paint(mix(r() < 0.5 ? '#2a2d36' : '#33373f'), 0, 0, 1).gem(5, [[w, 0], [w * 0.75, h * 0.45], [0.004, h]], 0, true); m.fade = null; });
          if (r() < 0.16) m.at(() => { m.move(a[0] + ux * t + (nx / l) * 0.03, a[1] + uy * t + (ny / l) * 0.03, -0.2).turn(Math.atan2(ny, nx)).lean(1.1 + r() * 0.5); m.paint(own, 0.36, 0, 0).crystal(5, 0.035 + r() * 0.03, 0.16 + r() * 0.16, 0.5); });
        }
      }
    }
    return m;
  };
  LF.shapes = { reg, star, rect, offset, loops };
})(window.LF);
