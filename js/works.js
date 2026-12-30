/* Layerfall - what research builds. Every piece of research has a thing of its own, and every level bolts one more piece
   onto it, with a name. roots.js stands it in the tree, hero.js turns it on the stone in the panel.
   Made with the same builder as models.js: board tiles, z up, and the side that faces you is +y.
   b stays put; s[0], s[1].. turn by themselves (see `spin`: speed, how high they
   sit (z), how they lean; bob goes up and down, fall drops from one height to another, over and over).
   on(level) says whether that level's piece belongs. yaw is how it stands for its picture in the tree. */
(function (LF) {
  'use strict';
  const TAU = Math.PI * 2, A = LF.Art, { reg, star, rect } = LF.shapes, lit = A.shade, own = (t) => LF.TOWERS[t].color;
  const INK = '#1b1e26', IRON = '#343945', STEEL = '#6b7488', PALE = '#c3cddf', GOLD = '#ffbf2e', FIRE = '#ff5208', EMBER = '#ffa31a';

  /* ---------- parts that many of them use ---------- */
  /* a flat plate stood on edge: points are [out, up], t is half its thickness */
  const plate = (m, pts, t, bev, lift) => m.at(() => { m.turn(-TAU / 4).lean(TAU / 4); const p = pts.map(([r, u]) => [-u, r]); m.prism(p, 0, t, bev, lift); m.size(1, 1, -1).prism(p, 0, t, bev, lift); });
  /* a prism you can also see from below */
  const solid = (m, pts, z0, z1, bev, lift) => { m.prism(pts, z0, z1, bev, lift); const c = [0, 0]; for (const p of pts) { c[0] += p[0] / pts.length; c[1] += p[1] / pts.length; } m.cap(pts, z0, 0, [c[0], c[1], z1]); };
  /* a round body: rings of [radius, height], straight up */
  const lathe = (m, rows, n, rot) => { const R = rows.map(([r, z]) => [reg(n, Math.max(r, 0.001), rot), z]), last = R.length - 1; for (let i = 0; i < last; i++) m.skirt(R[i][0], R[i][1], R[i + 1][0], R[i + 1][1], [0, 0, (R[i][1] + R[i + 1][1]) / 2]); m.cap(R[0][0], R[0][1], 0, [0, 0, R[0][1] + 1]); m.cap(R[last][0], R[last][1], 0, [0, 0, R[last][1] - 1]); };
  const pipe = (m, pts, r, n) => { for (let i = 1; i < pts.length; i++) m.tube(pts[i - 1], pts[i], r, r, n || 6); };
  /* a crystal pointing any way: turn round, then lean over */
  const spike = (m, x, y, z, turn, lean, n, r, h, tip) => m.at(() => { m.move(x, y, z).turn(turn).lean(lean).crystal(n, r, h, tip); });
  /* stood on its edge, facing you */
  const facing = (m, x, y, z, fn) => m.at(() => { m.move(x, y, z).roll(TAU / 4); fn(); });
  const coin = (m, x, y, z, r, turn, lean) => m.at(() => { m.move(x, y, z).turn(turn || 0).lean(lean || 0); const h = r * 0.2; m.paint('#ffc531', 0.05, 0.95); solid(m, reg(6, r, TAU / 12), -h, h, h * 0.8); m.paint('#ffe48a', 0.12, 0.95).prism(reg(6, r * 0.5, TAU / 12), h, h * 1.5, h * 0.4, h * 0.2); });
  const jewel = (m, x, y, z, s, hex, turn, lean) => m.at(() => { m.move(x, y, z).turn(turn || 0).lean(lean || 0).size(s); m.paint(hex, 0.24, 1).gem(6, [[0.003, -0.34], [0.26, -0.02], [0.24, 0.08], [0.12, 0.2]]); });
  /* a stone foot with a line of light round it */
  const foot = (m, r, h, hex, n) => { const k = n || 8, t = TAU / k / 2; m.paint(IRON, 0, 0.3).prism(reg(k, r, t), 0, h, h * 0.45); m.paint(hex, 0.5, 0.2).collar(reg(k, r * 0.88, t), reg(k, r * 0.8, t), h - 0.012, h + 0.012); };
  /* one of the enemies, standing on something */
  const foe = (m, type, z, s, turn) => m.at(() => { const i0 = m.d.length, f = m.fade; m.move(0, 0, z + { regular: 0.225, fast: 0.04, flyer: 0.12, diver: 0.2 }[type] * s || z).turn(turn || 0).size(s); LF.foeModel(m, type); m.fade = f; m.flap = 0; for (let i = i0 + 6; i < m.d.length; i += 15) m.d[i] = 0; });
  /* lightning from a to b: a bent bar of light */
  const bolt = (m, a, b, r, seed, n) => { const q = LF.rng(seed), k = n || 5, P = Array.from({ length: k + 1 }, (_, i) => { const t = i / k, j = i && i < k ? 0.085 : 0; return [a[0] + (b[0] - a[0]) * t + (q() - 0.5) * j * 2, a[1] + (b[1] - a[1]) * t + (q() - 0.5) * j * 2, a[2] + (b[2] - a[2]) * t + (q() - 0.5) * j * 2]; }); pipe(m, P, r, 4); };
  const flame = (m, x, y, z, turn, lean, r, h, hex, glow) => m.at(() => { m.move(x, y, z).turn(turn).lean(lean); m.paint(hex, glow || 0.5, 0.3).gem(5, [[r * 0.5, 0], [r, h * 0.26], [r * 0.55, h * 0.62], [0.003, h]]); });

  const W = {};

  /* ---------- Economy ---------- */
  W.coins = {
    names: ['Strongbox', 'First coins', 'Steel bands', 'Coin heap', 'Open lid', 'Left stack', 'Right stack', 'Gem lock', 'Gem pile', 'Gold trim'], yaw: -0.42,
    make(b, s, on) {
      const RED = '#dc2f52', x = 0.35, y = 0.23, r = LF.rng(12), four = (fn) => { for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) fn(u, v); };
      if (on(1)) { b.paint(RED, 0, 0.65).collar(rect(-x, -y, x, y), rect(-x + 0.05, -y + 0.05, x - 0.05, y - 0.05), 0.04, 0.34, 0.02); b.paint('#3a0f1c', 0, 0.2).box(-x + 0.04, -y + 0.04, 0.05, x - 0.04, y - 0.04, 0.1); b.paint(INK, 0, 0.5); four((u, v) => b.box(u * (x - 0.1), v * (y - 0.1), 0, u * (x + 0.014), v * (y + 0.014), 0.07, 0.01)); }
      if (on(2)) for (const [u, v] of [[-0.2, -0.08], [0.01, -0.1], [0.21, -0.07], [-0.11, 0.07], [0.1, 0.08], [0.24, 0.1], [-0.24, 0.1]]) coin(b, u, v, 0.17 + r() * 0.03, 0.1, r() * 3, 0.12);
      if (on(3)) { b.paint(PALE, 0, 0.8); for (const u of [-0.19, 0.19]) for (const v of [-1, 1]) { b.box(u - 0.035, v * y, 0.03, u + 0.035, v * (y + 0.024), 0.352, 0.006); b.box(u - 0.035, v * (y - 0.056), 0.33, u + 0.035, v * (y + 0.024), 0.358, 0.006); } }
      if (on(4)) for (let i = 0; i < 17; i++) { const a = i * 2.4, d = 0.055 * Math.sqrt(i), u = Math.cos(a) * d * 1.25, v = Math.sin(a) * d * 0.74; coin(b, u, v, 0.43 - d * 0.62, 0.095, r() * 3, 0.2 + d * 1.6); }
      if (on(5)) b.at(() => { b.move(0, -y - 0.005, 0.345).roll(-1.95); b.paint(RED, 0, 0.65); solid(b, rect(-x, 0, x, 0.46), 0, 0.13, 0.05, 0); b.paint('#ffb23e', 0.05, 0.5).at(() => { b.size(1, 1, -1).prism(rect(-x + 0.05, 0.05, x - 0.05, 0.41), -0.01, 0.006); }); b.paint(PALE, 0, 0.8); for (const u of [-0.19, 0.19]) b.box(u - 0.035, 0.02, 0.05, u + 0.035, 0.48, 0.145, 0.01); });
      if (on(6)) for (let i = 0; i < 4; i++) coin(b, -0.5 + (i % 2) * 0.014, 0.13, 0.025 + i * 0.05, 0.12, i * 0.5);
      if (on(7)) { for (let i = 0; i < 7; i++) coin(b, 0.5 - (i % 2) * 0.014, 0.05, 0.025 + i * 0.05, 0.12, i * 0.6); coin(b, 0.44, 0.3, 0.09, 0.11, 1.2, 1.0); }
      if (on(8)) { b.at(() => { b.move(0, y + 0.02, 0.2); b.paint(GOLD, 0.06, 0.9); plate(b, [[-0.085, -0.1], [0.085, -0.1], [0.1, 0.03], [0, 0.13], [-0.1, 0.03]], 0.026, 0.012); }); facing(b, 0, y + 0.045, 0.2, () => { b.paint('#5ff0ff', 0.5, 1).gem(6, [[0.05, 0], [0.045, 0.02], [0.02, 0.045]]); }); }
      if (on(9)) { jewel(b, -0.12, 0.05, 0.5, 0.42, LF.RES.jade.color, 0.4, 0.5); jewel(b, 0.09, 0.06, 0.5, 0.42, LF.RES.amethyst.color, 2, 0.5); jewel(b, -0.01, -0.06, 0.55, 0.42, LF.RES.cobalt.color, 1, 0.2); }
      if (on(10)) { b.paint(GOLD, 0.12, 0.95).collar(rect(-x - 0.022, -y - 0.03, x + 0.022, y + 0.03), rect(-x + 0.03, -y + 0.03, x - 0.03, y - 0.03), 0.335, 0.372, 0.01); four((u, v) => b.box(u * (x - 0.05), v * (y - 0.05), 0.03, u * (x + 0.022), v * (y + 0.028), 0.14, 0.012)); b.at(() => { b.move(0, -y - 0.005, 0.345).roll(-1.95); b.paint(GOLD, 0.12, 0.95).collar(rect(-x - 0.02, 0.0, x + 0.02, 0.485), rect(-x + 0.035, 0.05, x - 0.035, 0.425), -0.012, 0.04, 0.008); }); }
    },
  };
  W.bounty = {
    names: ['Bounty coin', 'Cube trophy', 'Dart trophy', 'Tank trophy', 'Flyer trophy', 'Armour trophy', 'Healer trophy', 'Diver trophy', 'Boss trophy', 'Gold hoop'], spin: [{ speed: 0.9 }], yaw: 0.1,
    make(b, s, on) {
      if (on(1)) { foot(b, 0.2, 0.07, GOLD); s[0].at(() => { s[0].move(0, 0, 0.68).lean(TAU / 4); for (const k of [1, -1]) s[0].at(() => { s[0].size(1, 1, k); s[0].paint('#ffc531', 0.06, 0.95).prism(reg(6, 0.3, TAU / 12), 0, 0.065, 0.04); s[0].paint('#ffe48a', 0.14, 0.95).prism(reg(6, 0.16, TAU / 12), 0.065, 0.09, 0.018, 0.014); }); }); b.paint(STEEL, 0, 0.6).tube([0, 0, 0.06], [0, 0, 0.4], 0.032, 0.024, 6); }
      ['regular', 'fast', 'tank', 'flyer', 'armored', 'healer', 'diver'].forEach((t, i) => { if (on(i + 2)) b.at(() => { b.turn(TAU / 4 + (i * TAU) / 7).move(0.44, 0, 0); b.paint('#3f4656', 0, 0.4).prism(reg(6, 0.13), 0, 0.055, 0.02); b.paint(LF.ENEMIES[t].color, 0.45).collar(reg(6, 0.112), reg(6, 0.094), 0.05, 0.062); foe(b, t, 0.058, t === 'tank' ? 0.42 : 0.5, 0); }); });
      if (on(9)) foe(b, 'boss', 0.07, 0.5, 0.26);
      if (on(10)) { s[0].paint(GOLD, 0.14, 0.95).at(() => { s[0].move(0, 0, 0.68).lean(TAU / 4); s[0].hoop(0.37, 0.03, 0, 12, 5); s[0].ring(6, () => { s[0].move(0.39, 0, 0).lean(TAU / 4).crystal(4, 0.03, 0.1, 0.6); }, TAU / 12); }); }
    },
  };
  W.minerSpeed = {
    names: ['Pick', 'Left blade', 'Right blade', 'Grip wraps', 'Steel socket', 'Crystal bed', 'Left jet', 'Right jet', 'Power core', 'Gold edges'], yaw: -0.36,
    make(b, s, on) {
      const Y = '#ffc52e', held = (fn) => b.at(() => { b.move(-0.12, 0, 0.0).lean(0.2); fn(); }), blade = (k) => held(() => { b.size(k, 1, 1); b.paint(PALE, 0, 0.95); plate(b, [[0.09, 0.64], [0.32, 0.62], [0.52, 0.44], [0.56, 0.45], [0.46, 0.66], [0.3, 0.78], [0.09, 0.82]], 0.045, 0.03); });
      if (on(1)) {
        [[0.02, 0.02, 0.2, 0.13], [-0.24, 0.12, 0.13, 0.1], [0.2, -0.14, 0.13, 0.09], [0.06, 0.24, 0.11, 0.07]].forEach(([x, y, r, h], i) => b.at(() => { b.move(x, y, 0).turn(i); b.paint(i % 2 ? '#4b5468' : '#59637a', 0, 0.4).prism(reg(5, r), 0, h, 0.04, 0.02); }));
        held(() => { b.paint(Y, 0, 0.6).tube([0, 0, 0.06], [0, 0, 0.88], 0.044, 0.04, 6); b.paint(STEEL, 0, 0.7).box(-0.1, -0.07, 0.65, 0.1, 0.07, 0.81, 0.03); for (const k of [1, -1]) b.at(() => { b.size(k, 1, 1); plate(b, [[0.08, 0.67], [0.26, 0.66], [0.31, 0.7], [0.25, 0.75], [0.08, 0.79]], 0.036, 0.02); }); });
      }
      if (on(2)) blade(-1);
      if (on(3)) blade(1);
      if (on(4)) held(() => { b.paint(INK, 0, 0.5); for (const z of [0.2, 0.285, 0.37, 0.455]) b.tube([0, 0, z], [0, 0, z + 0.05], 0.056, 0.056, 6); });
      if (on(5)) held(() => { b.paint(Y, 0, 0.7).box(-0.13, -0.095, 0.63, 0.13, 0.095, 0.83, 0.035); b.paint(INK, 0, 0.6); for (const x of [-0.085, 0.085]) for (const z of [0.67, 0.78]) b.tube([x, -0.105, z], [x, 0.105, z], 0.018, 0.018, 6); });
      if (on(6)) [[-0.4, 0.1, 0.42, 0.075, 'jade', 0.3], [-0.3, -0.24, 0.3, 0.06, 'cobalt', 0.35], [0.36, 0.14, 0.38, 0.07, 'amethyst', 0.25], [0.2, 0.36, 0.26, 0.055, 'jade', 0.4], [-0.12, 0.38, 0.2, 0.05, 'cobalt', 0.45], [0.42, -0.12, 0.24, 0.05, 'jade', 0.4]].forEach(([x, y, h, r, c, l]) => { b.paint(LF.RES[c].color, 0.24, 1); spike(b, x, y, 0, Math.atan2(y, x), l, 6, r, h, 0.42); });
      const jet = (k) => held(() => { b.size(k, 1, 1).move(0.27, 0, 0.77).lean(-0.16); b.paint(STEEL, 0, 0.8).tube([0, 0, -0.02], [0, 0, 0.13], 0.062, 0.058, 8); b.paint(INK, 0, 0.5).tube([0, 0, 0.12], [0, 0, 0.17], 0.066, 0.076, 8); flame(b, 0, 0, 0.16, 0, 0, 0.062, 0.27, FIRE, 0.34); flame(b, 0, 0, 0.17, 0.5, 0, 0.036, 0.15, '#ffd34a', 0.6); });
      if (on(7)) jet(-1);
      if (on(8)) jet(1);
      if (on(9)) held(() => { for (const k of [1, -1]) b.at(() => { b.size(1, k, 1); facing(b, 0, 0.095, 0.73, () => { b.paint(INK, 0, 0.6).prism(reg(6, 0.068), 0, 0.014, 0.004); b.paint('#5ff0ff', 0.66, 1).gem(6, [[0.05, 0.012], [0.045, 0.03], [0.02, 0.055]]); }); }); });
      if (on(10)) held(() => { b.paint(GOLD, 0.14, 0.95); for (const k of [1, -1]) b.at(() => { b.size(k, 1, 1); plate(b, [[0.4, 0.55], [0.535, 0.42], [0.585, 0.43], [0.49, 0.65], [0.44, 0.7]], 0.052, 0.02); }); b.tube([0, 0, 0.83], [0, 0, 0.9], 0.066, 0.05, 6); b.tube([0, 0, 0.13], [0, 0, 0.175], 0.064, 0.064, 6); });
    },
  };
  W.waveBonus = {
    names: ['Silver cup', 'Left handle', 'Right handle', 'Wide foot', 'Name plates', 'Wave band', 'Left laurel', 'Right laurel', 'Coin fill', 'Gold star'], spin: [{ speed: 1.1 }], yaw: 0,
    make(b, s, on) {
      const handle = (k) => b.at(() => { b.size(k, 1, 1); b.paint(PALE, 0, 0.95); pipe(b, [[0.25, 0, 0.62], [0.4, 0, 0.64], [0.46, 0, 0.56], [0.4, 0, 0.44], [0.2, 0, 0.36]], 0.032, 6); b.paint('#8fd0ff', 0.4, 0.9).ball(0.042, 0.46, 0, 0.56); });
      const laurel = (k) => b.at(() => { b.size(k, 1, 1).move(0, 0.04, 0); const at = (a) => [Math.cos(a) * 0.56, 0, 0.42 + Math.sin(a) * 0.46]; b.paint('#1f8a3e', 0, 0.5); pipe(b, [-1.0, -0.6, -0.2, 0.2, 0.6, 0.9].map(at), 0.016, 5); for (let i = 0; i < 6; i++) for (const o of [1, -1]) { const a = -0.85 + i * 0.34, q = at(a); b.at(() => { b.move(q[0], 0, q[2]).lean(-a + o * 0.62); b.paint(o > 0 ? '#3fd05c' : '#8bf08a', 0.06, 0.7); plate(b, [[0, 0], [0.055, 0.075], [0.004, 0.17], [-0.05, 0.075]], 0.02, 0.01, 0.008); }); } });
      if (on(1)) { b.paint(PALE, 0, 0.95); lathe(b, [[0.19, 0], [0.17, 0.05], [0.07, 0.1], [0.045, 0.2]], 8, TAU / 16); b.paint('#8fd0ff', 0.3, 0.9).gem(8, [[0.05, 0.19], [0.085, 0.235], [0.05, 0.28]]); b.paint(PALE, 0, 0.95); lathe(b, [[0.06, 0.27], [0.18, 0.36], [0.26, 0.5], [0.285, 0.7]], 8, TAU / 16); b.paint(lit(PALE, 0.35), 0, 0.95).collar(reg(8, 0.3, TAU / 16), reg(8, 0.25, TAU / 16), 0.69, 0.73, 0.01); b.paint('#1a2230', 0, 0.2).cap(reg(8, 0.255, TAU / 16), 0.702, 0, [0, 0, 0]); }
      if (on(2)) handle(-1);
      if (on(3)) handle(1);
      if (on(4)) { b.paint('#3a4d80', 0, 0.7).collar(reg(8, 0.36, TAU / 16), reg(8, 0.17, TAU / 16), 0, 0.08, 0.025); b.paint('#5fa8ff', 0.5).collar(reg(8, 0.3, TAU / 16), reg(8, 0.275, TAU / 16), 0.075, 0.09); }
      if (on(5)) for (const k of [1, -1]) b.at(() => { b.size(1, k, 1).move(0, 0.335, 0.045); b.paint(GOLD, 0.1, 0.9); plate(b, [[-0.12, -0.036], [0.12, -0.036], [0.105, 0.036], [-0.105, 0.036]], 0.02, 0.008); b.paint('#5a3c00', 0, 0.3); for (const z of [-0.012, 0.012]) b.box(-0.07, 0.02, z - 0.005, 0.07, 0.023, z + 0.005); });
      if (on(6)) { const wv = reg(16, 1).map(([x, y], i) => [x, y, i % 2]); b.paint('#2f9bff', 0.5, 0.8); for (let i = 0; i < 16; i++) { const p = wv[i], q = wv[(i + 1) % 16], z = (k) => 0.53 + (k ? 0.045 : -0.045), R = (h) => 0.275 + (h - 0.5) * 0.14; b.tube([p[0] * R(z(p[2])), p[1] * R(z(p[2])), z(p[2])], [q[0] * R(z(q[2])), q[1] * R(z(q[2])), z(q[2])], 0.022, 0.022, 5); } }
      if (on(7)) laurel(-1);
      if (on(8)) laurel(1);
      if (on(9)) for (let i = 0; i < 12; i++) { const a = i * 2.4, d = 0.058 * Math.sqrt(i); coin(b, Math.cos(a) * d, Math.sin(a) * d, 0.8 - d * 0.4, 0.085, a, 0.15 + d * 1.6); }
      if (on(10)) { s[0].at(() => { s[0].move(0, 0, 1.04); s[0].paint(GOLD, 0.2, 0.95); plate(s[0], star(5, 0.19, 0.085, TAU / 4), 0.03, 0.01, 0.045); }); b.paint(GOLD, 0.14, 0.95).collar(reg(8, 0.315, TAU / 16), reg(8, 0.262, TAU / 16), 0.7, 0.755, 0.012); }
    },
  };
  W.shield = {
    names: ['First plate', 'Second plate', 'Third plate', 'Fourth plate', 'Golden plate'], spin: [{ speed: 0.5 }, { speed: -0.8 }], yaw: 0.3,
    make(b, s, on) {
      if (on(1)) { foot(b, 0.3, 0.08, '#57e6f5', 6); b.paint(INK, 0, 0.6).prism(reg(6, 0.13), 0.08, 0.14, 0.02); s[1].at(() => { s[1].move(0, 0, 0.55).size(1.15); s[1].paint('#57e6f5', 0.3, 1).gem(6, [[0.003, -0.32], [0.2, 0], [0.003, 0.34]], 0, true); s[1].paint('#ffffff', 0.62, 1).gem(6, [[0.003, -0.13], [0.09, 0], [0.003, 0.14]], 0.4, true); }); }
      for (let i = 0; i < 5; i++) if (on(i + 1)) s[0].at(() => {
        const g = i === 4, m = s[0]; m.turn(TAU / 4 + (i * TAU) / 5).move(0.46, 0, 0.5).lean(0.1); m.paint(g ? GOLD : '#9fb4d8', g ? 0.1 : 0, 0.95);
        m.at(() => { m.turn(TAU / 4); plate(m, [[-0.2, 0.2], [-0.21, -0.08], [0, -0.28], [0.21, -0.08], [0.2, 0.2], [0, 0.26]], 0.032, 0.022); });
        for (const k of [1, -1]) m.at(() => { m.turn(TAU / 4 * k).move(0, -0.034, 0); m.paint(g ? '#fff3c4' : '#ff4263', 0.5, 0.7); plate(m, [[0, 0.03], [0.045, 0.075], [0.095, 0.03], [0.095, -0.01], [0, -0.11], [-0.095, -0.01], [-0.095, 0.03], [-0.045, 0.075]], 0.012, 0.004); });
      });
      if (on(5)) { b.paint(GOLD, 0.14, 0.95).collar(reg(6, 0.34), reg(6, 0.29), 0.05, 0.1, 0.012); }
    },
  };

  /* ---------- Gunners ---------- */
  W.pulseDmg = {
    names: ['Main barrel', 'Barrel two', 'Barrel three', 'Barrel four', 'Barrel five', 'Barrel six', 'Barrel seven', 'Front clamp', 'Back clamp', 'Ammo drum', 'Ammo belt', 'Cooling fins', 'Hot muzzles', 'Side lamps', 'Gold crown'], spin: [{ speed: 1.5 }], yaw: 0.2,
    make(b, s, on) {
      const C = own('pulse'), m = s[0], barrel = (x, y, r, z0, z1) => { m.paint(STEEL, 0, 0.7).tube([x, y, z0], [x, y, z1], r, r * 0.92, 8); m.paint(INK, 0, 0.5).tube([x, y, z1 - 0.05], [x, y, z1 + 0.02], r * 1.25, r * 1.2, 8); m.paint(C, 0.85).tube([x, y, z1 + 0.02], [x, y, z1 + 0.024], r * 0.7, r * 0.6, 8); };
      if (on(1)) { foot(b, 0.36, 0.09, C); m.paint(C, 0, 0.6); lathe(m, [[0.22, 0.09], [0.28, 0.16], [0.28, 0.28], [0.19, 0.37]], 8, TAU / 16); m.paint(INK, 0, 0.4).prism(reg(8, 0.15, TAU / 16), 0.36, 0.41, 0.02); barrel(0, 0, 0.06, 0.38, 1.0); }
      const spot = [2, 1, 3, 0, 4, 5].map((k) => (k * TAU) / 6);
      for (let i = 0; i < 6; i++) if (on(i + 2)) { const a = spot[i]; barrel(Math.cos(a) * 0.145, Math.sin(a) * 0.145, 0.05, 0.34, 0.9); }
      if (on(8)) { m.paint(C, 0, 0.7); solid(m, reg(6, 0.235, 0), 0.72, 0.79, 0.02); m.paint(PALE, 0, 0.8).collar(reg(6, 0.25, 0), reg(6, 0.225, 0), 0.74, 0.77); }
      if (on(9)) { m.paint(C, 0, 0.7); solid(m, reg(6, 0.255, 0), 0.47, 0.55, 0.022); m.paint(PALE, 0, 0.8).collar(reg(6, 0.27, 0), reg(6, 0.245, 0), 0.495, 0.525); }
      if (on(10)) b.at(() => { b.turn(0.35).move(0.47, 0, 0.16); b.paint(IRON, 0, 0.6).tube([0, -0.13, 0], [0, 0.13, 0], 0.15, 0.15, 10); b.paint(GOLD, 0.06, 0.9).tube([0, -0.05, 0], [0, 0.05, 0], 0.156, 0.156, 10); b.paint(C, 0.6).tube([0, 0.13, 0], [0, 0.134, 0], 0.09, 0.08, 10); b.paint(IRON, 0, 0.6).box(-0.24, -0.05, -0.03, -0.1, 0.05, 0.08, 0.02); });
      if (on(11)) for (let i = 0; i < 15; i++) b.at(() => { b.turn(0.95 + i * 0.335).move(0.46, 0, 0); b.paint(GOLD, 0.03, 0.9).tube([0, 0, 0], [0, 0, 0.13], 0.046, 0.046, 6); b.paint(C, 0.4, 0.7).gem(6, [[0.042, 0.13], [0.036, 0.17], [0.003, 0.225]], 0, true); });
      if (on(12)) m.ring(6, () => { m.paint(lit(C, 0.35), 0.1, 0.7); plate(m, [[0.19, 0.55], [0.32, 0.57], [0.35, 0.66], [0.3, 0.71], [0.19, 0.71]], 0.013, 0.005); });
      if (on(13)) { m.paint('#f2ffc4', 0.72); for (const a of spot) { m.at(() => { m.move(Math.cos(a) * 0.145, Math.sin(a) * 0.145, 0.915); m.hoop(0.062, 0.015, 0, 8, 4); }); } m.at(() => { m.move(0, 0, 1.02); m.hoop(0.075, 0.018, 0, 8, 4); }); }
      if (on(14)) b.ring(4, () => { b.move(0.34, 0, 0.09); b.paint(IRON, 0, 0.6).prism(reg(6, 0.06), 0, 0.05, 0.015); b.paint(C, 0.75, 0.6).gem(6, [[0.04, 0.05], [0.045, 0.085], [0.018, 0.13]]); }, TAU / 8);
      if (on(15)) { m.paint(GOLD, 0.14, 0.95).collar(star(6, 0.31, 0.235, 0), star(6, 0.225, 0.19, 0), 0.785, 0.85, 0.014); m.ring(6, () => { m.move(0.265, 0, 0.84); m.crystal(4, 0.03, 0.13, 0.7); }); m.collar(reg(8, 0.3, TAU / 16), reg(8, 0.26, TAU / 16), 0.2, 0.26, 0.012); }
    },
  };
  W.sniperDmg = {
    names: ['Long round', 'Steel tip', 'Base plate', 'Blue band', 'First fin', 'Second fin', 'Third fin', 'Fourth fin', 'Light slots', 'Twist line', 'Aim ring', 'Swept wings', 'Side darts', 'Second ring', 'Gold point'], spin: [{ speed: 0.7, z: 0.8 }, { speed: -0.5, z: 0.56 }], yaw: 0.25,
    make(b, s, on) {
      const C = own('sniper'), ICE = '#8fe0ff';
      if (on(1)) { foot(b, 0.24, 0.06, C); b.paint('#d8a24a', 0, 0.9); lathe(b, [[0.15, 0.06], [0.15, 0.1], [0.125, 0.115], [0.125, 0.5], [0.095, 0.6], [0.095, 0.64]], 8, TAU / 16); b.paint(C, 0.03, 0.8); lathe(b, [[0.09, 0.63], [0.088, 0.76], [0.055, 0.92], [0.003, 1.06]], 8, TAU / 16); }
      if (on(2)) { b.paint(PALE, 0, 1); lathe(b, [[0.076, 0.86], [0.07, 0.9], [0.04, 1.0], [0.002, 1.13]], 8, TAU / 16); }
      if (on(3)) { b.paint('#38507f', 0, 0.7).collar(reg(8, 0.33, TAU / 16), reg(8, 0.14, TAU / 16), 0, 0.075, 0.025); b.ring(4, () => { b.paint(PALE, 0, 0.8).move(0.26, 0, 0.07).prism(reg(6, 0.03), 0, 0.02, 0.008); }); }
      if (on(4)) { b.paint(C, 0.55, 0.6).collar(reg(8, 0.142, TAU / 16), reg(8, 0.12, TAU / 16), 0.4, 0.46, 0.01); b.paint(ICE, 0.7).collar(reg(8, 0.146, TAU / 16), reg(8, 0.12, TAU / 16), 0.42, 0.44); }
      for (let i = 0; i < 4; i++) if (on(i + 5)) b.at(() => { b.turn(TAU / 8 + ([1, 0, 2, 3][i] * TAU) / 4); b.paint(C, 0.02, 0.8); plate(b, [[0.11, 0.09], [0.36, 0.02], [0.4, 0.14], [0.22, 0.3], [0.11, 0.38]], 0.02, 0.012); b.paint(ICE, 0.6); plate(b, [[0.36, 0.045], [0.376, 0.042], [0.402, 0.135], [0.38, 0.15]], 0.024, 0.002); });
      if (on(9)) b.ring(4, () => { b.paint(ICE, 0.75).box(0.112, -0.018, 0.17, 0.128, 0.018, 0.37); });
      if (on(10)) { b.paint('#ffffff', 0.55); pipe(b, Array.from({ length: 19 }, (_, i) => { const a = i * 0.5, z = 0.63 + i * 0.0125, r = 0.092 - Math.max(0, z - 0.76) * 0.2; return [Math.cos(a) * r, Math.sin(a) * r, z]; }), 0.012, 4); }
      if (on(11)) { s[0].paint(ICE, 0.6, 0.6).hoop(0.25, 0.018, 0, 14, 4); s[0].paint(C, 0.4, 0.7); s[0].ring(4, () => s[0].box(0.2, -0.016, -0.016, 0.32, 0.016, 0.016)); }
      if (on(12)) b.ring(4, () => { b.paint(PALE, 0, 0.9); plate(b, [[0.085, 0.7], [0.2, 0.62], [0.215, 0.67], [0.075, 0.84]], 0.013, 0.006); }, 0);
      if (on(13)) b.ring(4, () => { b.move(0.45, 0, 0); b.paint(IRON, 0, 0.5).prism(reg(6, 0.07), 0, 0.03, 0.01); b.paint('#d8a24a', 0, 0.9); lathe(b, [[0.048, 0.03], [0.048, 0.17], [0.034, 0.21]], 6); b.paint(C, 0.1, 0.8); lathe(b, [[0.032, 0.21], [0.028, 0.27], [0.002, 0.35]], 6); }, 0);
      if (on(14)) { s[1].paint(C, 0.5, 0.7).hoop(0.36, 0.02, 0, 16, 4); s[1].paint(ICE, 0.7); s[1].ring(3, () => { s[1].move(0.36, 0, 0); s[1].gem(4, [[0.002, -0.06], [0.042, 0], [0.002, 0.06]], 0, true); }); }
      if (on(15)) { b.paint(GOLD, 0.16, 1); lathe(b, [[0.07, 0.95], [0.058, 1.0], [0.002, 1.17]], 8, TAU / 16); b.collar(reg(8, 0.17, TAU / 16), reg(8, 0.12, TAU / 16), 0.075, 0.12, 0.012); b.collar(reg(8, 0.14, TAU / 16), reg(8, 0.1, TAU / 16), 0.5, 0.54, 0.01); }
    },
  };
  W.gunRange = {
    names: ['Spyglass', 'Wide lens', 'Eyepiece', 'Front leg', 'Left leg', 'Right leg', 'Finder scope', 'Focus wheels', 'Range dial', 'Gold rings'], yaw: 0.62,
    make(b, s, on) {
      const C = '#2f7dff', LENS = '#8fe9ff', held = (fn) => b.at(() => { b.move(0, 0, 0.56).lean(1.02); fn(); }), ring = (r, z, w, k) => b.collar(reg(10, r), reg(10, r - k), z, z + w, 0.008), leg = (i) => b.at(() => { b.turn((i * TAU) / 3); b.paint('#d8a24a', 0, 0.8).tube([0.03, 0, 0.44], [0.44, 0, 0.03], 0.034, 0.026, 6); b.paint(INK, 0, 0.5).tube([0.22, 0, 0.253], [0.27, 0, 0.203], 0.042, 0.042, 6); b.paint(INK).prism(reg(6, 0.06).map(([x, y]) => [x + 0.45, y]), 0, 0.04, 0.014); });
      if (on(1)) { foot(b, 0.15, 0.06, C, 6); b.paint(STEEL, 0, 0.7).tube([0, 0, 0.05], [0, 0, 0.5], 0.034, 0.03, 6); b.paint(IRON, 0, 0.6).ball(0.075, 0, 0, 0.5); held(() => { b.paint(C, 0, 0.75).tube([0, 0, -0.26], [0, 0, 0.24], 0.078, 0.092, 10); b.paint(INK, 0, 0.6); ring(0.106, 0.2, 0.06, 0.03); b.paint(LENS, 0.6, 1).tube([0, 0, 0.24], [0, 0, 0.246], 0.076, 0.066, 10); }); }
      if (on(2)) held(() => { b.paint(C, 0, 0.75).tube([0, 0, 0.22], [0, 0, 0.46], 0.11, 0.145, 10); b.paint(INK, 0, 0.6); ring(0.165, 0.42, 0.075, 0.04); b.paint(LENS, 0.62, 1).gem(10, [[0.124, 0.462], [0.1, 0.49], [0.04, 0.51]]); });
      if (on(3)) held(() => { b.paint(INK, 0, 0.6).tube([0, 0, -0.42], [0, 0, -0.24], 0.06, 0.066, 10); b.paint(PALE, 0, 0.9); ring(0.085, -0.46, 0.06, 0.035); b.paint(LENS, 0.5, 1).tube([0, 0, -0.45], [0, 0, -0.44], 0.045, 0.05, 10); });
      if (on(4)) leg(0);
      if (on(5)) leg(1);
      if (on(6)) leg(2);
      if (on(7)) held(() => { b.move(-0.165, 0, 0); b.paint(PALE, 0, 0.9).tube([0, 0, -0.14], [0, 0, 0.18], 0.036, 0.042, 8); b.paint(LENS, 0.7).tube([0, 0, 0.18], [0, 0, 0.186], 0.032, 0.028, 8); b.paint(INK, 0, 0.5); for (const z of [-0.07, 0.09]) b.box(0.02, -0.02, z - 0.02, 0.1, 0.02, z + 0.02); });
      if (on(8)) for (const k of [1, -1]) b.at(() => { b.size(1, k, 1); held(() => { b.move(0, 0.09, -0.06).roll(TAU / 4); b.paint(STEEL, 0, 0.9).prism(star(9, 0.085, 0.07), 0, 0.05, 0.012); b.paint(C, 0.5).prism(reg(6, 0.035), 0.05, 0.062, 0.004); }); });
      if (on(9)) { b.paint(C, 0.5, 0.4).collar(reg(24, 0.6), reg(24, 0.565), 0, 0.03); b.ring(24, (i) => { b.paint(i % 6 ? '#ffffff' : LENS, 0.55).box(i % 6 ? 0.52 : 0.47, -0.008, 0, 0.56, 0.008, 0.024); }); }
      if (on(10)) held(() => { b.paint(GOLD, 0.14, 0.95); ring(0.102, -0.17, 0.045, 0.03); ring(0.112, 0.08, 0.045, 0.03); ring(0.176, 0.48, 0.04, 0.045); });
    },
  };
  /* the two ways a Sniper can shoot */
  W.pierce = {
    names: ['Piercing round'], yaw: 0.3,
    make(b) {
      const C = own('sniper'), RED = LF.ENEMIES.regular.color, r = LF.rng(9); foot(b, 0.5, 0.06, C);
      for (const x of [-0.24, 0.12]) b.at(() => { b.move(x, 0, 0.3); b.paint(IRON, 0, 0.5).tube([0, 0, -0.25], [0, 0, -0.1], 0.03, 0.03, 6); b.paint(RED, 0.08, 0.65); solid(b, rect(-0.09, -0.19, 0.09, 0.19), -0.17, 0.19, 0.035); b.paint('#ffd75a', 0.7); for (const k of [-1, 1]) b.at(() => { b.move(k * 0.094, 0, 0.02).lean(TAU / 4); b.collar(reg(8, 0.092), reg(8, 0.062), -0.008, 0.008); }); });
      b.at(() => { b.move(0, 0, 0.32).lean(TAU / 4); b.paint(PALE, 0, 0.95).tube([0, 0, -0.56], [0, 0, 0.44], 0.05, 0.05, 8); b.paint(C, 0.05, 0.9); lathe(b, [[0.085, 0.36], [0.07, 0.48], [0.002, 0.68]], 8); b.paint(C, 0.02, 0.8); b.ring(4, () => plate(b, [[0.04, -0.56], [0.17, -0.66], [0.17, -0.54], [0.04, -0.36]], 0.014, 0.005), TAU / 8); b.paint('#8fe9ff', 0.75); for (const z of [-0.42, -0.06, 0.3]) b.hoop(0.09, 0.018, z, 10, 4); });
      b.ring(6, () => { b.move(0.34 + r() * 0.1, 0, 0.12 + r() * 0.4).turn(r() * 5).lean(r() * 3); b.paint(RED, 0.1, 0.65).gem(4, [[0.002, -0.045], [0.045, 0], [0.002, 0.055]], 0, true); }, -0.9);
    },
  };
  W.crit = {
    names: ['Critical hit'], spin: [{ speed: 0.5, z: 0.5 }], yaw: 0.5,
    make(b, s) {
      const RED = LF.ENEMIES.regular.color; for (const k of [1, -1]) b.at(() => { b.size(k, 1, 1).move(0.075, 0, 0.23).lean(0.26); b.paint(RED, 0.08, 0.65); solid(b, rect(0, -0.19, 0.19, 0.19), -0.2, 0.19, 0.04); b.paint('#ffd75a', 0.75).box(-0.012, -0.165, -0.17, 0.002, 0.165, 0.165); });
      s[0].paint('#ffcf33', 0.42, 0.7); s[0].ring(3, (i) => { s[0].lean(0.5); for (let k = 0; k < 6; k++) s[0].at(() => { s[0].turn((k * TAU) / 6 + i).move(0.1, 0, 0.1).lean(TAU / 4 - 0.42 - (i % 2) * 0.3); s[0].crystal(4, 0.04, k % 2 ? 0.34 : 0.48, 0.85); }); }); s[0].paint('#fffbe0', 0.8).ball(0.12, 0, 0, 0.02);
      const r = LF.rng(4); b.paint(RED, 0.1, 0.65); b.ring(7, () => { b.move(0.4 + r() * 0.12, 0, 0.05 + r() * 0.3).turn(r() * 5).lean(r() * 3); b.gem(4, [[0.002, -0.05], [0.05, 0], [0.002, 0.06]], 0, true); });
    },
  };

  /* ---------- Blasters ---------- */
  W.mortarDmg = {
    names: ['Shell', 'First fin', 'Second fin', 'Third fin', 'Fourth fin', 'Tail ring', 'Belly band', 'Lit fuse', 'Heat slots', 'Rivets', 'Left charge', 'Right charge', 'Steel cradle', 'Hazard band', 'Gold fins'], yaw: 0.2,
    make(b, s, on) {
      const C = own('mortar'), body = [[0.05, 0.05], [0.17, 0.12], [0.265, 0.25], [0.285, 0.37], [0.235, 0.5], [0.14, 0.62], [0.09, 0.7], [0.085, 0.82]], R = (z) => { for (let i = 1; i < body.length; i++) if (z <= body[i][1]) { const [r0, z0] = body[i - 1], [r1, z1] = body[i]; return r0 + ((r1 - r0) * (z - z0)) / (z1 - z0); } return 0.08; };
      const band = (z0, z1, k, hex, glow) => { b.paint(hex, glow || 0, 0.9); b.skirt(reg(10, R(z0) + k, TAU / 20), z0, reg(10, R(z1) + k, TAU / 20), z1, [0, 0, (z0 + z1) / 2]); };
      const charge = (k) => b.at(() => { b.move(k * 0.44, 0.06, 0.16); b.paint('#3a3f4c', 0, 0.9).ball(0.15, 0, 0, 0); b.paint(C, 0.4, 0.7).hoop(0.142, 0.026, 0, 10, 4); b.paint(PALE, 0, 0.8).tube([0, 0, 0.12], [0, 0, 0.19], 0.045, 0.04, 6); b.paint(EMBER, 0.6).tube([0, 0, 0.19], [0, 0, 0.196], 0.026, 0.02, 6); });
      if (on(1)) { foot(b, 0.17, 0.05, C); b.paint(C, 0, 0.75); lathe(b, body, 10, TAU / 20); b.paint(INK, 0, 0.5).tube([0, 0, 0.78], [0, 0, 0.85], 0.1, 0.09, 10); }
      for (let i = 0; i < 4; i++) if (on(i + 2)) b.at(() => { b.turn(TAU / 8 + ([1, 0, 2, 3][i] * TAU) / 4); b.paint('#3f4656', 0, 0.8); plate(b, [[0.075, 0.6], [0.3, 0.74], [0.33, 0.98], [0.24, 1.0], [0.075, 0.84]], 0.022, 0.012); b.paint(C, 0.3, 0.7); plate(b, [[0.29, 0.76], [0.31, 0.75], [0.336, 0.96], [0.31, 0.965]], 0.026, 0.003); });
      if (on(6)) { b.paint(PALE, 0, 0.95).collar(reg(12, 0.35), reg(12, 0.31), 0.86, 0.94, 0.012); }
      if (on(7)) { band(0.3, 0.36, 0.014, PALE); band(0.36, 0.42, 0.014, PALE); }
      if (on(8)) { b.paint('#d9c7a0', 0, 0.3); pipe(b, [[0, 0, 0.84], [0.01, 0, 0.95], [0.05, 0.02, 1.03], [0.12, 0.03, 1.07], [0.19, 0.02, 1.05]], 0.016, 5); b.paint(EMBER, 0.75).at(() => { b.move(0.21, 0.02, 1.05); b.ball(0.036, 0, 0, 0); }); b.at(() => { b.move(0.21, 0.02, 1.05); b.paint('#ffe38a', 0.8); b.ring(6, (i) => { b.lean(TAU / 4 - (i % 2 ? 0.7 : -0.2)); b.crystal(4, 0.012, i % 2 ? 0.11 : 0.09, 0.9); }); }); }
      if (on(9)) b.ring(5, () => { b.paint(EMBER, 0.62); b.at(() => { b.move(R(0.21), 0, 0.21).lean(-0.72 + TAU / 2); b.box(-0.014, -0.03, -0.06, 0.014, 0.03, 0.06); }); b.at(() => { b.move(R(0.49), 0, 0.49).lean(-0.5); b.box(-0.014, -0.024, -0.045, 0.014, 0.024, 0.045); }); }, TAU / 10);
      if (on(10)) b.ring(10, () => { b.paint(PALE, 0, 0.95).ball(0.026, 0.275, 0, 0.455); });
      if (on(11)) charge(-1);
      if (on(12)) charge(1);
      if (on(13)) b.ring(4, () => { b.paint(STEEL, 0, 0.8); plate(b, [[0.2, 0], [0.5, 0], [0.5, 0.06], [0.36, 0.26], [0.29, 0.29], [0.27, 0.22], [0.33, 0.07], [0.2, 0.06]], 0.034, 0.012); }, 0);
      if (on(14)) for (let i = 0; i < 12; i++) b.at(() => { b.turn((i * TAU) / 12); b.paint(i % 2 ? '#ffcf1f' : INK, i % 2 ? 0.1 : 0, 0.6); const w = 0.262, z0 = 0.52, z1 = 0.6, r0 = R(z0) + 0.012, r1 = R(z1) + 0.012; b.quad([Math.cos(w) * r0, -Math.sin(w) * r0, z0], [Math.cos(w) * r0, Math.sin(w) * r0, z0], [Math.cos(w) * r1, Math.sin(w) * r1, z1], [Math.cos(w) * r1, -Math.sin(w) * r1, z1], [0, 0, 0.5]); });
      if (on(15)) { b.paint(GOLD, 0.15, 0.95).collar(reg(12, 0.362), reg(12, 0.3), 0.93, 0.975, 0.012); b.ring(4, () => plate(b, [[0.3, 0.97], [0.345, 0.965], [0.35, 1.04], [0.27, 1.05], [0.2, 0.985]], 0.028, 0.008), TAU / 8); b.collar(reg(10, 0.115, TAU / 20), reg(10, 0.08, TAU / 20), 0.7, 0.76, 0.01); }
    },
  };
  W.blastRadius = {
    names: ['White-hot spark', 'Inner flames', 'First shock ring', 'Tall flames', 'Flying rock', 'Second shock ring', 'Outer flames', 'Fireballs', 'Third shock ring', 'Gold burst'], spin: [{ speed: 0.35 }], yaw: 0.1,
    make(b, s, on) {
      const r = LF.rng(31), rocks = Array.from({ length: 7 }, () => [r(), r(), r(), r()]);
      if (on(1)) { foot(b, 0.16, 0.05, EMBER); b.paint('#fff6d8', 0.75).ball(0.13, 0, 0, 0.24); b.paint('#ffd34a', 0.55); b.ring(7, (i) => { b.move(0.06, 0, 0.24).lean(i % 2 ? 0.75 : 1.45); b.crystal(4, 0.035, 0.24, 0.9); }); spike(b, 0, 0, 0.26, 0, 0, 4, 0.04, 0.28, 0.9); }
      if (on(2)) b.ring(7, (i) => flame(b, 0.12, 0, 0.05, 0, 0.42, 0.085, i % 2 ? 0.36 : 0.28, i % 2 ? '#ff7a10' : EMBER, 0.38));
      if (on(3)) b.paint('#ffd34a', 0.62).collar(reg(16, 0.34), reg(16, 0.3), 0.02, 0.055, 0.01);
      if (on(4)) b.ring(5, (i) => flame(b, 0.07, 0, 0.16, 0, 0.2, 0.09, 0.62 + (i % 2) * 0.12, i % 2 ? FIRE : '#ff7a10', 0.34), 0.4);
      if (on(5)) rocks.forEach((q, i) => b.at(() => { b.turn((i * TAU) / 7 + q[0] * 0.5).move(0.36 + q[1] * 0.12, 0, 0.34 + q[2] * 0.4).turn(q[3] * 6).lean(q[0] * 3); b.paint(i % 2 ? '#59637a' : '#444c5e', 0, 0.6).gem(5, [[0.03, -0.055], [0.075, 0], [0.03, 0.055]]); b.paint(EMBER, 0.6).gem(4, [[0.02, 0.03], [0.03, 0.055], [0.01, 0.075]]); }));
      if (on(6)) b.paint('#ff9a1f', 0.58).collar(reg(20, 0.46), reg(20, 0.415), 0.02, 0.055, 0.01);
      if (on(7)) b.ring(10, (i) => flame(b, 0.24, 0, 0.03, 0, 0.86, 0.08, i % 2 ? 0.42 : 0.32, i % 2 ? '#e8380a' : FIRE, 0.32), 0.2);
      if (on(8)) s[0].ring(4, (i) => { s[0].move(0.52, 0, 0.5 + (i % 2) * 0.16); s[0].paint(EMBER, 0.5, 0.5).ball(0.075, 0, 0, 0); s[0].at(() => { s[0].lean(-0.3).roll(-1.35); s[0].paint(FIRE, 0.36, 0.4).gem(5, [[0.05, 0.02], [0.062, 0.07], [0.003, 0.3]]); }); });
      if (on(9)) b.paint('#ff3a00', 0.42).collar(reg(24, 0.6), reg(24, 0.55), 0.02, 0.055, 0.01);
      if (on(10)) { b.paint(GOLD, 0.2, 0.95); b.ring(8, (i) => { b.move(0.1, 0, 0.3).lean(i % 2 ? 0.95 : 0.55); b.crystal(4, 0.042, i % 2 ? 0.46 : 0.6, 0.8); }, 0.2); spike(b, 0, 0, 0.4, 0, 0, 4, 0.05, 0.7, 0.8); }
    },
  };
  W.cluster = {
    names: ['Cluster shell'], spin: [{ speed: 0.7 }], yaw: 0.2,
    make(b, s) {
      const C = own('mortar'); foot(b, 0.24, 0.06, C); b.paint(C, 0, 0.75); lathe(b, [[0.1, 0.06], [0.22, 0.14], [0.29, 0.28]], 10); b.paint('#ffe08a', 0.7).cap(reg(10, 0.27), 0.25, 0.06, [0, 0, 0]); b.ring(10, (i) => { if (i % 2) return; b.paint(lit(C, -0.2), 0, 0.75); plate(b, [[0.25, 0.24], [0.33, 0.3], [0.38, 0.42], [0.27, 0.3]], 0.05, 0.01); });
      s[0].ring(3, () => { s[0].move(0.27, 0, 0.7).lean(0.5); s[0].paint(C, 0, 0.75); lathe(s[0], [[0.03, 0.2], [0.09, 0.14], [0.125, 0.02], [0.08, -0.1], [0.045, -0.14]].reverse(), 8); s[0].paint(PALE, 0, 0.9).collar(reg(8, 0.135), reg(8, 0.1), -0.01, 0.045); s[0].paint('#3f4656', 0, 0.8); s[0].ring(4, () => plate(s[0], [[0.04, -0.08], [0.12, -0.14], [0.12, -0.24], [0.04, -0.18]], 0.012, 0.004)); s[0].at(() => { s[0].move(0, 0, -0.14).size(1, 1, -1); s[0].paint(EMBER, 0.5).gem(5, [[0.03, 0], [0.045, 0.06], [0.003, 0.24]]); }); });
    },
  };
  W.burn = {
    names: ['Burning shell'], yaw: 0.2,
    make(b) {
      const r = LF.rng(6); foot(b, 0.5, 0.07, FIRE); b.paint('#ff7a10', 0.42).cap(reg(8, 0.38, TAU / 16), 0.075, 0.01, [0, 0, 0]); b.ring(8, (i) => flame(b, 0.27 + r() * 0.06, 0, 0.06, r(), 0.14 + r() * 0.16, 0.09, 0.3 + (i % 2) * 0.16, i % 2 ? FIRE : '#ff7a10', 0.35)); b.ring(5, (i) => flame(b, 0.13, 0, 0.06, r(), 0.08, 0.12, 0.54 + (i % 2) * 0.16, i % 2 ? '#ff7a10' : EMBER, 0.42), 0.4); flame(b, 0, 0, 0.06, 0, 0, 0.13, 0.9, '#ffd34a', 0.55);
    },
  };

  /* ---------- Depth ---------- */
  W.fallDmg = {
    names: ['Hard floor', 'First spike', 'Second spike', 'Third spike', 'Fourth spike', 'Fifth spike', 'Sixth spike', 'Centre spike', 'First post', 'Second post', 'Third post', 'Fourth post', 'Upper floor', 'Shaft lights', 'Way-down arrows', 'Steel teeth', 'Hazard edge', 'Speed lines', 'Drop ring', 'Gold spikes'], spin: [{ speed: 1.4, fall: [1.02, 0.36, 0.55] }], yaw: 0.2,
    make(b, s, on) {
      const TOP = '#f2dfb4', LOW = '#3ed3e2', up = 0.66, post = (i) => b.at(() => { b.turn(TAU / 8 + ([1, 0, 2, 3][i] * TAU) / 4).move(0.46, 0, 0); b.paint(IRON, 0, 0.6).prism(reg(6, 0.065), 0.06, 0.1, 0.015); b.paint(STEEL, 0, 0.8).tube([0, 0, 0.08], [0, 0, up], 0.034, 0.034, 6); b.paint(LOW, 0.6).tube([0, 0, 0.32], [0, 0, 0.4], 0.04, 0.04, 6); });
      if (on(1)) { b.paint('#4b5468', 0, 0.4).prism(reg(8, 0.54, TAU / 16), 0, 0.08, 0.025); b.paint(LOW, 0.6, 0.3).collar(reg(8, 0.56, TAU / 16), reg(8, 0.535, TAU / 16), 0.02, 0.055); b.paint('#2a303d', 0, 0.3).cap(reg(8, 0.4, TAU / 16), 0.084, 0, [0, 0, 0]); s[0].paint('#ff4263', 0.1, 0.65).at(() => { s[0].lean(0.35).roll(0.4); solid(s[0], rect(-0.115, -0.115, 0.115, 0.115), -0.115, 0.115, 0.03); }); }
      for (let i = 0; i < 6; i++) if (on(i + 2)) b.at(() => { b.turn(([2, 1, 3, 0, 4, 5][i] * TAU) / 6).move(0.27, 0, 0.08); b.paint(PALE, 0, 0.95).crystal(4, 0.062, 0.3, 0.86, TAU / 8); });
      if (on(8)) { b.paint(LOW, 0.3, 1); b.at(() => { b.move(0, 0, 0.08); b.crystal(5, 0.082, 0.42, 0.84); }); b.paint(IRON, 0, 0.5).prism(reg(6, 0.13), 0.08, 0.115, 0.015); }
      for (let i = 0; i < 4; i++) if (on(i + 9)) post(i);
      if (on(13)) { b.paint('#59637a', 0, 0.5).collar(reg(8, 0.54, TAU / 16), reg(8, 0.25, TAU / 16), up, up + 0.08, 0.02); b.paint(TOP, 0.55, 0.3).collar(reg(8, 0.56, TAU / 16), reg(8, 0.535, TAU / 16), up + 0.02, up + 0.055); }
      if (on(14)) b.ring(8, () => { b.move(0.285, 0, up + 0.078); b.paint('#ffffff', 0.7).prism(reg(6, 0.026), 0, 0.022, 0.008); }, TAU / 16);
      if (on(15)) b.ring(4, () => { b.paint(LOW, 0.6).prism([[0.33, 0], [0.43, 0.075], [0.4, 0], [0.43, -0.075]], up + 0.078, up + 0.098, 0.005); }, 0);
      if (on(16)) b.ring(16, () => { b.move(0.5, 0, 0.07).lean(-0.35); b.paint(PALE, 0, 0.95).crystal(4, 0.036, 0.13, 0.8, TAU / 8); }, TAU / 32);
      if (on(17)) for (let i = 0; i < 16; i++) b.at(() => { b.turn((i * TAU) / 16 + TAU / 32); b.paint(i % 2 ? '#ffcf1f' : INK, i % 2 ? 0.12 : 0, 0.6); const R = 0.552 * (Math.cos(TAU / 16) / Math.cos(TAU / 32)) + 0.012, w = 0.105; b.box(R - 0.016, -w, up - 0.03, R + 0.004, w, up + 0.012, 0.004); });
      if (on(18)) b.ring(5, (i) => { b.move(0.17, 0, 0); b.paint('#ffffff', 0.62); b.box(-0.007, -0.007, 0.8 + (i % 2) * 0.1, 0.007, 0.007, 1.06 + (i % 2) * 0.12); }, 0.3);
      if (on(19)) { b.paint(TOP, 0.5, 0.6).collar(reg(12, 0.33), reg(12, 0.285), 1.12, 1.165, 0.01); b.paint(LOW, 0.65); b.ring(4, () => b.box(0.31, -0.02, 1.07, 0.35, 0.02, 1.2, 0.006), TAU / 8); }
      if (on(20)) { b.paint(GOLD, 0.16, 0.95); b.ring(6, () => { b.move(0.27, 0, 0.18); b.crystal(4, 0.045, 0.23, 0.95, TAU / 8); }); b.at(() => { b.move(0, 0, 0.26); b.crystal(5, 0.06, 0.27, 0.95); }); b.collar(reg(8, 0.57, TAU / 16), reg(8, 0.51, TAU / 16), 0.065, 0.1, 0.01); b.collar(reg(8, 0.3, TAU / 16), reg(8, 0.24, TAU / 16), up + 0.075, up + 0.1, 0.008); }
    },
  };
  W.drillDmg = {
    names: ['Twist bit', 'Chuck jaws', 'Drive gear', 'First cutter', 'Second cutter', 'Third cutter', 'Steel sleeve', 'Diamond tip', 'Left motor', 'Right motor', 'Coolant pipes', 'Upper cutters', 'Heat ring', 'Flying sparks', 'Gold flutes'], spin: [{ speed: 1.9 }, { speed: -0.6 }], yaw: 0.15,
    make(b, s, on) {
      const C = own('drill'), m = s[0], T = (k) => { const z = 0.26 + k * 0.74, r = 0.2 * Math.pow(1 - k, 0.8) + 0.008; return [r, z, k * 4.4]; };
      const motor = (k) => b.at(() => { b.size(k, 1, 1); b.paint(C, 0, 0.7).box(0.3, -0.13, 0.05, 0.54, 0.13, 0.27, 0.04); b.paint(INK, 0, 0.5); for (const z of [0.1, 0.15, 0.2]) b.box(0.33, -0.137, z - 0.012, 0.51, 0.137, z + 0.012); b.paint(STEEL, 0, 0.9).tube([0.42, 0, 0.26], [0.42, 0, 0.34], 0.055, 0.05, 8); b.paint('#5ff0a0', 0.7).box(0.5, -0.04, 0.27, 0.53, 0.04, 0.285); });
      if (on(1)) { foot(b, 0.34, 0.08, C); m.paint(C, 0, 0.75); lathe(m, [[0.24, 0.08], [0.26, 0.13], [0.24, 0.22], [0.16, 0.29]], 8, TAU / 16); for (let i = 0; i < 12; i++) { const [r0, z0, a0] = T(i / 12), [r1, z1, a1] = T((i + 1) / 12); m.paint(i % 2 ? PALE : '#dfe7f5', 0, 0.95).skirt(star(3, r0, r0 * 0.52, a0), z0, star(3, r1, r1 * 0.52, a1), z1, [0, 0, (z0 + z1) / 2]); } }
      if (on(2)) m.ring(3, () => { m.paint(STEEL, 0, 0.9); plate(m, [[0.15, 0.2], [0.27, 0.16], [0.27, 0.27], [0.2, 0.38], [0.14, 0.38]], 0.045, 0.015); }, 0.5);
      if (on(3)) { m.paint(STEEL, 0, 0.9).collar(star(14, 0.335, 0.285), star(14, 0.24, 0.235), 0.1, 0.16, 0.012); m.paint(C, 0.5).collar(reg(8, 0.27, TAU / 16), reg(8, 0.25, TAU / 16), 0.158, 0.172); }
      for (let i = 0; i < 3; i++) if (on(i + 4)) m.at(() => { m.turn(TAU / 4 + 0.5 + (i * TAU) / 3); m.paint(C, 0.06, 0.85); plate(m, [[0.1, 0.4], [0.3, 0.42], [0.35, 0.52], [0.22, 0.58], [0.1, 0.56]], 0.03, 0.014, 0.01); m.paint(PALE, 0, 1); plate(m, [[0.29, 0.425], [0.31, 0.42], [0.365, 0.525], [0.34, 0.53]], 0.034, 0.004); });
      if (on(7)) { m.paint(PALE, 0, 0.95).collar(reg(10, 0.21), reg(10, 0.17), 0.3, 0.375, 0.014); m.paint(INK, 0, 0.5); m.ring(5, () => m.box(0.196, -0.018, 0.325, 0.212, 0.018, 0.35)); }
      if (on(8)) { m.paint('#bff4ff', 0.4, 1).gem(6, [[0.045, 0.9], [0.062, 0.97], [0.003, 1.12]]); }
      if (on(9)) motor(-1);
      if (on(10)) motor(1);
      if (on(11)) for (const k of [1, -1]) b.at(() => { b.size(1, k, 1); b.paint('#2fb7ff', 0.18, 0.8); pipe(b, [[0.1, 0.44, 0.02], [0.1, 0.46, 0.2], [0.07, 0.4, 0.34], [0.03, 0.29, 0.38]], 0.03, 6); b.paint(PALE, 0, 0.9).tube([0.1, 0.445, 0.05], [0.1, 0.45, 0.1], 0.042, 0.042, 6); b.tube([0.055, 0.36, 0.355], [0.03, 0.29, 0.38], 0.042, 0.036, 6); });
      if (on(12)) m.ring(3, () => { m.paint(lit(C, 0.25), 0.1, 0.85); plate(m, [[0.05, 0.66], [0.17, 0.67], [0.2, 0.74], [0.12, 0.79], [0.05, 0.78]], 0.022, 0.01); }, TAU / 4 + 0.5 + TAU / 6);
      if (on(13)) m.paint('#ff7a1a', 0.55, 0.5).hoop(0.215, 0.024, 0.61, 12, 5);
      if (on(14)) s[1].ring(9, (i) => { s[1].move(0.3 + (i % 3) * 0.08, 0, 0.72 + ((i * 7) % 5) * 0.085).lean(TAU / 4 - 0.5); s[1].paint(i % 2 ? '#ffe38a' : EMBER, 0.75).crystal(4, 0.018, 0.12, 0.8); });
      if (on(15)) { m.paint(GOLD, 0.16, 0.95); for (let q = 0; q < 3; q++) pipe(m, Array.from({ length: 11 }, (_, i) => { const [r, z, a] = T(0.12 + (i / 10) * 0.8), g = a + (q * TAU) / 3; return [Math.cos(g) * r, Math.sin(g) * r, z]; }), 0.02, 4); m.collar(reg(8, 0.275, TAU / 16), reg(8, 0.2, TAU / 16), 0.195, 0.235, 0.012); }
    },
  };
  W.anchorHold = {
    names: ['Iron anchor', 'Left fluke', 'Right fluke', 'Cross bar', 'Big shackle', 'Chain', 'Heavy foot', 'Floor claws', 'Light core', 'Gold tips'], yaw: 0.22,
    make(b, s, on) {
      const C = own('anchor'), Z = 0.12, arc = (a, R) => [Math.sin(a) * R, 0, Z + 0.42 - Math.cos(a) * R];
      const fluke = (k) => b.at(() => { b.size(k, 1, 1); b.paint(C, 0, 0.8); plate(b, [[0.26, Z + 0.1], [0.4, Z + 0.12], [0.56, Z + 0.26], [0.47, Z + 0.52], [0.4, Z + 0.34], [0.26, Z + 0.3]], 0.075, 0.03, 0.01); });
      const link = (x, y, z, turn, lean, up) => b.at(() => { b.move(x, y, z).turn(turn).lean(lean); if (up) b.roll(TAU / 4); b.collar([[0.075, 0.04], [0.04, 0.055], [-0.04, 0.055], [-0.075, 0.04], [-0.075, -0.04], [-0.04, -0.055], [0.04, -0.055], [0.075, -0.04]], [[0.045, 0.018], [0.03, 0.027], [-0.03, 0.027], [-0.045, 0.018], [-0.045, -0.018], [-0.03, -0.027], [0.03, -0.027], [0.045, -0.018]], -0.017, 0.017, 0.006); });
      if (on(1)) { b.paint(IRON, 0, 0.4).prism(reg(8, 0.2, TAU / 16), 0, 0.07, 0.025); b.paint(STEEL, 0, 0.85); b.box(-0.055, -0.05, 0.05, 0.055, 0.05, 0.86, 0.02); pipe(b, [-1.35, -0.9, -0.45, 0, 0.45, 0.9, 1.35].map((a) => arc(a, 0.38)), 0.058, 8); b.paint(PALE, 0, 0.9); facing(b, 0, 0, 0.94, () => b.hoop(0.082, 0.024, 0, 10, 5)); }
      if (on(2)) fluke(-1);
      if (on(3)) fluke(1);
      if (on(4)) { b.paint(C, 0, 0.8).tube([-0.3, 0, 0.72], [0.3, 0, 0.72], 0.045, 0.045, 8); for (const k of [-1, 1]) { b.paint(PALE, 0, 0.95).ball(0.075, k * 0.33, 0, 0.72); } b.paint(INK, 0, 0.5).tube([-0.09, 0, 0.72], [0.09, 0, 0.72], 0.062, 0.062, 8); }
      if (on(5)) { b.paint(PALE, 0, 0.95); facing(b, 0, 0, 1.0, () => b.hoop(0.15, 0.035, 0, 12, 6)); b.paint(C, 0.4, 0.8).tube([0, -0.075, 0.86], [0, 0.075, 0.86], 0.036, 0.036, 6); }
      if (on(6)) { b.paint('#9aa7bf', 0, 0.95); [[0.13, 0.1, 0.95], [0.21, 0.15, 0.82], [0.27, 0.2, 0.68], [0.32, 0.25, 0.54], [0.36, 0.3, 0.4], [0.39, 0.34, 0.26], [0.4, 0.38, 0.12]].forEach(([x, y, z], i) => link(x, y, z, 0.7, 1.15, i % 2)); for (let i = 0; i < 9; i++) { const a = 0.75 + i * 0.27; link(Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0.03 + (i % 2) * 0.012, a + TAU / 4, 0, i % 2); } }
      if (on(7)) { b.paint('#3f4a63', 0, 0.6).prism(reg(8, 0.33, TAU / 16), 0, 0.1, 0.035); b.paint(C, 0.5).collar(reg(8, 0.29, TAU / 16), reg(8, 0.262, TAU / 16), 0.094, 0.108); b.ring(8, () => { b.paint(PALE, 0, 0.9).ball(0.022, 0.225, 0, 0.1); }); }
      if (on(8)) b.ring(4, () => { b.paint(STEEL, 0, 0.9); plate(b, [[0.22, 0.02], [0.42, 0.09], [0.52, 0.04], [0.56, 0], [0.6, 0.02], [0.5, 0.16], [0.36, 0.17], [0.22, 0.1]], 0.04, 0.014); }, TAU / 8);
      if (on(9)) for (const k of [1, -1]) b.at(() => { b.size(1, k, 1); facing(b, 0, 0.055, 0.2, () => { b.paint(INK, 0, 0.6).prism(reg(6, 0.1), 0, 0.02, 0.006); b.paint('#5cffe4', 0.55, 1).gem(6, [[0.075, 0.018], [0.068, 0.045], [0.03, 0.08]]); }); b.paint('#5cffe4', 0.65).box(-0.014, 0.05, 0.34, 0.014, 0.056, 0.64); });
      if (on(10)) { b.paint(GOLD, 0.15, 0.95); for (const k of [1, -1]) b.at(() => { b.size(k, 1, 1); plate(b, [[0.42, Z + 0.33], [0.545, Z + 0.24], [0.575, Z + 0.26], [0.48, Z + 0.58]], 0.082, 0.02); }); facing(b, 0, 0, 1.0, () => b.hoop(0.15, 0.04, 0, 12, 6)); for (const k of [-1, 1]) b.ball(0.08, k * 0.33, 0, 0.72); }
    },
  };
  W.landing = {
    names: ['Landing pad', 'Target ring', 'Pad arrows', 'Corner lamps', 'Drop arrow', 'Left gun', 'Right gun', 'Laser fence', 'Hazard edge', 'Gold arrow'], spin: [{ speed: 1.1, z: 0.72, bob: 0.05 }], yaw: 0,
    make(b, s, on) {
      const C = '#3ed3e2', gun = (k) => b.at(() => { b.size(k, 1, 1).move(-0.5, 0.0, 0.05); b.paint(IRON, 0, 0.5).prism(reg(6, 0.12), 0, 0.06, 0.02); b.paint(own('pulse'), 0, 0.8).gem(6, [[0.09, 0.05], [0.11, 0.12], [0.06, 0.2]]); for (const y of [-0.04, 0.04]) { b.paint(PALE, 0, 0.9).tube([0.04, y, 0.14], [0.26, y, 0.12], 0.024, 0.022, 6); b.paint(own('pulse'), 0.8).tube([0.26, y, 0.12], [0.264, y, 0.12], 0.018, 0.014, 6); } });
      if (on(1)) { b.paint('#4b5468', 0, 0.45).prism(reg(8, 0.5, TAU / 16), 0, 0.06, 0.02); b.paint(C, 0.6, 0.3).collar(reg(8, 0.44, TAU / 16), reg(8, 0.39, TAU / 16), 0.055, 0.075); b.paint('#2a303d', 0, 0.3).cap(reg(8, 0.375, TAU / 16), 0.064, 0, [0, 0, 0]); }
      if (on(2)) { b.paint('#ffffff', 0.6).collar(reg(8, 0.24, TAU / 16), reg(8, 0.195, TAU / 16), 0.06, 0.08); b.paint(C, 0.6).prism(reg(8, 0.08, TAU / 16), 0.06, 0.08, 0.008); }
      if (on(3)) b.ring(4, () => { b.paint('#8ff3ff', 0.62).prism([[0.265, 0], [0.345, 0.075], [0.325, 0], [0.345, -0.075]], 0.06, 0.082); }, 0);
      if (on(4)) b.ring(4, () => { b.move(0.47, 0, 0.04); b.paint(IRON, 0, 0.6).prism(reg(6, 0.06), 0, 0.05, 0.015); b.paint(STEEL, 0, 0.8).tube([0, 0, 0.04], [0, 0, 0.34], 0.022, 0.018, 6); b.paint(C, 0.7, 0.8).gem(6, [[0.03, 0.33], [0.045, 0.38], [0.004, 0.46]], 0, true); }, TAU / 8);
      if (on(5)) { s[0].paint(C, 0.3, 0.9); plate(s[0], [[-0.26, 0.02], [0, -0.26], [0.26, 0.02], [0.115, 0.02], [0.115, 0.3], [-0.115, 0.3], [-0.115, 0.02]], 0.07, 0.03, 0.01); }
      if (on(6)) gun(1);
      if (on(7)) gun(-1);
      if (on(8)) b.ring(4, () => { for (const z of [0.17, 0.27]) { b.paint('#ff3d6e', 0.75); b.tube([0.332, -0.31, z], [0.332, 0.31, z], 0.01, 0.01, 4); } });
      if (on(9)) for (let i = 0; i < 16; i++) b.at(() => { b.turn((i * TAU) / 16 + TAU / 32); b.paint(i % 2 ? '#ffcf1f' : INK, i % 2 ? 0.12 : 0, 0.6); const R = 0.51 * (Math.cos(TAU / 16) / Math.cos(TAU / 32)) + 0.012; b.box(R - 0.02, -0.098, 0.004, R + 0.008, 0.098, 0.05, 0.004); });
      if (on(10)) { s[0].paint(GOLD, 0.16, 0.95); plate(s[0], [[-0.3, 0.03], [0, -0.3], [0.3, 0.03], [0.22, 0.03], [0, -0.19], [-0.22, 0.03]], 0.085, 0.02); s[0].box(-0.13, -0.085, 0.27, 0.13, 0.085, 0.34, 0.02); b.paint(GOLD, 0.15, 0.95).collar(reg(8, 0.385, TAU / 16), reg(8, 0.35, TAU / 16), 0.06, 0.09, 0.01); }
    },
  };

  /* ---------- Elements ---------- */
  W.frostPower = {
    names: ['Ice heart', 'Top spike', 'Side spikes', 'Front spikes', 'Upper spikes', 'Lower spikes', 'Snow tips', 'Frost ring', 'Ice splinters', 'Gold heart'], spin: [{ speed: 0.4, z: 0.62 }, { speed: -0.7, z: 0.62 }], yaw: 0.35,
    make(b, s, on) {
      const C = own('frost'), ICE = '#d9f6ff', m = s[0], way = (turn, lean, fn) => m.at(() => { m.turn(turn).lean(lean); fn(); }), arm = (turn, lean, r, h) => way(turn, lean, () => { m.move(0, 0, 0.07); m.paint(ICE, 0.16, 1).crystal(6, r, h, 0.4); });
      const five = [[0, 0], [0, TAU / 4], [TAU / 2, TAU / 4], [TAU / 4, TAU / 4], [-TAU / 4, TAU / 4]];
      if (on(1)) { foot(b, 0.26, 0.07, C, 6); b.paint(PALE, 0, 0.9).tube([0, 0, 0.06], [0, 0, 0.44], 0.032, 0.022, 6); b.paint(C, 0.3, 1); b.ring(6, () => { b.move(0.15, 0, 0.05).lean(0.5); b.crystal(5, 0.04, 0.16, 0.5); }); m.paint(C, 0.32, 1).gem(6, [[0.05, -0.16], [0.15, -0.05], [0.15, 0.05], [0.05, 0.16]]); }
      if (on(2)) arm(0, 0, 0.055, 0.42);
      if (on(3)) { arm(0, TAU / 4, 0.055, 0.42); arm(TAU / 2, TAU / 4, 0.055, 0.42); }
      if (on(4)) { arm(TAU / 4, TAU / 4, 0.055, 0.42); arm(-TAU / 4, TAU / 4, 0.055, 0.42); }
      if (on(5)) for (let i = 0; i < 4; i++) way(TAU / 8 + (i * TAU) / 4, 0.8, () => { m.move(0, 0, 0.08); m.paint(C, 0.26, 1).crystal(5, 0.05, 0.31, 0.5); });
      if (on(6)) for (let i = 0; i < 4; i++) way(TAU / 8 + (i * TAU) / 4, TAU / 2 - 0.8, () => { m.move(0, 0, 0.08); m.paint(C, 0.26, 1).crystal(5, 0.05, 0.31, 0.5); });
      if (on(7)) for (const [t, l] of five) way(t, l, () => { m.move(0, 0, 0.27); m.ring(4, () => { m.lean(0.85); m.paint('#ffffff', 0.2, 1).crystal(4, 0.026, 0.17, 0.5); }, TAU / 8); });
      if (on(8)) { m.paint('#7fe0ff', 0.45, 0.9); m.collar(star(12, 0.43, 0.39), star(12, 0.36, 0.34), -0.016, 0.016, 0.006); }
      if (on(9)) s[1].ring(8, (i) => { s[1].move(0.56, 0, i % 2 ? 0.17 : -0.13).turn(i).lean(0.4); s[1].paint(ICE, 0.42, 1).gem(4, [[0.002, -0.085], [0.042, 0], [0.002, 0.11]], 0, true); });
      if (on(10)) { m.paint(GOLD, 0.18, 0.95); m.collar(reg(6, 0.185), reg(6, 0.14), -0.03, 0.03, 0.01); for (const [t, l] of five) way(t, l, () => { m.move(0, 0, 0.455); m.crystal(6, 0.034, 0.085, 0.75); }); }
    },
  };
  W.arcDmg = {
    names: ['Storm orb', 'First claw', 'Second claw', 'Third claw', 'Fourth claw', 'Coil foot', 'Spark tips', 'Front arcs', 'Back arcs', 'Orbit ring', 'Second orbit', 'Storm seeds', 'Wide coil', 'Storm crown', 'Gold claws'], spin: [{ speed: 1.3, z: 0.56, lean: 0.5 }, { speed: -1.1, z: 0.56, lean: -0.62, turn: 1.2 }, { speed: 0.9, z: 0.56 }], yaw: 0.3,
    make(b, s, on) {
      const C = own('arc'), tip = [0.3, 0, 0.84], turnOf = (i) => TAU / 8 + ([1, 0, 2, 3][i] * TAU) / 4, claw = (i) => b.at(() => { b.turn(turnOf(i)); b.paint(STEEL, 0, 0.9); plate(b, [[0.18, 0.08], [0.34, 0.1], [0.46, 0.34], [0.46, 0.56], [0.36, 0.82], [0.26, 0.88], [0.34, 0.56], [0.33, 0.36], [0.24, 0.2], [0.16, 0.18]], 0.032, 0.014); b.paint(C, 0.45); plate(b, [[0.44, 0.34], [0.468, 0.34], [0.468, 0.56], [0.445, 0.56]], 0.036, 0.003); });
      if (on(1)) { foot(b, 0.3, 0.08, C); b.paint(INK, 0, 0.6); lathe(b, [[0.16, 0.08], [0.1, 0.16], [0.08, 0.3], [0.14, 0.36]], 8, TAU / 16); b.paint(C, 0.34, 0.9).ball(0.215, 0, 0, 0.56); b.paint('#efe4ff', 0.75).ball(0.06, 0.03, 0.06, 0.72); }
      for (let i = 0; i < 4; i++) if (on(i + 2)) claw(i);
      if (on(6)) { b.paint(lit(C, 0.1), 0.06, 0.8); b.hoop(0.17, 0.04, 0.12, 10, 5); b.hoop(0.14, 0.036, 0.2, 10, 5); b.hoop(0.125, 0.032, 0.27, 10, 5); }
      if (on(7)) for (let i = 0; i < 4; i++) b.at(() => { b.turn(turnOf(i)); b.paint('#f0e4ff', 0.75).ball(0.055, tip[0], 0, tip[2] + 0.04); });
      const arcs = (list) => { for (const i of list) b.at(() => { b.turn(turnOf(i)); b.paint('#d9c2ff', 0.8); bolt(b, [tip[0], 0, tip[2] + 0.03], [0.1, 0, 0.72], 0.013, i + 3, 4); bolt(b, [0.36, 0, 0.46], [0.19, 0, 0.54], 0.011, i + 11, 3); }); };
      if (on(8)) arcs([0, 1]);
      if (on(9)) arcs([2, 3]);
      const orbit = (m, R, hex) => { m.paint(hex, 0.45, 0.8).hoop(R, 0.017, 0, 20, 4); m.paint('#ffffff', 0.8).ball(0.045, R, 0, 0); };
      if (on(10)) orbit(s[0], 0.5, '#c9a6ff');
      if (on(11)) orbit(s[1], 0.56, '#7fd8ff');
      if (on(12)) s[2].ring(3, () => { s[2].move(0.6, 0, -0.2); s[2].paint(C, 0.5, 0.9).ball(0.06, 0, 0, 0); s[2].paint('#e6d6ff', 0.7).hoop(0.085, 0.01, 0, 8, 4); });
      if (on(13)) { b.paint(C, 0.08, 0.8).hoop(0.46, 0.05, 0.06, 14, 5); b.paint('#d9c2ff', 0.6).collar(reg(14, 0.42), reg(14, 0.395), 0.085, 0.1); }
      if (on(14)) { b.paint(PALE, 0, 0.95).prism(reg(6, 0.09), 0.74, 0.8, 0.02); b.ring(6, () => { b.move(0.06, 0, 0.77).lean(0.5); b.crystal(4, 0.026, 0.24, 0.85); }); b.paint('#f0e4ff', 0.7); spike(b, 0, 0, 0.79, 0, 0, 5, 0.04, 0.3, 0.7); }
      if (on(15)) for (let i = 0; i < 4; i++) b.at(() => { b.turn(turnOf(i)); b.paint(GOLD, 0.15, 0.95); plate(b, [[0.41, 0.66], [0.46, 0.55], [0.475, 0.58], [0.38, 0.86], [0.25, 0.92], [0.29, 0.83]], 0.04, 0.012); plate(b, [[0.18, 0.08], [0.35, 0.09], [0.4, 0.2], [0.3, 0.2]], 0.04, 0.01); });
    },
  };
  W.arcJumps = {
    names: ['First jump', 'Second jump', 'Third jump'], yaw: 0.25,
    make(b, s, on) {
      const C = own('arc'), P = [[-0.42, 0.24], [0.1, 0.44], [0.44, -0.08], [-0.1, -0.4]], H = [0.52, 0.62, 0.72, 0.84], pylon = (i) => b.at(() => { const h = H[i]; b.move(P[i][0], P[i][1], 0); foot(b, 0.14, 0.05, C, 6); b.paint(INK, 0, 0.6).tube([0, 0, 0.04], [0, 0, h - 0.06], 0.05, 0.034, 6); b.paint(lit(C, 0.1), 0.08, 0.8); for (let k = 0; k < 3; k++) b.hoop(0.082 - k * 0.012, 0.024, 0.14 + k * (h - 0.28) / 2.4, 8, 4); b.paint('#efe4ff', 0.6, 0.9).ball(0.085, 0, 0, h); });
      const jump = (i, j) => { b.paint('#cfe8ff', 0.85); bolt(b, [...P[i], H[i]], [...P[j], H[j]], 0.02, i * 5 + 3, 6); b.paint('#b79bff', 0.7); bolt(b, [...P[i], H[i]], [...P[j], H[j]], 0.011, i * 5 + 4, 7); };
      if (on(1)) { pylon(0); pylon(1); jump(0, 1); }
      if (on(2)) { pylon(2); jump(1, 2); }
      if (on(3)) { pylon(3); jump(2, 3); jump(3, 0); b.paint(GOLD, 0.15, 0.95); P.forEach(([x, y], i) => b.at(() => { b.move(x, y, H[i]); b.hoop(0.1, 0.02, 0, 10, 4); b.crystal(5, 0.03, 0.2, 0.6); })); }
    },
  };

  /* ---------- Air ---------- */
  W.flakDmg = {
    names: ['Rocket', 'Launch rail', 'First fin', 'Second fin', 'Third fin', 'White nose', 'Body bands', 'Left booster', 'Right booster', 'Seeker eye', 'Front wings', 'Engine bell', 'Small rockets', 'Fire trail', 'Gold nose'], yaw: 0.1,
    make(b, s, on) {
      const C = own('flak'), held = (fn) => b.at(() => { b.move(-0.15, 0, 0.42).lean(0.55); fn(); }), at = (a, fn) => held(() => { b.turn(a); fn(); }), three = [TAU / 4 - 0.35, -TAU / 4 + 0.35, 0];
      const booster = (k) => held(() => { b.move(0, k * 0.185, -0.02); b.paint(PALE, 0, 0.9); lathe(b, [[0.05, -0.1], [0.06, -0.06], [0.06, 0.3], [0.004, 0.44]], 8); b.paint(C, 0.3, 0.8).collar(reg(8, 0.068), reg(8, 0.05), 0.02, 0.07); b.paint(INK, 0, 0.5).tube([0, 0, -0.16], [0, 0, -0.09], 0.056, 0.036, 8); });
      if (on(1)) { foot(b, 0.24, 0.07, C); b.paint(STEEL, 0, 0.8).tube([-0.07, 0, 0.05], [-0.07, 0, 0.46], 0.045, 0.036, 6); held(() => { b.paint(C, 0.02, 0.8); lathe(b, [[0.08, -0.14], [0.115, -0.04], [0.12, 0.4], [0.095, 0.56], [0.05, 0.7], [0.003, 0.8]], 10, TAU / 20); }); }
      if (on(2)) held(() => { b.paint('#3f4a63', 0, 0.8).box(-0.2, -0.05, -0.26, -0.13, 0.05, 0.62, 0.015); b.paint('#ffcf1f', 0.1, 0.6); for (let z = -0.2; z < 0.56; z += 0.15) b.box(-0.207, -0.054, z, -0.19, 0.054, z + 0.05); b.paint(STEEL, 0, 0.8); for (const z of [0.02, 0.36]) b.box(-0.15, -0.07, z, -0.08, 0.07, z + 0.06, 0.012); });
      for (let i = 0; i < 3; i++) if (on(i + 3)) at(three[i], () => { b.paint(PALE, 0, 0.9); plate(b, [[0.1, -0.12], [0.3, -0.24], [0.33, -0.1], [0.22, 0.08], [0.1, 0.16]], 0.02, 0.01); b.paint(C, 0.4); plate(b, [[0.285, -0.235], [0.305, -0.245], [0.338, -0.095], [0.31, -0.07]], 0.024, 0.003); });
      if (on(6)) held(() => { b.paint('#f3f6fd', 0.02, 0.95); lathe(b, [[0.108, 0.5], [0.1, 0.57], [0.055, 0.71], [0.002, 0.83]], 10, TAU / 20); });
      if (on(7)) held(() => { b.paint('#f3f6fd', 0.02, 0.9); for (const z of [0.06, 0.3]) b.collar(reg(10, 0.132, TAU / 20), reg(10, 0.1, TAU / 20), z, z + 0.055, 0.008); });
      if (on(8)) booster(1);
      if (on(9)) booster(-1);
      if (on(10)) held(() => { b.paint('#69f3ff', 0.62, 1).collar(reg(10, 0.124, TAU / 20), reg(10, 0.09, TAU / 20), 0.42, 0.48, 0.008); });
      if (on(11)) for (const a of three) at(a, () => { b.paint(PALE, 0, 0.9); plate(b, [[0.09, 0.44], [0.24, 0.38], [0.24, 0.46], [0.09, 0.57]], 0.014, 0.006); });
      if (on(12)) held(() => { b.paint(INK, 0, 0.7).tube([0, 0, -0.26], [0, 0, -0.12], 0.13, 0.07, 10); b.paint(EMBER, 0.6).tube([0, 0, -0.264], [0, 0, -0.26], 0.09, 0.105, 10); });
      if (on(13)) for (const [x, y] of [[0.4, 0.3], [0.5, 0.05], [0.42, -0.22]]) b.at(() => { b.move(x, y, 0); b.paint(IRON, 0, 0.5).prism(reg(6, 0.075), 0, 0.04, 0.012); b.paint(C, 0.02, 0.8); lathe(b, [[0.045, 0.05], [0.05, 0.08], [0.05, 0.22], [0.003, 0.34]], 8); b.paint(PALE, 0, 0.9); b.ring(3, () => plate(b, [[0.04, 0.05], [0.09, 0.03], [0.09, 0.08], [0.04, 0.14]], 0.008, 0.003)); });
      if (on(14)) held(() => { for (const [y, z, r, h] of [[0, -0.25, 0.1, 0.25], [0.185, -0.17, 0.05, 0.2], [-0.185, -0.17, 0.05, 0.2]]) b.at(() => { b.move(0, y, z).size(1, 1, -1); b.paint(FIRE, 0.36, 0.3).gem(6, [[r * 0.8, 0], [r, h * 0.25], [r * 0.5, h * 0.65], [0.003, h]]); b.paint('#ffd34a', 0.6).gem(5, [[r * 0.5, -0.005], [r * 0.55, h * 0.18], [0.003, h * 0.6]]); }); });
      if (on(15)) held(() => { b.paint(GOLD, 0.16, 1); lathe(b, [[0.085, 0.615], [0.058, 0.71], [0.002, 0.86]], 10, TAU / 20); b.collar(reg(10, 0.136, TAU / 20), reg(10, 0.1, TAU / 20), 0.18, 0.225, 0.01); b.collar(reg(10, 0.128, TAU / 20), reg(10, 0.08, TAU / 20), -0.12, -0.075, 0.01); });
    },
  };
  W.flakRange = {
    names: ['Small dish', 'Signal horn', 'Wide petals', 'Motor base', 'Left panel', 'Right panel', 'Back dish', 'Scan ring', 'Signal waves', 'Gold rim'], spin: [{ speed: 0.8, from: 0.9 }], yaw: 0,
    make(b, s, on) {
      const C = own('flak'), m = s[0], dish = (fn) => m.at(() => { m.move(0.06, 0, 0.62).lean(0.95); fn(); }), bowl = (rows, n, hex, gl) => { m.paint(hex, 0, gl); for (let i = 1; i < rows.length; i++) { const a = reg(n, rows[i - 1][0], TAU / n / 2), q = reg(n, rows[i][0], TAU / n / 2); m.skirt(a, rows[i - 1][1], q, rows[i][1], [0, 0, -9]); m.skirt(a, rows[i - 1][1] - 0.022, q, rows[i][1] - 0.022, [0, 0, 9]); } };
      const panel = (k) => m.at(() => { m.size(1, k, 1); m.paint(STEEL, 0, 0.8).tube([0, 0.04, 0.42], [-0.02, 0.3, 0.46], 0.022, 0.022, 6); m.move(0.0, 0.44, 0.5).turn(0.25); m.paint('#3d2b52', 0, 0.8).box(-0.028, -0.13, -0.17, 0.028, 0.13, 0.17, 0.014); m.paint('#c79bff', 0.42, 0.8); for (const y of [-0.075, 0, 0.075]) for (const z of [-0.105, 0, 0.105]) m.box(0.026, y - 0.027, z - 0.04, 0.034, y + 0.027, z + 0.04); });
      if (on(1)) { foot(b, 0.22, 0.07, C); b.paint(STEEL, 0, 0.8).tube([0, 0, 0.06], [0, 0, 0.38], 0.055, 0.042, 8); m.paint(C, 0, 0.8).prism(reg(6, 0.09), 0.36, 0.46, 0.025); m.tube([0, 0, 0.44], [0, 0, 0.58], 0.045, 0.04, 6); dish(() => { bowl([[0.02, -0.04], [0.12, -0.015], [0.2, 0.05]], 10, '#f3f6fd', 0.9); m.paint(C, 0.4, 0.8).collar(reg(10, 0.212, TAU / 20), reg(10, 0.19, TAU / 20), 0.035, 0.06); }); }
      if (on(2)) dish(() => { m.paint(STEEL, 0, 0.9); m.ring(3, () => m.tube([0.14, 0, 0.0], [0.025, 0, 0.25], 0.011, 0.011, 5)); m.paint(C, 0.35, 0.9).gem(6, [[0.03, 0.2], [0.052, 0.245], [0.02, 0.3]]); m.paint('#ffffff', 0.75).ball(0.026, 0, 0, 0.19); });
      if (on(3)) dish(() => { m.ring(10, (i) => { m.paint(i % 2 ? '#dfe5f3' : '#f3f6fd', 0, 0.9); const a = [0.2, -0.064, 0.05], c = [0.2, 0.064, 0.05], d = [0.355, 0.1, 0.17], e = [0.355, -0.1, 0.17], dn = (p) => [p[0], p[1], p[2] - 0.022]; m.quad(a, c, d, e, [0.4, 0, -0.9]); m.quad(dn(a), dn(c), dn(d), dn(e), [0, 0, 0.9]); m.quad(d, e, dn(e), dn(d), [0, 0, 0]); }); });
      if (on(4)) { b.paint('#4a3f66', 0, 0.7).prism(reg(8, 0.33, TAU / 16), 0, 0.1, 0.03); b.paint(PALE, 0, 0.9).collar(star(14, 0.27, 0.235), star(14, 0.18, 0.178), 0.1, 0.145, 0.01); b.paint(C, 0.5); b.ring(4, () => b.box(0.285, -0.03, 0.095, 0.31, 0.03, 0.105)); }
      if (on(5)) panel(1);
      if (on(6)) panel(-1);
      if (on(7)) m.at(() => { m.move(-0.17, 0, 0.5).lean(-1.15); bowl([[0.015, -0.02], [0.08, 0.0], [0.14, 0.05]], 8, '#c79bff', 0.9); m.paint(PALE, 0, 0.9).tube([0, 0, -0.1], [0, 0, 0.0], 0.03, 0.03, 6); m.paint('#ffffff', 0.7).ball(0.024, 0, 0, 0.1); m.paint(STEEL).tube([0, 0, -0.02], [0, 0, 0.09], 0.009, 0.009, 4); });
      if (on(8)) { b.paint(C, 0.5, 0.4).collar(reg(24, 0.6), reg(24, 0.565), 0, 0.03); b.paint('#ffffff', 0.55); b.ring(12, (i) => b.box(i % 3 ? 0.52 : 0.46, -0.01, 0, 0.56, 0.01, 0.024)); [[0.42, 0.5], [0.47, 2.4], [0.36, 4.2]].forEach(([r, a]) => b.at(() => { b.turn(a).move(r, 0, 0); b.paint('#69f3ff', 0.7).gem(4, [[0.032, 0], [0.036, 0.03], [0.004, 0.075]], 0); })); }
      if (on(9)) dish(() => { for (const [i, h] of [[0, 0.34], [1, 0.42], [2, 0.5]]) { m.paint(i % 2 ? '#ffd9ea' : C, 0.6); m.hoop(0.07 + i * 0.055, 0.014, h, 14, 4); } });
      if (on(10)) dish(() => { m.paint(GOLD, 0.15, 0.95); const R = 0.375; for (let i = 0; i < 10; i++) { const a = ((i - 0.5) * TAU) / 10, c = a + TAU / 10; m.tube([Math.cos(a) * R, Math.sin(a) * R, 0.172], [Math.cos(c) * R, Math.sin(c) * R, 0.172], 0.022, 0.022, 5); } m.gem(6, [[0.034, 0.24], [0.058, 0.27], [0.015, 0.33]]); });
    },
  };
  W.tracking = {
    names: ['Caught flyer', 'First bracket', 'Second bracket', 'Third bracket', 'Fourth bracket', 'Lock ring', 'Range marks', 'Guide beams', 'Outer ring', 'Gold brackets'], spin: [{ speed: -0.55, z: 0.6 }], yaw: 0.7,
    make(b, s, on) {
      const Y = '#ffd257', m = s[0], bracket = (i, k, hex, g) => m.at(() => { m.turn(TAU / 8 + ([1, 0, 2, 3][i] * TAU) / 4).move(0.44, 0, 0); m.paint(hex, g, 0.7); for (const q of [1, -1]) m.at(() => { m.size(1, q, 1).turn(-TAU / 8); m.box(-0.2, -k, -k, k, k, k, 0.006); }); m.box(-k, -k, -0.09, k, k, 0.09, 0.006); });
      if (on(1)) { foot(b, 0.24, 0.07, '#9b6bff'); b.paint(STEEL, 0, 0.8).tube([0, 0, 0.06], [0, 0, 0.46], 0.03, 0.018, 6); foe(b, 'flyer', 0.4, 1.12, -0.5); }
      for (let i = 0; i < 4; i++) if (on(i + 2)) bracket(i, 0.028, Y, 0.5);
      if (on(6)) { m.paint('#ff3d6e', 0.6, 0.6).hoop(0.31, 0.016, 0, 20, 4); }
      if (on(7)) { m.paint('#ffffff', 0.7); m.ring(4, () => { m.box(0.25, -0.01, -0.01, 0.38, 0.01, 0.01); }); m.ring(20, (i) => { if (i % 5) m.box(0.29, -0.006, -0.006, 0.34, 0.006, 0.006); }); }
      if (on(8)) b.ring(4, () => { b.paint(IRON, 0, 0.6).move(0.46, 0, 0).prism(reg(6, 0.075), 0, 0.05, 0.015); b.paint('#b18bff', 0.7).gem(6, [[0.045, 0.05], [0.05, 0.08], [0.02, 0.11]]); b.paint('#d9c2ff', 0.8).tube([0, 0, 0.1], [-0.38, 0, 0.55], 0.011, 0.006, 4); });
      if (on(9)) { m.paint(Y, 0.5, 0.6); for (let i = 0; i < 4; i++) m.at(() => { m.turn((i * TAU) / 4 + 0.24); pipe(m, Array.from({ length: 6 }, (_, k) => { const a = (k / 5) * (TAU / 4 - 0.48); return [Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0]; }), 0.018, 4); }); }
      if (on(10)) { for (let i = 0; i < 4; i++) bracket(i, 0.04, GOLD, 0.16); b.paint(GOLD, 0.16, 0.95).collar(reg(8, 0.25, TAU / 16), reg(8, 0.19, TAU / 16), 0.06, 0.1, 0.01); b.at(() => { b.move(0, 0, 0.92); b.gem(4, [[0.003, -0.07], [0.055, 0], [0.003, 0.09]], 0, true); }); }
    },
  };

  /* ---------- Abilities ---------- */
  W.energy = {
    names: ['Power bolt', 'Front cell', 'Left cell', 'Right cell', 'Back cell', 'Cable ring', 'Steel frame', 'Charge ring', 'Second ring', 'Gold bolt'], spin: [{ speed: 0.9 }, { speed: -1.2, z: 0.44 }, { speed: 1.2, z: 0.84 }], yaw: 0,
    make(b, s, on) {
      const C = '#46dcff', PINK = '#ff4f86', P = [[14, 1.5], [4, 14], [10.5, 14], [9, 22.5], [20, 9.5], [13.4, 9.5]].map(([x, y]) => [(x - 12) * 0.036, (12 - y) * 0.036 + 0.64]);
      const rim = (d, r, knob) => { const Q = LF.shapes.offset(P, d), n = P.length; for (let i = 0; i < n; i++) { const u = Q[i], v = Q[(i + 1) % n]; s[0].tube([u[0], 0, u[1]], [v[0], 0, v[1]], r, r, 5); if (knob) s[0].ball(knob, u[0], 0, u[1]); } };
      const cell = (a) => b.at(() => { b.turn(a).move(0.42, 0, 0); b.paint('#3a2338', 0, 0.7).prism(reg(6, 0.105), 0, 0.05, 0.015); b.paint('#5b6478', 0, 0.9).prism(reg(6, 0.085), 0.04, 0.27, 0.02); b.paint(C, 0.6).collar(reg(6, 0.092), reg(6, 0.08), 0.09, 0.2); b.paint(PINK, 0.1, 0.8).collar(reg(6, 0.094), reg(6, 0.07), 0.215, 0.25, 0.006); b.paint(PALE, 0, 0.9).tube([0, 0, 0.26], [0, 0, 0.31], 0.035, 0.03, 6); });
      if (on(1)) { foot(b, 0.26, 0.09, PINK); b.paint(INK, 0, 0.6).prism(reg(6, 0.12), 0.09, 0.15, 0.03); s[0].paint(C, 0.36, 0.9); plate(s[0], P, 0.075, 0.035, 0.015); }
      [TAU / 4, TAU / 2, 0, -TAU / 4].forEach((a, i) => { if (on(i + 2)) cell(a); });
      if (on(6)) { b.paint(PINK, 0.2, 0.8).hoop(0.42, 0.024, 0.32, 16, 5); b.paint(INK, 0, 0.6); b.ring(4, () => pipe(b, [[0.4, 0, 0.32], [0.3, 0, 0.3], [0.2, 0, 0.12]], 0.018, 5), TAU / 8); }
      if (on(7)) { s[0].paint(PALE, 0, 0.95); rim(0.035, 0.024); }
      if (on(8)) { s[1].paint(C, 0.6).hoop(0.25, 0.018, 0, 14, 4); s[1].ring(3, () => { s[1].move(0.25, 0, 0); s[1].gem(4, [[0.002, -0.05], [0.036, 0], [0.002, 0.05]], 0, true); }); }
      if (on(9)) { s[2].paint(PINK, 0.55).hoop(0.31, 0.018, 0, 16, 4); s[2].ring(4, () => { s[2].move(0.31, 0, 0); s[2].gem(4, [[0.002, -0.05], [0.036, 0], [0.002, 0.05]], 0, true); }); }
      if (on(10)) { s[0].paint(GOLD, 0.2, 0.95); rim(0.04, 0.032, 0.04); b.paint(GOLD, 0.16, 0.95).collar(reg(8, 0.28, TAU / 16), reg(8, 0.2, TAU / 16), 0.085, 0.125, 0.012); }
    },
  };
  W.strikeDmg = {
    names: ['Meteor', 'Hot cracks', 'First flames', 'Crater', 'Long tail', 'Left meteor', 'Right meteor', 'Rock armour', 'Shock ring', 'Gold horns'], yaw: 0.15,
    make(b, s, on) {
      const held = (fn) => b.at(() => { b.move(0.02, 0, 0.42).lean(0.5); fn(); }), r = LF.rng(14), rough = Array.from({ length: 14 }, () => r()), small = (x, y, z, k) => b.at(() => { b.move(x, y, z).lean(0.5).size(k); b.paint('#5b5468', 0, 0.5).gem(5, [[0.05, -0.12], [0.12, -0.03], [0.11, 0.05], [0.04, 0.12]]); b.paint(FIRE, 0.38, 0.4).gem(5, [[0.08, 0.05], [0.095, 0.14], [0.05, 0.28], [0.003, 0.5]]); b.paint(EMBER, 0.7).gem(4, [[0.03, -0.14], [0.055, -0.1], [0.03, -0.05]]); });
      if (on(1)) { held(() => { b.paint('#5b5468', 0, 0.5).gem(7, [[0.08, -0.25], [0.21, -0.14], [0.255, 0], [0.2, 0.13], [0.08, 0.2]]); b.paint('#474156', 0, 0.5); b.ring(4, (i) => { b.move(0.19, 0, -0.04 + (i % 2) * 0.1).lean(1); b.gem(5, [[0.08, -0.02], [0.07, 0.05], [0.03, 0.09]]); }); b.paint(EMBER, 0.6).gem(6, [[0.03, -0.29], [0.11, -0.235], [0.09, -0.18]]); }); }
      if (on(2)) held(() => { b.paint(EMBER, 0.72); for (let q = 0; q < 5; q++) b.at(() => { b.turn((q * TAU) / 5 + 0.3); pipe(b, [[0.1, 0, -0.25], [0.2, 0.03, -0.16], [0.235, -0.02, -0.07], [0.262, 0.03, 0.0], [0.23, 0.0, 0.08]], 0.017, 4); }); });
      if (on(3)) held(() => { b.ring(6, (i) => flame(b, 0.17, 0, 0.04, 0, 0.12, 0.09, 0.3 + (i % 2) * 0.12, i % 2 ? FIRE : '#ff7a10', 0.36)); });
      if (on(4)) b.ring(9, (i) => { b.move(0.42 + (i % 2) * 0.05, 0, 0).lean(0.42 + rough[i] * 0.25); b.paint(i % 2 ? '#59637a' : '#444c5e', 0, 0.5).prism([[-0.1, -0.11], [0.05, -0.12], [0.07, 0.1], [-0.09, 0.12]], 0, 0.12 + rough[i] * 0.07, 0.03); });
      if (on(5)) held(() => { b.ring(5, (i) => flame(b, 0.08, 0, 0.12, 0, 0.05, 0.1, 0.56 + (i % 2) * 0.12, i % 2 ? '#ff7a10' : EMBER, 0.42), 0.5); flame(b, 0, 0, 0.14, 0, 0, 0.09, 0.8, '#ffd34a', 0.55); });
      if (on(6)) small(-0.42, 0.2, 0.42, 0.85);
      if (on(7)) small(0.44, 0.24, 0.3, 0.75);
      if (on(8)) held(() => { b.paint('#7a7390', 0, 0.7); b.ring(6, (i) => { b.move(0.22, 0, -0.1 + (i % 2) * 0.13).lean(1.05); b.prism([[-0.09, -0.07], [0.05, -0.09], [0.1, 0.02], [0.0, 0.1], [-0.09, 0.06]], 0, 0.075, 0.025, 0.02); }, 0.25); });
      if (on(9)) { b.paint('#ff7a10', 0.55).collar(reg(20, 0.62), reg(20, 0.575), 0, 0.035, 0.008); b.paint('#ffd34a', 0.65).collar(reg(16, 0.3), reg(16, 0.265), 0, 0.03, 0.006); }
      if (on(10)) held(() => { b.paint(GOLD, 0.18, 0.95); b.ring(5, () => { b.move(0.2, 0, -0.1).lean(1.9); b.crystal(5, 0.05, 0.24, 0.8); }, 0.6); b.collar(reg(7, 0.285), reg(7, 0.23), -0.03, 0.03, 0.012); });
    },
  };

  LF.WORKS = W;
  /* how far out, how low and how high something reaches (q: how it turns, if it does), and where on the stone its middle is */
  function measure(o, m, q) {
    const c = Math.cos((q && q.lean) || 0), n = Math.abs(Math.sin((q && q.lean) || 0)), z = (q && q.z) || 0, hi = q ? (q.fall ? q.fall[0] : z + (q.bob || 0)) : 0, lo = q ? (q.fall ? q.fall[1] : z - (q.bob || 0)) : 0, d = m.d; let x = 0, y = 0;
    for (let i = 0; i < d.length; i += 15) { const r = Math.hypot(d[i], d[i + 1]), h = d[i + 2]; x += d[i]; y += d[i + 1]; o.r = Math.max(o.r, r, r * c + Math.abs(h) * n); o.top = Math.max(o.top, hi + h * c + (q ? r * n : 0)); o.low = Math.min(o.low, lo + h * c - (q ? r * n : 0)); }
    if (!q) { x /= d.length / 15; y /= d.length / 15; if (Math.hypot(x, y) > 0.07) { o.mid = [x, y]; o.face = Math.atan2(y, x); } }
  }
  /* once it is packed for the graphics chip the long list of numbers can go: that is a fifth of the memory */
  const pack = (m) => { const p = m.pack(); m.pack = () => p; m.d = []; return m; };
  const cache = new Map();
  /* the piece that level lv adds: { base, spins: what turns by itself, r, low, top: its size, mid: where it sits, face: which way from the middle that is } */
  LF.workPiece = function (id, lv) {
    const k = id + lv; let o = cache.get(k); if (o) return o;
    const D = W[id], b = new LF.Model(), s = (D.spin || []).map(() => new LF.Model());
    b.fade = (x, y, z) => Math.min(1, 0.45 + Math.max(0, z) * 1.5); D.make(b, s, (l) => l === lv);
    o = { base: null, spins: [], r: 0, low: 9, top: 0, mid: [0, 0], face: null }; if (!b.empty) { measure(o, b); o.base = pack(b); }
    s.forEach((m, i) => { if (!m.empty) { measure(o, m, D.spin[i]); o.spins.push(Object.assign({}, D.spin[i], { m: pack(m) })); } });
    cache.set(k, o); return o;
  };
  /* how much room the finished thing needs, and how high above its place each new piece floats: clear of what is there already */
  LF.workRoom = function (id) {
    const D = W[id]; if (D.room) return D.room;
    const o = (D.room = { r: 0, top: 0, high: 0, up: [0, 0.13] }); let top = 0;
    D.names.forEach((_, i) => { const p = LF.workPiece(id, i + 1), u = i ? Math.max(0.34, Math.min(0.58, top - p.low + 0.05)) : 0.13; o.up[i + 1] = u; o.r = Math.max(o.r, p.r); top = Math.max(top, p.top); o.high = Math.max(o.high, p.top + u); });
    o.top = top; return o;
  };
  /* make all the pieces ahead of time, one every now and then, so that nobody notices */
  LF.warmWorks = function () {
    const all = []; for (const id in W) W[id].names.forEach((_, i) => all.push([id, i + 1]));
    const next = () => { const p = all.shift(); if (!p) { for (const id in W) LF.workRoom(id); return; } LF.workPiece(p[0], p[1]); setTimeout(next, 24); }; next();
  };
  /* stand levels `from` to `to` of one on a layer. yaw: which way it faces, t: the time, for the parts that turn.
     o: ghost (0-1, a hologram), flash, squash, x: how far to the side */
  LF.putWork = function (L, id, from, to, z, s, yaw, t, o = {}) {
    const Q = LF.Q, Y = Q.yaw(yaw), put = (m, h, q, k) => (o.ghost ? L.ghost(m, o.x || 0, 0, h, k, q, null, o.ghost) : L.put(m, o.x || 0, 0, h, k, q, null, o.flash || 0, o.squash || 0, 0, 0, 0)), flat = 1 - (o.squash || 0);
    for (let l = from; l <= to; l++) {
      const w = LF.workPiece(id, l); if (w.base) put(w.base, z, Y, s);
      for (const q of w.spins) {
        let h = q.z || 0, k = 1; if (q.bob) h += q.bob * Math.sin(t * 2.4);
        if (q.fall) { const p = (t * q.fall[2] + 0.3) % 1; h = q.fall[0] + (q.fall[1] - q.fall[0]) * p * p; k = Math.min(1, p / 0.12, (1 - p) / 0.07); }
        const r = Q.yaw(t * q.speed + (q.from || 0)); put(q.m, z + h * s * flat, Q.mul(Y, q.lean ? Q.mul(Q.mul(Q.yaw(q.turn || 0), Q.axis(0, 1, 0, q.lean)), r) : r), s * k);
      }
    }
  };
})(window.LF);
