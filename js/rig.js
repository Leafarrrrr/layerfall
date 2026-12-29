/* Layerfall - the camera rig: how far you have zoomed in and where you have moved to. ui.js moves it with fingers, the mouse
   and keys; the boards (render.js, render2d.js) draw with it. Looking straight at a layer (0) and the Fan (1) each keep
   their own place. k is the zoom, where 1 shows everything; x and y are how far you moved, in tiles.
   A board has area, fit, focus, view and reduced, and answers two questions: under(q, sx, sy), which tile is under a point
   on the screen when the rig is at q, and room(m), the edges of what there is to look at. */
(function (LF) {
  'use strict';
  const FAR = 0.6, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), home = () => ({ k: 1, x: 0, y: 0 });

  class Rig {
    constructor(R) { this.R = R; this.clear(); }
    /* at: where it is, to: where it is going. grip: fingers are holding it. run: it is sliding after they let go */
    clear() { this.at = [home(), home()]; this.to = [home(), home()]; this.grip = this.run = null; }
    copy(o) { for (const k of ['at', 'to']) this[k] = o[k].map((q) => Object.assign({}, q)); }
    get m() { return this.R.view.target > 0.5 ? 1 : 0; }

    /* pixels per tile before any zoom, and how close you can get: a tile about as wide as two fingers */
    size(m) { return m ? this.R.fit.sStack : this.R.fit.sFlat; }
    near(m) { return clamp(150 / this.size(m), 2.5, 6); }
    mid() { const a = this.R.area; return [a.x + a.w / 2, a.y + a.h / 2]; }
    /* the Fan moves as one flat picture, so there x and y are places in that picture */
    under(m, q, sx, sy) {
      if (!m) return this.R.under(q, sx, sy);
      const f = this.R.fit, [mx, my] = this.mid();
      return { x: ((sx - mx) / q.k + mx - f.cxS) / f.sStack + q.x, y: ((sy - my) / q.k + my - f.cyS) / f.sStack + q.y };
    }
    /* the same for a finger, because the board may have slid out of a panel's way */
    touch(m, q, sx, sy) { const F = this.R.focus; return m ? this.under(m, q, sx, sy) : this.under(m, q, sx - F.x, sy - F.y); }
    /* move q so that the place p is under the finger */
    pin(m, q, p, sx, sy) { const u = this.touch(m, q, sx, sy); q.x += p.x - u.x; q.y += p.y - u.y; }
    /* the middle of the screen has to stay over the board, so you can't lose it: how far is it past the edge? */
    over(m, q) { const r = this.R.room(m), p = this.under(m, q, ...this.mid()); return [p.x - clamp(p.x, r[0], r[2]), p.y - clamp(p.y, r[1], r[3])]; }
    hold(m, q) { const o = this.over(m, q); q.x -= o[0]; q.y -= o[1]; }
    /* the screen changed shape */
    fix() { for (const m of [0, 1]) for (const q of [this.at[m], this.to[m]]) { q.k = clamp(q.k, FAR, this.near(m)); this.hold(m, q); } }

    /* ---------- fingers: d is how far apart two of them are, 0 for one ---------- */
    grab(sx, sy, d) { if (!this.R.fit) return; const m = this.m, q = this.at[m]; this.run = null; Object.assign(this.to[m], q); this.grip = { m, k: q.k, d: d || 0, p: this.touch(m, q, sx, sy), sx, sy }; }
    /* past the closest, the furthest or the edge it gets heavy, and springs back when you let go */
    drag(sx, sy, d) {
      const g = this.grip; if (!g || !this.R.fit) return;
      const m = g.m, q = this.at[m], hi = this.near(m), k = g.d && d ? (g.k * d) / g.d : g.k;
      q.k = k > hi ? hi * Math.pow(k / hi, 0.3) : k < FAR ? FAR * Math.pow(k / FAR, 0.3) : k;
      this.pin(m, q, g.p, sx, sy); g.sx = sx; g.sy = sy;
      const o = this.over(m, q); q.x -= o[0] * 0.7; q.y -= o[1] * 0.7;
      Object.assign(this.to[m], q);
    }
    /* vx, vy: how fast the finger was moving, in pixels a second */
    drop(vx, vy, pinched) {
      const g = this.grip; this.grip = null; if (!g || !this.R.fit) return;
      const m = g.m, q = this.at[m], t = this.to[m], p = this.touch(m, q, g.sx, g.sy), o = this.over(m, q);
      t.k = clamp(q.k, FAR, this.near(m)); this.pin(m, t, p, g.sx, g.sy); this.hold(m, t);
      if (pinched && t.k < 1.08) { t.x = t.y = 0; if (t.k > 0.93) t.k = 1; } // pinched all the way out: show everything, in the middle
      else if (Math.abs(t.k - 1) < 0.02 && Math.hypot(t.x, t.y) * this.size(m) < 16) Object.assign(t, home()); // only a slip of the finger
      else if (!this.R.reduced && !o[0] && !o[1] && Math.hypot(vx, vy) > 90) { const h = 0.01, u = this.touch(m, q, g.sx - vx * h, g.sy - vy * h); this.run = { m, x: (u.x - p.x) / h, y: (u.y - p.y) / h }; }
    }
    /* a finger lands on the board: stop it. Was it still going fast? Then that touch was only meant to stop it */
    stop() { const r = this.run; this.run = null; return !!r && Math.hypot(r.x, r.y) * this.size(r.m) * this.at[r.m].k > 240; }

    /* ---------- mouse wheel, keys and buttons ---------- */
    /* zoom around a point on the screen; zooming out brings the board back to the middle */
    zoom(sx, sy, f) {
      const m = this.m, t = this.to[m], was = t.k, p = this.touch(m, t, sx, sy), pull = (k) => clamp((k - 1) / 0.6, 0, 1);
      this.run = null; t.k = clamp(t.k * f, FAR, this.near(m));
      if (Math.abs(f - 1) > 0.05 && Math.abs(t.k - 1) < 0.05) t.k = 1;
      this.pin(m, t, p, sx, sy);
      if (t.k < was) { const q = pull(was) && pull(t.k) / pull(was); t.x *= q; t.y *= q; }
      this.hold(m, t);
    }
    nudge(dx, dy) { const m = this.m, t = this.to[m], s = this.size(m) * t.k; this.run = null; t.x += dx / s; t.y += dy / s; this.hold(m, t); }
    reset() { this.run = null; Object.assign(this.to[this.m], home()); }
    /* the Fan always opens with every layer in view */
    fresh() { this.run = null; this.at[1] = home(); this.to[1] = home(); }
    /* you tapped a tile in the Fan: look at it, as close up as you were */
    show(x, y) {
      const q = this.at[0]; this.run = null; q.k = this.to[0].k;
      if (q.k > 1.05) { const u = this.under(0, q, ...this.mid()); q.x += x - u.x; q.y += y - u.y; this.hold(0, q); } else q.x = q.y = 0;
      Object.assign(this.to[0], q);
    }
    moved(m) { const t = this.to[m === undefined ? this.m : m]; return Math.abs(t.k - 1) > 0.02 || Math.hypot(t.x, t.y) > 0.1; }
    still() { const q = this.at[this.m], t = this.to[this.m]; return !this.grip && !this.run && q.k === t.k && q.x === t.x && q.y === t.y; }

    tick(dt) {
      if (!this.R.fit) return;
      const r = this.run;
      if (r) { // let go while moving: it slides on, slows down, and stops at the edge
        const q = this.at[r.m]; q.x += r.x * dt; q.y += r.y * dt;
        const o = this.over(r.m, q), k = Math.exp(-4.5 * dt); q.x -= o[0]; q.y -= o[1]; r.x = o[0] ? 0 : r.x * k; r.y = o[1] ? 0 : r.y * k;
        Object.assign(this.to[r.m], q); if (Math.hypot(r.x, r.y) * this.size(r.m) * q.k < 14) this.run = null;
      }
      const f = this.R.reduced ? 1 : 1 - Math.exp(-14 * dt);
      for (const m of [0, 1]) {
        const q = this.at[m], t = this.to[m]; if (this.grip && this.grip.m === m) continue;
        if (Math.abs(t.k / q.k - 1) < 0.002 && Math.hypot(t.x - q.x, t.y - q.y) * this.size(m) * q.k < 0.3) { Object.assign(q, t); continue; }
        // in step with 1 / zoom, so the place you zoom in on stays put on the way
        q.k = 1 / (1 / q.k + (1 / t.k - 1 / q.k) * f); q.x += (t.x - q.x) * f; q.y += (t.y - q.y) * f;
      }
    }
  }
  LF.Rig = Rig;
})(window.LF);
