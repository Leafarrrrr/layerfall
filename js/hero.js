/* Layerfall - the little stage in the panels: one thing turning on a cut stone, with the next piece floating above it.
   Press the button and the piece drops into place. Towers stand here, and so does whatever a piece of research builds
   (works.js); a tower or ability you don't have yet is a hologram until you unlock it.
   It has its own small WebGL canvas, moved to whichever panel is open, and it takes the pictures for the research tree.
   Without WebGL2 the panel shows a still picture instead. */
(function (LF) {
  'use strict';
  const no = () => false, H = (LF.Hero = { on: false, can: no, warm: no, show: no, hide: no, upgrade: no, build: no, photo: no, frame: no });
  if (!LF.Stage) return; // the 2D version of the game
  const Q = LF.Q, rgb = LF.rgb, TAU = Math.PI * 2, GOLD = '#ffbf2e', clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const { reg } = LF.shapes, calm = () => !!(LF.R && LF.R.reduced);
  let S = null, cv = null, dead = false, o = null, t = 0, turn = 0, vel = 0, drop = null, queue = [], pace = 0.3, hit = 9, soft = 1, bits = [], shake = 0, size = [0, 0, 0];

  /* ---------- the stone ---------- */
  const kept = new Map(), memo = (k, fn) => { let m = kept.get(k); if (!m) { kept.set(k, (m = new LF.Model())); fn(m); } return m; };
  const flat = (n) => (n === 8 ? TAU / 16 : 0); // turned so that a side faces you
  /* hex: the colour of the line of light round it, or none; n: how many sides; deep: with the rock that hangs under it */
  const slab = (hex, n, deep) => memo(`${hex}|${n}|${deep}`, (m) => {
    const a = flat(n); m.paint('#3b3f4a', 0, 0.1, 1).prism(reg(n, 0.66, a), -0.2, 0, 0.05);
    if (hex) m.paint(hex, 0.55, 0.2).collar(reg(n, 0.7, a), reg(n, 0.665, a), -0.13, -0.09);
    m.paint('#262a33', 0, 0, 1).prism(reg(n, 0.6, a), deep ? -0.4 : -0.26, -0.2, 0.02);
    if (deep) m.at(() => { m.move(0, 0, -0.38).size(1, 1, -1); m.paint('#1c1f27', 0, 0, 1); const r = LF.rng(9); for (let i = 0; i < 9; i++) m.at(() => { m.turn(i * 2.4 + r()).move(0.12 + r() * 0.36, 0, 0); m.gem(5, [[0.16, 0], [0.11, 0.12], [0.004, 0.2 + r() * 0.34]], 0, true); }); });
  });
  /* the line of light as blocks, one per level, lit for the ones you have. They run from angle a to angle b */
  const blocks = (hex, n, lit, a, b) => memo(`${hex}|${n}|${lit}|${a}`, (m) => {
    const w = (b - a) / n, gap = w * 0.13, s = TAU / 8, at = (q, r, z) => { const e = ((((q - TAU / 16) % s) + s) % s) - s / 2, d = (r * Math.cos(s / 2)) / Math.cos(e); return [Math.cos(q) * d, Math.sin(q) * d, z]; };
    for (let i = 0; i < n; i++) {
      const p = a + w * i + gap, q = a + w * (i + 1) - gap, lo = Math.min(p, q), hi = Math.max(p, q), as = [lo]; for (let v = Math.ceil(lo / s - 0.5) * s + s / 2; v < hi - 0.001; v += s) if (v > lo + 0.001) as.push(v); as.push(hi);
      if (i < lit) m.paint(hex, 0.5, 0.3); else m.paint('#4a5263', 0, 0.4);
      for (let k = 1; k < as.length; k++) { const u = as[k - 1], v = as[k]; m.quad(at(u, 0.715, -0.165), at(v, 0.715, -0.165), at(v, 0.715, -0.055), at(u, 0.715, -0.055), [0, 0, -0.11]); m.quad(at(u, 0.715, -0.055), at(v, 0.715, -0.055), at(v, 0.655, -0.055), at(u, 0.655, -0.055), [0, 0, -9]); }
    }
  });
  const holo = (c, k) => [lerp(c[0], 0.7, k), lerp(c[1], 1, k), lerp(c[2], 1.2, k), k < 0.5 ? 0.86 : 0.72]; // k: how pale

  function start() {
    if (S || dead) return !!S && !S.lost;
    cv = document.createElement('canvas'); cv.className = 'hero3d'; cv.setAttribute('aria-hidden', 'true'); cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%';
    try { S = new LF.Stage(cv, { alpha: true, quality: 2, shadowMax: 768 }); S.setBounds(-0.9, -0.9, 0.9, 0.9, -0.5, 1.5); } catch (e) { S = null; dead = true; }
    return !!S;
  }
  H.can = start;
  /* make it ready while nothing else is going on, so the first panel opens without a hitch */
  H.warm = function () { if (!start() || H.on) return; S.resize(64, 64); o = { type: 'pulse', lv: 1, next: 2, gem: null }; draw(0); o = null; };
  /* box: the element to live in. what: { key, type (a tower), prop (see LF.propModel) or work (see works.js; two of them: you
     get to pick one), lv (0: not yours yet), next (level whose piece floats above, or 0), max (levels, for a work), gem (crystal colour), color } */
  H.show = function (box, what) {
    if (!box || !start()) return false;
    if (!o || o.key !== what.key) { drop = null; queue = []; hit = 9; soft = 1; bits = []; shake = vel = 0; turn = -0.9; if (what.max) { const f = what.next ? LF.workPiece(what.work, what.next).face : null; turn = f === null ? LF.WORKS[what.work].yaw || 0 : TAU / 4 - f; } }
    o = Object.assign({}, what); H.on = true;
    if (cv.parentNode !== box) box.appendChild(cv);
    size[0] = 0; return true;
  };
  H.hide = function () { if (!H.on) return; H.on = false; o = null; drop = null; queue = []; if (cv && cv.parentNode) cv.parentNode.removeChild(cv); };
  /* the tower went up a level: the floating piece comes down */
  H.upgrade = function (lv, next) { if (!o) return; queue = []; drop = { lv, t: 0, last: true }; o.lv = lv - 1; o.next = next; };
  /* levels a to b, one after the other. next: what floats above when they are all on. each(level, last) is told as they land */
  H.build = function (a, b, next, each) {
    if (!o) return;
    for (const q of queue) q.last = false; if (drop) drop.last = false;
    if (calm()) { queue = []; drop = null; o.lv = b - 1; a = b; }
    for (let l = a; l <= b; l++) queue.push({ lv: l, t: 0, last: l === b, each });
    pace = clamp(2.2 / queue.length, 0.13, 0.3); o.next = next;
  };
  function land(d) {
    const g = !!o.max && d.last && d.lv >= o.max, p = o.max ? LF.workPiece(o.work, d.lv) : null, c = Math.cos(turn), s = Math.sin(turn), m = p ? p.mid : [0, 0], x = m[0] * c - m[1] * s, y = m[0] * s + m[1] * c, z = p ? (p.low + p.top) * 0.5 : 0.3;
    hit = 0; soft = d.last ? 1 : 0.45; shake = calm() ? 0 : d.last ? 1 : 0.45;
    for (let i = 0; i < (g ? 60 : d.last ? 26 : 9); i++) { const a = Math.random() * TAU, v = 1.2 + Math.random() * (g ? 3.4 : 2.4); bits.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 1 + Math.random() * (g ? 4.4 : 3), t: 0, d: 0.35 + Math.random() * (g ? 0.6 : 0.3), g }); }
  }

  /* ---------- drawing ---------- */
  /* levels a to b of what stands here, z above the stone. e: ghost (0-1, a hologram), flash, squash */
  function stand(L, w, a, b, z, s, yaw, T, e) {
    if (Array.isArray(w.work)) { w.work.forEach((id, i) => LF.putWork(L, id, 1, 1, z, s * 0.6, yaw + (LF.WORKS[id].yaw || 0), T, Object.assign({ x: i ? 0.36 : -0.36 }, e))); return; }
    if (w.work) { LF.putWork(L, w.work, a, b, z, s, yaw, T, e); return; }
    const m = w.prop ? LF.propModel(w.prop) : a > 1 ? LF.pieceModel(w.type, a) : LF.towerModel(w.type, b), sp = LF.SPIN[w.prop || w.type] || {}, Y = Q.yaw(yaw), gem = w.gem || rgb(LF.RES.jade.color), x = (sp.x || 0) * s;
    const put = (k, q, px, py) => { if (!k) return; if (e.ghost) L.ghost(k, px, py, z, s, q, gem, e.ghost * (w.prop ? 0.6 : 1)); else L.put(k, px, py, z, s, q, gem, e.flash || 0, e.squash || 0, 0, 0, 0); };
    put(m.base, Y, 0, 0); put(m.head, Y, 0, 0); put(m.spin, Q.mul(Y, Q.yaw(T * (sp.speed || 1))), Math.cos(yaw) * x, Math.sin(yaw) * x);
  }
  H.frame = function (dt) {
    if (!H.on || !o) return;
    if (!cv.isConnected) { H.hide(); return; }
    if (S.lost) { cv.parentNode.classList.remove('live'); H.hide(); return; } // the graphics chip was taken away: show the still picture
    const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2.5, window.devicePixelRatio || 1);
    if (!w || !h) return;
    if (size[0] !== w || size[1] !== h || size[2] !== d) { size = [w, h, d]; S.resize(Math.round(w * d), Math.round(h * d)); }
    draw(dt);
  };
  /* A work turns the place where its next piece goes towards you, and sways there. While several pieces go on it spins. */
  function table(dt) {
    let v = 0.55;
    if (o.max && queue.length) v = 3.2;
    else if (o.max && (drop || hit < 0.5)) v = 0;
    else if (o.max && o.next) { const f = LF.workPiece(o.work, o.next).face; if (f !== null) { const d = TAU / 4 - f + 0.42 * Math.sin(t * 0.7) - turn; v = clamp((d - Math.round(d / TAU) * TAU) * 4, -6, 6); } }
    vel += (v - vel) * (1 - Math.exp(-dt * 10)); turn += vel * dt;
  }
  function draw(dt) {
    const still = calm(); t += dt; hit += dt; shake = Math.max(0, shake - dt * 3);
    if (!drop && queue.length && hit > pace * 0.4) drop = queue.shift();
    if (!still) table(dt);
    const hex = o.color || LF.TOWERS[o.type].color, col = rgb(hex), W = S.w, Hh = S.h, T = still ? 0.4 : t, room = o.max ? LF.workRoom(o.work) : null, j = shake * shake * Hh * 0.03, jx = (Math.random() * 2 - 1) * j, jy = (Math.random() * 2 - 1) * j;
    // a work is drawn as big as fits when it's finished and its last piece floats above it, so you see it grow
    let s = Math.min(W, Hh * 0.96) * 0.54, cy = Hh * 0.52, tz = o.next || drop ? 0.36 : 0.24;
    if (room) { const up = (room.high - 0.3) * 0.96, dn = 1.02; tz = 0.3; s = Math.min(W * 0.56, (Hh * 0.975) / (up + dn)); cy = Hh - s * dn - Math.max(0, Hh - s * (up + dn)) * 0.3; }
    const cam = LF.camera({ tx: 0, ty: 0, tz, yaw: 0, tilt: 0.98, s, dist: 7, cx: W * (room ? 0.54 : 0.5) + jx, cy: cy + jy, vw: W, vh: Hh });
    S.begin(cam, { t, back: false, vig: 0, bloom: 0.55, tint: col });
    const L = S.layer({ z: 0, holoC: holo(col, 0.5) });
    let told = null;
    if (drop) {
      const fall = queue.length || !drop.last ? pace * 0.6 : 0.17, from = room && drop.lv > 1 ? room.up[drop.lv] + 0.12 : 0.62; drop.t += dt; const p = drop.t / fall;
      if (p < 1) stand(L, o, drop.lv, drop.lv, from * (1 - p * p), 1, turn, T, { flash: 0.5 * p });
      else { told = drop; drop = null; o.lv = told.lv; land(told); }
    }
    const lv = o.lv, top = room ? lv >= o.max : !!o.type && lv >= LF.MAX_LEVEL;
    const k = clamp(hit / 0.4, 0, 1), flash = 0.6 * (1 - k) * (1 - k) * soft, squash = hit < 0.4 ? 0.3 * (1 - k) * Math.cos(k * 9) * soft : 0, yaw = Q.yaw(turn);
    L.put(slab(room ? null : top ? GOLD : hex, 8, true), 0, 0, 0, 1, yaw, null);
    if (room) { L.put(blocks(top ? GOLD : hex, o.max, lv, TAU * 0.75, -TAU * 0.25), 0, 0, 0, 1, yaw, null); if (lv > 0) { stand(L, o, 1, lv - 1, 0, 1, turn, T, { flash: soft < 1 ? 0 : flash * 0.3, squash }); stand(L, o, lv, lv, 0, 1, turn, T, { flash: Math.min(0.8, flash * 1.4), squash }); } } // the new piece flashes, the rest hardly: many of them in a row must not flicker
    else if (lv > 0) stand(L, o, 1, lv, 0, 1, turn, T, { flash, squash });
    if (hit < 0.5) { const q = hit / 0.5, c = top && room ? rgb(GOLD) : col, lit = soft < 1 ? 0.12 : 1; S.flat(0, 0, 0.03, 0.4 + q * Math.min(0.9, W * 0.47 / s - 0.4), c, 2.4 * (1 - q) * soft, 0, 1, 0.05, 0.3); S.glow(0, 0, 0.3, 0.85, c, 1.2 * (1 - q) * (1 - q) * lit); L.light(0, 0, 0.9, 2, c, 3 * (1 - q) * lit); }
    // the piece you could add next, and where it will go
    if (o.next && !drop && !queue.length) {
      const up = clamp((hit - 0.3) / 0.35, 0, 1), bob = still ? 0 : 0.035 * Math.sin(t * 2.2), z = (room ? room.up[o.next] : o.next === 1 ? 0.13 : 0.6) + bob + (1 - up) * 0.25; // level 1 is the whole thing
      if (up > 0) {
        stand(L, o, o.next, o.next, z, 1, turn, T, { ghost: (0.75 + 0.25 * Math.sin(t * 3)) * up });
        const p = room && lv > 0 ? LF.workPiece(o.work, o.next) : null;
        if (p && p.face !== null) { const c = Math.cos(turn), n = Math.sin(turn), x = p.mid[0] * c - p.mid[1] * n, y = p.mid[0] * n + p.mid[1] * c; S.line(x, y, p.low, x, y, p.low + z, 0.016, col, 1.1 * up, 10, 0.2, 5); S.glow(x, y, p.low + 0.02, 0.09, col, 1.1 * up); }
        else S.flat(0, 0, (p ? Math.max(0.03, p.low) : 0) + z - 0.06, 0.46, col, 0.42 * up, 0, 6, 0.03, 14);
      }
    }
    if (top) for (let i = 0; i < 9; i++) { const p = (t * 0.35 + i / 9) % 1, a = i * 2.4 + t * 0.4; S.glow(Math.cos(a) * 0.55, Math.sin(a) * 0.55, p * (room ? 1.4 : 1.1), 0.05, rgb('#ffd257'), 2.2 * Math.sin(Math.PI * p)); }
    for (const b of bits) { b.t += dt; b.vz -= 9 * dt; const u = 0.05; b.x += b.vx * dt; b.y += b.vy * dt; b.z = Math.max(0.02, b.z + b.vz * dt); if (b.t < b.d) S.line(b.x - b.vx * u, b.y - b.vy * u, b.z - b.vz * u, b.x, b.y, b.z, 0.022, b.g ? rgb('#ffd257') : pale(col), 6 * (1 - b.t / b.d), 2, 0.8, 2); }
    bits = bits.filter((b) => b.t < b.d);
    S.render();
    if (told && told.each) told.each(told.lv, told.last);
  }
  const pale = (c) => [lerp(c[0], 1, 0.4), lerp(c[1], 1, 0.4), lerp(c[2], 1, 0.4)];

  /* a picture of one on its stone, for the research tree. out: the canvas to fill; q: how many of its pixels go into one unit of the
     tree; x, y: where the middle of the stone goes. what: as in show, and dark: only its shape, because it is still a secret.
     Says 'rough' when it had to be drawn smaller than it likes, because a panel is open */
  H.photo = function (out, what, q, x, y) {
    if (!start()) return false;
    // with a panel open it makes do with the size the canvas has: changing that twice for every piece that lands would stutter
    const most = H.on && size[0] ? Math.max(1, Math.min(S.w / out.width, S.h / out.height)) : 2, best = Math.min(2, 640 / out.width), big = Math.min(most, best), W = Math.floor(out.width * big), Hh = Math.floor(out.height * big), c = out.getContext('2d'), col = rgb(what.color), one = !what.type && !what.prop, id = typeof what.work === 'string' ? what.work : '', top = what.max > 1 && what.lv >= what.max && !what.dark;
    if (S.w < W || S.h < Hh) { S.resize(Math.max(S.w, W), Math.max(S.h, Hh)); size[0] = 0; }
    S.begin(LF.camera({ tx: 0, ty: 0, tz: 0, yaw: 0, tilt: 0.98, s: 60 * q * big, dist: 9, cx: x * q * big, cy: y * q * big, vw: S.w, vh: S.h }), { t: 0.4, back: false, vig: 0, bloom: 0.5, tint: col, exp: 1.05 });
    const L = S.layer({ z: 0, holoC: holo(col, 0.12) }), n = one ? 8 : 6, yaw = one ? (id && LF.WORKS[id].yaw) || 0 : -0.62, room = what.max ? LF.workRoom(id) : null, k = room ? clamp(Math.min(0.74 / room.r, 1.32 / room.top), 1, 1.25) : one ? 1.1 : what.type ? 1.32 : 1.14;
    L.put(slab(what.max > 1 ? null : what.dark ? '#4a5263' : what.color, n, false), 0, 0, 0, 1, Q.id, null);
    if (what.max > 1) L.put(blocks(top ? GOLD : what.color, what.max, what.dark || what.ghost ? 0 : what.lv, TAU * 7 / 16, TAU / 16), 0, 0, 0, 1, Q.id, null);
    if (what.ghost) stand(L, what, 1, 1, 0.05, k, yaw, 0.4, { ghost: what.ghost }); else stand(L, what, 1, what.lv, 0, k, yaw, 0.4, {});
    S.render(); if (S.lost || !S.targets) return false;
    c.clearRect(0, 0, out.width, out.height); c.imageSmoothingQuality = 'high'; c.drawImage(cv, 0, 0, W, Hh, 0, 0, out.width, out.height);
    if (what.dark) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(12,15,21,.8)'; c.fillRect(0, 0, out.width, out.height); }
    c.globalCompositeOperation = 'destination-in'; // its glow fades out before the edge, or you'd see where the picture ends
    for (const [x1, y1, n] of [[out.width, 0, out.width], [0, out.height, out.height]]) { const g = c.createLinearGradient(0, 0, x1, y1), e = (7 * q) / n; g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(e, '#000'); g.addColorStop(1 - e, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, out.width, out.height); }
    c.globalCompositeOperation = 'source-over';
    return big < best - 0.05 ? 'rough' : true;
  };
})(window.LF);
