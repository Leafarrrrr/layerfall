/* Layerfall - shared art: colours, tower glyphs, enemy shapes, glow sprites. */
(function (LF) {
  'use strict';
  const TAU = Math.PI * 2;
  const A = (LF.Art = { TAU });

  function hex2(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  A.rgba = (h, a) => { const [r, g, b] = hex2(h); return `rgba(${r},${g},${b},${a})`; };
  A.mix = (h1, h2, t) => { const a = hex2(h1), b = hex2(h2); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  A.shade = (h, f) => A.mix(h, f < 0 ? '#000000' : '#ffffff', Math.abs(f));
  A.rr = function (c, x, y, w, h, r) {
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  };
  A.poly = function (c, n, r, rot) { for (let i = 0; i < n; i++) { const a = rot + (i * TAU) / n; i ? c.lineTo(Math.cos(a) * r, Math.sin(a) * r) : c.moveTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); };
  A.star = function (c, n, R, r, rot = -Math.PI / 2) { for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, q = i % 2 ? r : R; i ? c.lineTo(Math.cos(a) * q, Math.sin(a) * q) : c.moveTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); };
  A.canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  A.FONT_NUM = 'DINish, Bahnschrift, "DIN Alternate", "DIN Condensed", "Roboto Condensed", "Arial Narrow", sans-serif';

  /* ---------- glyphs: local units, fit within about +/-0.3, "up" is -y ---------- */
  const rr = A.rr, poly = A.poly, star = A.star;
  const G = (A.G = {});
  G.basic = (c) => { c.beginPath(); c.arc(0, 0.05, 0.15, 0, TAU); c.fill(); c.fillRect(-0.045, -0.29, 0.09, 0.26); };
  G.sniper = (c) => { c.lineWidth = 0.05; c.beginPath(); c.arc(0, 0, 0.17, 0, TAU); c.stroke(); for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { c.beginPath(); c.moveTo(dx * 0.09, dy * 0.09); c.lineTo(dx * 0.28, dy * 0.28); c.stroke(); } c.beginPath(); c.arc(0, 0, 0.04, 0, TAU); c.fill(); };
  G.cannon = (c) => { c.beginPath(); c.arc(0, 0.07, 0.17, 0, TAU); c.fill(); c.beginPath(); rr(c, -0.08, -0.3, 0.16, 0.27, 0.03); c.fill(); };
  G.freezing = (c) => { c.lineWidth = 0.055; c.lineCap = 'round'; for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3 + Math.PI / 2, dx = Math.cos(a), dy = Math.sin(a); c.beginPath(); c.moveTo(-dx * 0.27, -dy * 0.27); c.lineTo(dx * 0.27, dy * 0.27); c.stroke(); for (const s of [1, -1]) { const px = -dy * 0.08, py = dx * 0.08, bx = dx * 0.13 * s, by = dy * 0.13 * s, tx = dx * 0.21 * s, ty = dy * 0.21 * s; c.beginPath(); c.moveTo(tx + px, ty + py); c.lineTo(bx, by); c.lineTo(tx - px, ty - py); c.stroke(); } } };
  G.antiair = (c) => { c.lineWidth = 0.075; c.lineJoin = 'miter'; for (const oy of [-0.05, 0.12]) { c.beginPath(); c.moveTo(-0.2, oy + 0.1); c.lineTo(0, oy - 0.1); c.lineTo(0.2, oy + 0.1); c.stroke(); } };
  G.blast = (c) => { c.beginPath(); star(c, 8, 0.28, 0.12); c.fill(); };
  G.tesla = (c) => { c.beginPath(); c.moveTo(0.07, -0.29); c.lineTo(-0.15, 0.03); c.lineTo(-0.01, 0.03); c.lineTo(-0.07, 0.29); c.lineTo(0.16, -0.05); c.lineTo(0.02, -0.05); c.closePath(); c.fill(); };
  G.drill = (c, bg) => { c.beginPath(); c.moveTo(-0.18, -0.24); c.lineTo(0.18, -0.24); c.lineTo(0, 0.29); c.closePath(); c.fill(); c.fillStyle = bg; c.fillRect(-0.2, -0.12, 0.4, 0.045); c.fillRect(-0.2, 0.0, 0.4, 0.045); c.fillRect(-0.2, 0.12, 0.4, 0.04); };
  G.anchor = (c) => { c.lineWidth = 0.06; c.lineCap = 'round'; c.beginPath(); c.arc(0, -0.21, 0.055, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(0, -0.15); c.lineTo(0, 0.25); c.stroke(); c.beginPath(); c.moveTo(-0.13, -0.08); c.lineTo(0.13, -0.08); c.stroke(); c.beginPath(); c.arc(0, 0.03, 0.22, 0.3, Math.PI - 0.3); c.stroke(); };
  G.miner = (c) => { c.lineWidth = 0.06; c.lineCap = 'round'; c.beginPath(); c.moveTo(-0.2, 0.22); c.lineTo(0.12, -0.12); c.stroke(); c.beginPath(); c.moveTo(-0.08, -0.24); c.quadraticCurveTo(0.2, -0.24, 0.26, 0.06); c.lineTo(0.18, 0.0); c.quadraticCurveTo(0.12, -0.14, -0.02, -0.16); c.closePath(); c.fill(); };
  G.lift = (c) => { c.lineWidth = 0.055; c.beginPath(); c.ellipse(0, 0.14, 0.22, 0.08, 0, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(0, 0.12); c.lineTo(0, -0.16); c.stroke(); c.beginPath(); c.moveTo(-0.12, -0.08); c.lineTo(0, -0.27); c.lineTo(0.12, -0.08); c.closePath(); c.fill(); };
  G.m_damage = (c, bg) => { c.beginPath(); rr(c, -0.17, -0.13, 0.3, 0.27, 0.06); c.fill(); c.beginPath(); rr(c, 0.08, -0.04, 0.12, 0.16, 0.04); c.fill(); c.fillStyle = bg; for (const x of [-0.08, 0.0]) c.fillRect(x, -0.13, 0.025, 0.12); };
  G.m_search = (c) => { c.lineWidth = 0.06; c.beginPath(); c.arc(-0.04, -0.04, 0.13, 0, TAU); c.stroke(); c.lineCap = 'round'; c.lineWidth = 0.08; c.beginPath(); c.moveTo(0.07, 0.07); c.lineTo(0.2, 0.2); c.stroke(); };
  G.m_bounty = (c) => { c.font = `700 0.36px ${A.FONT_NUM}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('$', 0, 0.02); };
  G.coin = (c, bg) => { c.beginPath(); poly(c, 6, 0.27, Math.PI / 6); c.fill(); c.fillStyle = bg; c.beginPath(); poly(c, 6, 0.12, Math.PI / 6); c.fill(); };
  G.pct = (c) => { c.font = `700 0.44px ${A.FONT_NUM}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('%', 0, 0.02); };
  G.heart = (c) => { c.beginPath(); c.moveTo(0, 0.25); c.bezierCurveTo(-0.33, 0.02, -0.22, -0.3, 0, -0.12); c.bezierCurveTo(0.22, -0.3, 0.33, 0.02, 0, 0.25); c.fill(); };
  G.fall = (c) => { c.lineWidth = 0.065; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(0, -0.27); c.lineTo(0, 0.08); c.stroke(); c.beginPath(); c.moveTo(-0.13, -0.04); c.lineTo(0, 0.1); c.lineTo(0.13, -0.04); c.stroke(); c.fillRect(-0.26, 0.19, 0.52, 0.07); };
  G.energy = (c, bg) => G.tesla(c, bg);
  G.fireball = (c) => { c.beginPath(); c.arc(0.08, -0.08, 0.15, 0, TAU); c.fill(); c.lineWidth = 0.065; c.lineCap = 'round'; [[-0.02, 0.06, -0.26, 0.26], [0.1, 0.1, -0.06, 0.28], [-0.06, -0.06, -0.28, 0.08]].forEach(([x0, y0, x1, y1]) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }); };
  G.seal = (c) => { c.lineWidth = 0.06; c.beginPath(); c.ellipse(0, 0.04, 0.24, 0.12, 0, 0, TAU); c.stroke(); c.lineCap = 'round'; c.lineWidth = 0.07; c.beginPath(); c.moveTo(-0.22, 0.24); c.lineTo(0.22, -0.2); c.stroke(); };
  G.collapse = (c) => { c.fillRect(-0.24, -0.04, 0.48, 0.08); c.beginPath(); c.moveTo(-0.14, -0.28); c.lineTo(0.14, -0.28); c.lineTo(0, -0.11); c.closePath(); c.fill(); c.beginPath(); c.moveTo(-0.14, 0.28); c.lineTo(0.14, 0.28); c.lineTo(0, 0.11); c.closePath(); c.fill(); };
  G.key = (c) => { c.beginPath(); c.arc(0, -0.08, 0.11, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-0.07, -0.02); c.lineTo(0.07, -0.02); c.lineTo(0.11, 0.24); c.lineTo(-0.11, 0.24); c.closePath(); c.fill(); };
  G.lock = (c) => { c.lineWidth = 0.06; c.beginPath(); c.arc(0, -0.08, 0.12, Math.PI, 0); c.stroke(); c.beginPath(); rr(c, -0.19, -0.08, 0.38, 0.3, 0.05); c.fill(); };
  A.glyph = function (c, name, color, bg) { if (!name) return; c.save(); c.fillStyle = color; c.strokeStyle = color; (G[name] || G.basic)(c, bg || '#000'); c.restore(); };

  /* ---------- enemy shapes (local units, +x is the direction of travel) ---------- */
  A.enemyPath = function (c, shape, r) {
    c.beginPath();
    switch (shape) {
      case 'square': rr(c, -r * 0.85, -r * 0.85, r * 1.7, r * 1.7, r * 0.28); break;
      case 'tri': poly(c, 3, r * 1.12, 0); break;
      case 'hex': poly(c, 6, r, Math.PI / 6); break;
      case 'pent': poly(c, 5, r, 0); break;
      case 'wings': c.moveTo(r * 1.05, 0); c.lineTo(-r * 0.55, r * 1.05); c.lineTo(-r * 0.15, r * 0.2); c.lineTo(-r * 0.9, 0); c.lineTo(-r * 0.15, -r * 0.2); c.lineTo(-r * 0.55, -r * 1.05); c.closePath(); break;
      case 'cross': { const a = r * 0.36; c.moveTo(-a, -r); c.lineTo(a, -r); c.lineTo(a, -a); c.lineTo(r, -a); c.lineTo(r, a); c.lineTo(a, a); c.lineTo(a, r); c.lineTo(-a, r); c.lineTo(-a, a); c.lineTo(-r, a); c.lineTo(-r, -a); c.lineTo(-a, -a); c.closePath(); break; }
      case 'drop': c.moveTo(r * 1.2, 0); c.bezierCurveTo(r * 0.5, r * 0.45, r * 0.1, r * 0.85, -r * 0.35, r * 0.7); c.arc(-r * 0.35, 0, r * 0.7, Math.PI / 2, -Math.PI / 2); c.bezierCurveTo(r * 0.1, -r * 0.85, r * 0.5, -r * 0.45, r * 1.2, 0); c.closePath(); break;
      case 'boss': star(c, 6, r, r * 0.72, 0); break;
      default: c.arc(0, 0, r, 0, TAU);
    }
  };
  /* sprite of an enemy, drawn at size px (the enemy's diameter is about 2r of the sprite box) */
  A.enemySprite = function (type, px) {
    const D = LF.ENEMIES[type], s = Math.ceil(px * 1.5), c = A.canvas(s, s), x = c.getContext('2d');
    x.translate(s / 2, s / 2); x.scale(px, px);
    const r = 0.5;
    A.enemyPath(x, D.shape, r);
    x.fillStyle = D.color; x.fill();
    x.lineWidth = 0.07; x.strokeStyle = A.shade(D.color, -0.55); x.stroke();
    x.save(); A.enemyPath(x, D.shape, r); x.clip(); x.fillStyle = 'rgba(255,255,255,0.28)'; x.fillRect(-1, -1, 2, 0.78); x.restore();
    if (D.boss) { x.beginPath(); poly(x, 6, 0.2, 0); x.fillStyle = '#ffffff'; x.fill(); }
    if (D.armor) { x.lineWidth = 0.06; x.strokeStyle = '#ffffff'; x.beginPath(); poly(x, 5, 0.26, 0); x.stroke(); }
    return { c, s, px };
  };

  /* ---------- glow sprites ---------- */
  const glowCache = new Map();
  A.glowSprite = function (color) {
    let g = glowCache.get(color);
    if (g) return g;
    g = A.canvas(64, 64); const x = g.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, A.rgba(color, 1)); gr.addColorStop(0.25, A.rgba(color, 0.5)); gr.addColorStop(1, A.rgba(color, 0));
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    glowCache.set(color, g);
    return g;
  };

  /* ---------- tower sprites ---------- */
  A.towerBase = function (type, px) {
    const D = LF.TOWERS[type], c = A.canvas(px, px), x = c.getContext('2d');
    x.scale(px, px); x.translate(0.5, 0.5);
    x.beginPath(); rr(x, -0.45, -0.45, 0.9, 0.9, 0.12);
    const g = x.createLinearGradient(-0.45, -0.45, 0.45, 0.45); g.addColorStop(0, A.shade(D.color, 0.2)); g.addColorStop(1, A.shade(D.color, -0.12));
    x.fillStyle = g; x.fill(); x.lineWidth = 0.04; x.strokeStyle = A.shade(D.color, -0.5); x.stroke();
    x.beginPath(); rr(x, -0.45, -0.45, 0.9, 0.9, 0.12); x.save(); x.clip(); x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(-0.5, 0.3, 1, 0.2); x.restore();
    return c;
  };
  A.towerGlyph = function (type, px) {
    const D = LF.TOWERS[type], c = A.canvas(px, px), x = c.getContext('2d');
    x.scale(px, px); x.translate(0.5, 0.5); x.scale(1.25, 1.25);
    A.glyph(x, D.glyph, '#ffffff', A.shade(D.color, 0.05));
    return c;
  };
})(window.LF);
