/* Layerfall - the little stage in the panels: one tower turning on a cut stone, with the next upgrade floating above it.
   Press Upgrade and the piece drops into place. Research uses it too: a tower or ability you don't have yet is a hologram
   until you unlock it. It has its own small WebGL canvas, moved to whichever panel is open.
   Without WebGL2 the panel shows a still picture instead. */
(function (LF) {
  'use strict';
  const no = () => false, H = (LF.Hero = { on: false, warm: no, show: no, hide: no, upgrade: no, flash: no, frame: no });
  if (!LF.Stage) return; // the 2D version of the game
  const Q = LF.Q, rgb = LF.rgb, TAU = Math.PI * 2, WHITE = [1, 1, 1], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const { reg } = LF.shapes;
  let S = null, cv = null, dead = false, o = null, t = 0, turn = 0, drop = null, hit = 9, bits = [], shake = 0, seen = null, size = [0, 0, 0];
  const slabs = new Map();
  /* the stone it stands on, edged in the tower's colour */
  function slab(hex) {
    let m = slabs.get(hex);
    if (m) return m;
    m = new LF.Model(); slabs.set(hex, m);
    const a = reg(8, 0.66, TAU / 16);
    m.paint('#3b3f4a', 0, 0.1, 1).prism(a, -0.2, 0, 0.05);
    m.paint(hex, 0.55, 0.2).collar(reg(8, 0.7, TAU / 16), reg(8, 0.665, TAU / 16), -0.13, -0.09);
    m.paint('#262a33', 0, 0, 1).prism(reg(8, 0.6, TAU / 16), -0.4, -0.2, 0.02);
    m.at(() => { m.move(0, 0, -0.38).size(1, 1, -1); m.paint('#1c1f27', 0, 0, 1); const r = LF.rng(9); for (let i = 0; i < 9; i++) m.at(() => { m.turn(i * 2.4 + r()).move(0.12 + r() * 0.36, 0, 0); m.gem(5, [[0.16, 0], [0.11, 0.12], [0.004, 0.2 + r() * 0.34]], 0, true); }); });
    return m;
  }
  function start() {
    if (S || dead) return !!S && !S.lost;
    cv = document.createElement('canvas'); cv.className = 'hero3d'; cv.setAttribute('aria-hidden', 'true'); cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%';
    try { S = new LF.Stage(cv, { alpha: true, quality: 2, shadowMax: 768 }); S.setBounds(-0.9, -0.9, 0.9, 0.9, -0.5, 1.5); } catch (e) { S = null; dead = true; }
    return !!S;
  }
  /* make it ready while nothing else is going on, so the first panel opens without a hitch */
  H.warm = function () { if (!start() || H.on) return; S.resize(64, 64); o = { type: 'pulse', lv: 1, next: 2, gem: null }; draw(0); o = null; };
  /* box: the element to live in. what: { key, type (a tower) or prop (see LF.propModel), lv (0: not yours yet),
     next (level whose piece floats above, or 0), gem (crystal colour), color, zoom } */
  H.show = function (box, what) {
    if (!box || !start()) return false;
    const same = o && o.key === what.key;
    if (!same) { turn = -0.9; drop = null; hit = 9; bits = []; shake = 0; }
    o = Object.assign({}, what); H.on = true;
    if (cv.parentNode !== box) box.appendChild(cv);
    size[0] = 0; return true;
  };
  H.hide = function () { if (!H.on) return; H.on = false; o = null; if (cv && cv.parentNode) cv.parentNode.removeChild(cv); };
  /* the tower went up a level: the floating piece comes down */
  H.upgrade = function (lv, next) { if (!o) return; drop = { lv, t: 0 }; o.lv = lv; o.next = next; };
  /* it got better, but nothing was added: just the light and the sparks */
  H.flash = function () { if (o) { drop = null; land(); } };
  function land() { const still = LF.R && LF.R.reduced; hit = 0; shake = still ? 0 : 1; for (let i = 0; i < 26; i++) { const a = Math.random() * TAU, v = 1.2 + Math.random() * 2.4; bits.push({ x: 0, y: 0, z: 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 1 + Math.random() * 3, t: 0, d: 0.35 + Math.random() * 0.3 }); } }
  H.frame = function (dt) {
    if (!H.on || !o) return;
    if (!cv.isConnected) { H.hide(); return; }
    if (S.lost) { cv.parentNode.classList.remove('live'); H.hide(); return; } // the graphics chip was taken away: show the still picture
    const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2.5, window.devicePixelRatio || 1);
    if (!w || !h) return;
    if (size[0] !== w || size[1] !== h || size[2] !== d) { size = [w, h, d]; S.resize(Math.round(w * d), Math.round(h * d)); }
    draw(dt);
  };
  function draw(dt) {
    const R = LF.R, still = R && R.reduced; t += dt; if (!still) turn += dt * 0.55; hit += dt; shake = Math.max(0, shake - dt * 3);
    const hex = o.color || LF.TOWERS[o.type].color, col = rgb(hex), W = S.w, Hh = S.h, j = shake * shake * Hh * 0.03, mx = !o.prop && o.lv >= LF.MAX_LEVEL;
    const whole = (l) => (o.prop ? LF.propModel(o.prop) : LF.towerModel(o.type, l)), piece = (l) => (o.prop ? LF.propModel(o.prop) : LF.pieceModel(o.type, l));
    const zoom = o.zoom || 1, cam = LF.camera({ tx: 0, ty: 0, tz: o.next || drop ? 0.36 : 0.24, yaw: 0, tilt: 0.98, s: Math.min(W, Hh * 0.96) * 0.54 * zoom, dist: 7, cx: W / 2 + (Math.random() * 2 - 1) * j, cy: Hh * 0.52 + (Math.random() * 2 - 1) * j, vw: W, vh: Hh });
    S.begin(cam, { t, back: false, vig: 0, bloom: 0.55, tint: col });
    const L = S.layer({ z: 0, holoC: [lerp(col[0], 0.7, 0.5), lerp(col[1], 1, 0.5), lerp(col[2], 1.2, 0.5), 0.72] }), yaw = Q.yaw(turn), gem = o.gem || rgb(LF.RES.jade.color), sp = LF.SPIN[o.prop || o.type];
    L.put(slab(mx ? '#ffbf2e' : hex), 0, 0, 0, 1, yaw, null);
    const put = (m, z, s, extra) => { if (!m) return; const f = extra || {}, P = (k, q) => { if (!k) return; let x = 0, y = 0; if (k === m.spin && sp && sp.x) { x = Math.cos(turn) * sp.x * s; y = Math.sin(turn) * sp.x * s; } const r = k === m.spin ? Q.mul(yaw, Q.yaw(still ? 0.4 : t * ((sp && sp.speed) || 1))) : q; if (f.ghost) L.ghost(k, x, y, z, s, r, gem, f.ghost); else L.put(k, x, y, z, s, r, gem, f.flash || 0, f.squash || 0, 0, f.rise || 0, 0); }; P(m.base, yaw); P(m.head, yaw); P(m.spin, yaw); };
    let lv = o.lv;
    if (drop) {
      drop.t += dt; const p = drop.t / 0.17;
      if (p < 1) { lv = drop.lv - 1; put(piece(drop.lv), 0.62 * (1 - p * p), 1, { flash: 0.5 * p }); }
      else { drop = null; land(); }
    }
    const k = clamp(hit / 0.4, 0, 1), f = { flash: 0.6 * (1 - k) * (1 - k), squash: hit < 0.4 ? 0.3 * (1 - k) * Math.cos(k * 9) : 0 };
    if (lv > 0) put(whole(lv), 0, 1, f);
    if (hit < 0.5) { const q = hit / 0.5; S.flat(0, 0, 0.03, 0.4 + q * 0.9, col, 2.4 * (1 - q), 0, 1, 0.05, 0.3); S.glow(0, 0, 0.3, 0.85, col, 1.2 * (1 - q) * (1 - q)); L.light(0, 0, 0.9, 2, col, 3 * (1 - q)); }
    // the piece you could add next
    if (o.next && !drop) {
      const up = clamp((hit - 0.3) / 0.35, 0, 1), bob = still ? 0 : 0.035 * Math.sin(t * 2.2), z = (o.next === 1 ? 0.13 : 0.6) + bob + (1 - up) * 0.25; // level 1 is the whole thing
      if (up > 0) { put(piece(o.next), z, 1, { ghost: (0.75 + 0.25 * Math.sin(t * 3)) * up * (o.prop ? 0.6 : 1) }); S.flat(0, 0, z - 0.06, 0.46, col, 0.42 * up, 0, 6, 0.03, 14); }
    }
    if (mx) for (let i = 0; i < 9; i++) { const p = (t * 0.35 + i / 9) % 1, a = i * 2.4 + t * 0.4; S.glow(Math.cos(a) * 0.55, Math.sin(a) * 0.55, p * 1.1, 0.05, rgb('#ffd257'), 2.2 * Math.sin(Math.PI * p)); }
    for (const b of bits) { b.t += dt; b.vz -= 9 * dt; const u = 0.05; b.x += b.vx * dt; b.y += b.vy * dt; b.z = Math.max(0.02, b.z + b.vz * dt); if (b.t < b.d) S.line(b.x - b.vx * u, b.y - b.vy * u, b.z - b.vz * u, b.x, b.y, b.z, 0.022, i3(col), 6 * (1 - b.t / b.d), 2, 0.8, 2); }
    bits = bits.filter((b) => b.t < b.d);
    S.render();
  }
  const i3 = (c) => [lerp(c[0], 1, 0.4), lerp(c[1], 1, 0.4), lerp(c[2], 1, 0.4)];
})(window.LF);
