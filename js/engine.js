/* Layerfall - simulation. Pure logic: no DOM. One Game per level run. */
(function (LF) {
  'use strict';
  const T = LF.TOWERS, EN = LF.ENEMIES;
  const key = (x, y) => x + ',' + y;
  const FALL_TIME = 0.6;
  LF.FALL_TIME = FALL_TIME;
  const trim = (o) => { const c = {}; for (const k in o) c[k] = typeof o[k] === 'number' ? Math.round(o[k] * 1000) / 1000 : o[k]; return c; };

  /* ---------- paths ---------- */
  function posAt(path, d) {
    const segs = path.segs;
    if (d <= 0) { const s = segs[0]; return [s.x0, s.y0, s.ang]; }
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (d <= s.s + s.len) { const f = (d - s.s) / s.len; return [s.x0 + (s.x1 - s.x0) * f, s.y0 + (s.y1 - s.y0) * f, s.ang]; }
    }
    const s = segs[segs.length - 1];
    return [s.x1, s.y1, s.ang];
  }
  function nearestOnPath(path, x, y) {
    let best = Infinity, bd = 0;
    for (const s of path.segs) {
      const vx = s.x1 - s.x0, vy = s.y1 - s.y0, l2 = vx * vx + vy * vy;
      let t = l2 ? ((x - s.x0) * vx + (y - s.y0) * vy) / l2 : 0;
      t = Math.max(0, Math.min(1, t));
      const px = s.x0 + vx * t, py = s.y0 + vy * t, dd = (px - x) * (px - x) + (py - y) * (py - y);
      if (dd < best) { best = dd; bd = s.s + s.len * t; }
    }
    return [bd, best];
  }
  LF.posAt = posAt;

  /* ---------- layer build ---------- */
  function buildLayer(def, li, map) {
    const L = { i: li, cells: new Map(), paths: [], vias: [], arrivals: [], core: null, color: LF.LAYER_COLORS[li], W: map.w, H: map.h };
    const set = (x, y, kind, extra) => { const c = Object.assign({ x, y, kind }, extra || {}); L.cells.set(key(x, y), c); return c; };
    def.paths.forEach((p, pi) => {
      const segs = []; let tot = 0;
      for (let k = 0; k < p.pts.length - 1; k++) {
        const [x0, y0] = p.pts[k], [x1, y1] = p.pts[k + 1];
        const len = Math.abs(x1 - x0) + Math.abs(y1 - y0);
        segs.push({ x0: x0 + 0.5, y0: y0 + 0.5, x1: x1 + 0.5, y1: y1 + 0.5, len, s: tot, ang: Math.atan2(y1 - y0, x1 - x0) });
        tot += len;
        const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0);
        let x = x0, y = y0;
        for (;;) { if (!L.cells.has(key(x, y))) set(x, y, 'road'); if (x === x1 && y === y1) break; x += dx; y += dy; }
      }
      L.paths.push({ i: pi, pts: p.pts, segs, len: tot, end: p.end, from: li === 0 ? 'spawn' : 'via' });
    });
    L.paths.forEach((p) => {
      const [sx, sy] = p.pts[0], [ex, ey] = p.pts[p.pts.length - 1];
      L.cells.get(key(sx, sy)).kind = p.from === 'spawn' ? 'spawn' : 'arrive';
      if (p.from !== 'spawn' && !L.arrivals.some((a) => a.x === sx && a.y === sy)) L.arrivals.push({ x: sx, y: sy });
      const ec = L.cells.get(key(ex, ey));
      if (p.end === 'core') { ec.kind = 'core'; L.core = { x: ex, y: ey }; }
      else { ec.kind = 'via'; if (!L.vias.some((v) => v.x === ex && v.y === ey)) L.vias.push({ x: ex, y: ey, key: li + ':' + key(ex, ey), to: p.end.path }); }
    });
    for (const c of [...L.cells.values()]) {
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const nx = c.x + dx, ny = c.y + dy;
        if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h || L.cells.has(key(nx, ny))) continue;
        set(nx, ny, 'plat');
      }
    }
    (def.extra || []).forEach(([x, y]) => { if (!L.cells.has(key(x, y))) set(x, y, 'plat'); });
    (def.holes || []).forEach(([x, y]) => { const c = L.cells.get(key(x, y)); if (c && c.kind === 'plat') L.cells.delete(key(x, y)); });
    (def.deps || []).forEach(([x, y, res]) => set(x, y, 'dep', { res }));
    return L;
  }
  LF.buildLayer = buildLayer;
  LF.validateMaps = function () {
    const out = [];
    for (const m of LF.MAPS) {
      m.layers.forEach((Ld, li) => {
        Ld.paths.forEach((p, pi) => {
          for (let k = 0; k < p.pts.length - 1; k++) { const [a, b] = p.pts[k], [c, d] = p.pts[k + 1]; if (a !== c && b !== d) out.push(`${m.id} L${li + 1} path ${pi}: diagonal segment`); }
          p.pts.forEach(([x, y]) => { if (x < 0 || y < 0 || x >= m.w || y >= m.h) out.push(`${m.id} L${li + 1} path ${pi}: out of bounds ${x},${y}`); });
          if (p.end !== 'core') {
            const next = m.layers[li + 1];
            if (!next) out.push(`${m.id} L${li + 1}: via with no layer below`);
            else { const q = next.paths[p.end.path], [ex, ey] = p.pts[p.pts.length - 1]; if (!q || q.pts[0][0] !== ex || q.pts[0][1] !== ey) out.push(`${m.id} L${li + 1} path ${pi}: via (${ex},${ey}) does not land on L${li + 2} path ${p.end.path} start`); }
          } else if (li !== m.layers.length - 1) out.push(`${m.id} L${li + 1}: core above the bottom layer`);
        });
        const L = buildLayer(Ld, li, m);
        (Ld.deps || []).forEach(([x, y]) => {
          for (const p of Ld.paths) for (let k = 0; k < p.pts.length - 1; k++) { const [a, b] = p.pts[k], [c, d] = p.pts[k + 1]; if (x >= Math.min(a, c) && x <= Math.max(a, c) && y >= Math.min(b, d) && y <= Math.max(b, d)) out.push(`${m.id} L${li + 1}: deposit on the road at ${x},${y}`); }
        });
        if (![...L.cells.values()].some((c) => c.kind === 'plat')) out.push(`${m.id} L${li + 1}: no platforms`);
      });
    }
    return out;
  };

  /* ---------- the game ---------- */
  class Game {
    constructor(map, meta) {
      this.map = map; this.meta = meta;
      this.W = map.w; this.H = map.h;
      this.layers = map.layers.map((L, i) => buildLayer(L, i, map));
      this.nL = this.layers.length;
      this.endless = !!map.endless;
      this.totalWaves = map.endless ? Infinity : map.waves;
      this.coins = map.coins + meta.startCoins;
      this.lives = 20 + meta.lives; this.maxLives = this.lives;
      this.wave = 0; this.waveT = 0; this.interval = map.interval || 24; this.started = false; this.clearedWave = 0;
      this.time = 0;
      this.energy = 2; this.energyMax = 5; this.energyT = 0; this.energyPeriod = 25;
      this.enemies = []; this.towers = []; this.shells = []; this.burns = []; this.strikes = [];
      this.spawnQ = []; this.waveLeft = {};
      this.byLayer = this.layers.map(() => []); this.alive = [];
      this.mined = LF.noRes();
      this.earned = LF.noRes();
      this.kills = {}; this.leaked = 0;
      this.sealed = {}; this.collapseT = 0;
      this.events = []; this.rng = LF.rng(1234567);
      this.nextId = 1; this.towerMap = new Map();
      this.over = false; this.won = false;
      this.auto = false; this.calm = 0; // auto early wave, and how long nothing has been left to fight
    }
    ev(o) { this.events.push(o); }

    /* ----- towers ----- */
    towerAt(li, x, y) { return this.towerMap.get(li + ':' + key(x, y)) || null; }
    cell(li, x, y) { return this.layers[li] ? this.layers[li].cells.get(key(x, y)) : null; }
    canBuild(type, li, x, y) {
      const c = this.cell(li, x, y);
      if (!c) return { ok: false, reason: 'Nothing to build on' };
      if (this.towerAt(li, x, y)) return { ok: false, reason: 'Already taken' };
      if (type === 'miner') { if (c.kind !== 'dep') return { ok: false, reason: 'Miners go on crystals' }; }
      else if (c.kind !== 'plat') return { ok: false, reason: c.kind === 'dep' ? 'Only Miners go on crystals' : 'You can only build beside the road' };
      if (!this.meta.towers.has(type)) return { ok: false, reason: 'Research it first', locked: true };
      if (type === 'drill' && li >= this.nL - 1) return { ok: false, reason: 'No layer below' };
      if (this.coins < T[type].cost) return { ok: false, reason: 'Not enough coins', coins: true };
      return { ok: true };
    }
    build(type, li, x, y) {
      const chk = this.canBuild(type, li, x, y);
      if (!chk.ok) return null;
      this.coins -= T[type].cost;
      const t = this.place(type, li, x, y, T[type].cost);
      this.ev({ e: 'build', t });
      return t;
    }
    place(type, li, x, y, spent) {
      const c = this.cell(li, x, y), L = this.layers[li];
      const t = { id: this.nextId++, type, layer: li, x, y, lv: 1, spent: spent || 0, cd: 0.3, aim: -Math.PI / 2, mode: 'first', kills: 0, dealt: 0, built: this.time, res: c && c.res, pulse: 0 };
      t.landing = L.arrivals.some((a) => Math.hypot(a.x - x, a.y - y) <= 1.5);
      this.refresh(t);
      this.towers.push(t);
      this.towerMap.set(li + ':' + key(x, y), t);
      return t;
    }
    stats(t, lv) {
      const D = T[t.type], m = this.meta; lv = lv || t.lv;
      const s = { air: !!D.air, ground: !!D.ground };
      const dmgMul = (1 + LF.LEVEL_DMG * (lv - 1)) * (1 + (m.dmg[t.type] || 0)) * (1 + 0.05 * (m.mastery[t.type] || 0)) * (1 + (t.landing ? m.landing : 0));
      s.dmg = (D.dmg || 0) * dmgMul;
      s.range = (D.range || 0) * (1 + 0.04 * (lv - 1)) * (1 + (m.range[t.type] || 0));
      s.rate = (D.rate || 0) * (1 + 0.05 * (lv - 1));
      if (t.type === 'frost') s.slow = Math.min(0.75, D.slow + 0.025 * (lv - 1) + m.slow);
      if (t.type === 'anchor') { s.hold = D.hold + 0.25 * (lv - 1) + m.hold; s.slow = D.slow; }
      if (D.chain) s.chain = D.chain + m.chain + Math.floor((lv - 1) / 4);
      if (D.splash) s.splash = D.splash * (1 + m.blastRadius) * (1 + 0.03 * (lv - 1));
      if (D.pierce) s.pierce = D.pierce + Math.floor((lv - 1) / 3);
      if (D.mine) s.mine = D.mine * (1 + 0.3 * (lv - 1)) * (1 + m.minerRate);
      return s;
    }
    refresh(t) { t.s = this.stats(t); }
    upgradeCost(t) { return t.lv >= LF.MAX_LEVEL ? null : LF.upgradeCost(t.type, t.lv); }
    upgrade(t) {
      const c = this.upgradeCost(t);
      if (c === null || this.coins < c) return false;
      this.coins -= c; t.spent += c; t.lv++; this.refresh(t);
      this.ev({ e: 'upgrade', t });
      return true;
    }
    sellValue(t, undo) { return undo ? t.spent : Math.floor(t.spent * 0.75); }
    sell(t, undo) {
      const v = this.sellValue(t, undo);
      this.coins += v;
      this.towers.splice(this.towers.indexOf(t), 1);
      this.towerMap.delete(t.layer + ':' + key(t.x, t.y));
      this.ev({ e: 'sell', t, v });
      return v;
    }

    /* ----- waves ----- */
    nextWaveGroups() { return this.wave < this.totalWaves ? LF.makeWave(this.map, this.wave + 1) : null; }
    startWave() {
      if (this.wave >= this.totalWaves || this.over) return false;
      this.wave++; this.started = true; this.waveT = this.interval;
      const w = this.wave, groups = LF.makeWave(this.map, w), spawns = this.layers[0].paths;
      let t = 0.4, idx = 0, total = 0;
      for (const g of groups) {
        for (let k = 0; k < g.n; k++) { this.spawnQ.push({ at: this.time + t, type: g.type, path: spawns[idx++ % spawns.length].i, wave: w }); t += g.gap; total++; }
        t += 1.0;
      }
      this.spawnQ.sort((a, b) => a.at - b.at);
      this.waveLeft[w] = total;
      this.ev({ e: 'wave', w, boss: LF.isBossWave(this.map, w) });
      return true;
    }
    earlyBonus() { return Math.round(Math.max(0, this.waveT) * (1 + this.wave * 0.12)); }
    callNext() {
      if (this.over || this.wave >= this.totalWaves) return -1;
      if (!this.started) { this.startWave(); return 0; }
      const bonus = this.earlyBonus();
      this.coins += bonus;
      this.startWave();
      return bonus;
    }
    spawn(q) { this.enemies.push(this.foe(q)); }
    foe(q) {
      const D = EN[q.type], p = this.layers[0].paths[q.path], s0 = p.segs[0];
      const hp = D.hp * LF.hpScale(q.wave) * LF.mapHp(this.map, q.wave);
      return {
        id: this.nextId++, type: q.type, layer: 0, path: q.path, d: 0, x: s0.x0, y: s0.y0, ang: s0.ang, fz: 0,
        hp, maxHp: hp, speed: D.speed * (1 + 0.004 * q.wave), bounty: D.bounty * (1 + 0.035 * (q.wave - 1)) * (1 + this.meta.bounty),
        air: !!D.air, armor: D.armor || 0, heal: !!D.heal, diver: !!D.diver, boss: !!D.boss, leak: D.leak, wave: q.wave, r: D.r,
        state: 'walk', slowF: 0, slowT: 0, frozenT: 0, anchorT: 0, heldT: 0, healCd: 1.5, dived: false, hitT: 0, dead: false,
      };
    }
    resolve(e) {
      const w = e.wave;
      this.waveLeft[w]--;
      if (this.waveLeft[w] === 0) this.waveClear(w);
    }
    waveClear(w) {
      this.clearedWave = Math.max(this.clearedWave, w);
      const bonus = Math.round((10 + 2 * w) * (1 + this.meta.waveBonus));
      this.coins += bonus;
      this.earned.jade += 4;
      if (this.nL >= 2) this.earned.cobalt += 3;
      if (this.nL >= 3) this.earned.amethyst += 2;
      this.ev({ e: 'clear', w, bonus });
    }
    /* The whole board, enemies and all, so Continue carries on from exactly this moment. (Shells in the air are the only thing left out.) */
    save() {
      return {
        id: this.map.id, at: Date.now(), wave: this.wave, started: this.started, waveT: this.waveT, time: this.time, cleared: this.clearedWave,
        coins: this.coins, lives: this.lives, maxLives: this.maxLives, energy: this.energy, energyT: this.energyT,
        towers: this.towers.map((t) => trim({ type: t.type, layer: t.layer, x: t.x, y: t.y, lv: t.lv, spent: t.spent, mode: t.mode, kills: t.kills, dealt: t.dealt, cd: t.cd, aim: t.aim })),
        enemies: this.enemies.filter((e) => !e.dead).map(trim), spawnQ: this.spawnQ.map(trim), strikes: this.strikes.map(trim),
        sealed: trim(this.sealed), collapseT: this.collapseT,
        mined: Object.assign({}, this.mined), earned: Object.assign({}, this.earned), kills: Object.assign({}, this.kills),
      };
    }
    static restore(map, meta, run) {
      const g = new Game(map, meta), extra = Math.max(0, g.maxLives - (run.maxLives || g.maxLives)); // Core shield bought since then still counts
      g.wave = run.wave || 0; g.coins = run.coins || 0; g.lives = Math.max(1, run.lives || 1) + extra; g.energy = run.energy || 0; g.energyT = run.energyT || 0;
      for (const s of run.towers) {
        // a map can change in an update: refund anything that no longer fits
        const c = g.cell(s.layer, s.x, s.y);
        if (!T[s.type] || !c || c.kind !== (s.type === 'miner' ? 'dep' : 'plat') || g.towerAt(s.layer, s.x, s.y)) { g.coins += s.spent || 0; continue; }
        const t = g.place(s.type, s.layer, s.x, s.y, s.spent); t.lv = s.lv || 1; t.mode = s.mode || 'first'; g.refresh(t);
        t.kills = s.kills || 0; t.dealt = s.dealt || 0; if (s.cd > 0) t.cd = s.cd; if (s.aim !== undefined) t.aim = s.aim;
      }
      g.mined = Object.assign(g.mined, run.mined); g.earned = Object.assign(g.earned, run.earned); g.kills = Object.assign({}, run.kills);
      g.clearedWave = run.cleared || 0;
      if (!run.enemies || !run.started) return g; // version 1.0.0 only kept the towers: that wave starts when you press Start
      const road = (li, pi) => !!(g.layers[li] && g.layers[li].paths[pi]), queue = run.spawnQ || [];
      const fits = run.enemies.every((e) => EN[e.type] && road(e.layer, e.path) && (e.state !== 'fall' || road(e.toLayer, e.toPath))) && queue.every((q) => EN[q.type] && road(0, q.path));
      if (!fits) { g.wave = Math.max(0, g.wave - 1); return g; } // the map changed in an update: play that wave again
      g.started = true; g.time = run.time || 0; g.waveT = run.waveT || 0; g.collapseT = run.collapseT || 0;
      g.enemies = run.enemies.map((e) => Object.assign(g.foe({ type: e.type, path: 0, wave: e.wave }), e, { id: g.nextId++ }));
      g.spawnQ = queue.map((q) => Object.assign({}, q)); g.strikes = (run.strikes || []).map((s) => Object.assign({}, s)); g.sealed = Object.assign({}, run.sealed);
      for (const q of [...g.enemies, ...g.spawnQ]) g.waveLeft[q.wave] = (g.waveLeft[q.wave] || 0) + 1;
      return g;
    }

    /* ----- abilities ----- */
    canCast(name) {
      const A = LF.ABILITIES[name];
      if (!this.meta.abilities.has(name)) return { ok: false, reason: 'Research it first' };
      if (this.energy < A.cost) return { ok: false, reason: 'Not enough energy' };
      return { ok: true };
    }
    cast(name, o) {
      if (!this.canCast(name).ok) return false;
      const A = LF.ABILITIES[name];
      if (name === 'strike') {
        const w = Math.max(1, this.wave), dmg = 60 * LF.hpScale(w) * LF.mapHp(this.map, w) * (1 + this.meta.strikeDmg);
        this.strikes.push({ x: o.x, y: o.y, layer: o.layer, t: 0.35, r: 1.5, dmg });
      } else if (name === 'freeze') {
        for (const e of this.enemies) if (!e.dead && e.layer === o.layer && e.state !== 'fall') e.frozenT = 3;
      } else if (name === 'seal') {
        if (!o.via) return false;
        this.sealed[o.via.key] = 6;
      } else if (name === 'collapse') {
        this.collapseT = 6;
      }
      this.energy -= A.cost;
      this.ev({ e: 'ability', name, o });
      return true;
    }

    /* ----- enemies ----- */
    speedOf(e) {
      if (e.frozenT > 0) return 0;
      let s = e.speed;
      if (e.slowT > 0) s *= 1 - e.slowF;
      if (e.anchorT > 0) s *= 0.8;
      return s;
    }
    holdAt(e, path) {
      const [ex, ey] = path.pts[path.pts.length - 1];
      const k = e.layer + ':' + key(ex, ey);
      if (this.sealed[k] > 0) return true;
      let hold = 0;
      for (const t of this.towers) {
        if (t.type !== 'anchor' || t.layer !== e.layer) continue;
        const dx = t.x - ex, dy = t.y - ey;
        if (dx * dx + dy * dy <= t.s.range * t.s.range) hold = Math.max(hold, t.s.hold * (e.boss ? 0.5 : 1));
      }
      return e.heldT < hold;
    }
    startFall(e, toLayer, toPath, toD, lx, ly, why) {
      e.state = 'fall'; e.fallT = 0; e.toLayer = toLayer; e.toPath = toPath; e.toD = toD;
      e.fx0 = e.x; e.fy0 = e.y; e.fx1 = lx; e.fy1 = ly; e.fz = 0;
      this.ev({ e: 'fall', x: e.x, y: e.y, layer: e.layer, to: toLayer, why, type: e.type });
    }
    dropVia(e, path) {
      const np = this.layers[e.layer + 1].paths[path.end.path], s0 = np.segs[0];
      this.startFall(e, e.layer + 1, np.i, 0, s0.x0, s0.y0, 'via');
    }
    dive(e) {
      if (e.layer >= this.nL - 1) { e.speed *= 1.4; this.ev({ e: 'dive', x: e.x, y: e.y, layer: e.layer, bottom: true }); return; }
      let best = null;
      for (const p of this.layers[e.layer + 1].paths) { const [d, dist2] = nearestOnPath(p, e.x, e.y); if (!best || dist2 < best.dist2) best = { p, d, dist2 }; }
      const pos = posAt(best.p, best.d);
      this.startFall(e, e.layer + 1, best.p.i, best.d, pos[0], pos[1], 'dive');
    }
    land(e) {
      e.layer = e.toLayer; e.path = e.toPath; e.d = e.toD; e.state = 'walk'; e.heldT = 0; e.fz = 0;
      const p = posAt(this.layers[e.layer].paths[e.path], e.d);
      e.x = p[0]; e.y = p[1]; e.ang = p[2];
      this.ev({ e: 'land', x: e.x, y: e.y, layer: e.layer, type: e.type });
      if (this.meta.fall > 0) this.hit(e, e.maxHp * this.meta.fall, null);
    }
    leak(e) {
      e.dead = true;
      this.lives = Math.max(0, this.lives - e.leak);
      this.leaked += e.leak;
      this.ev({ e: 'leak', n: e.leak, layer: e.layer, x: e.x, y: e.y, boss: e.boss });
      this.resolve(e);
      if (this.lives <= 0) this.finish(false);
    }
    hit(e, amt, t) {
      if (e.dead) return;
      let d = amt;
      if (e.armor && !(t && (T[t.type].pierceArmor || T[t.type].explosive))) d *= 1 - e.armor;
      if (e.air && this.meta.airDmg) d *= 1 + this.meta.airDmg;
      e.hp -= d; e.hitT = 0.1;
      if (t) t.dealt += d;
      if (e.hp <= 0) { this.kill(e, t); return; }
      if (e.diver && !e.dived && e.hp < e.maxHp * 0.5 && e.state === 'walk') { e.dived = true; this.dive(e); }
    }
    kill(e, t) {
      e.dead = true; e.hp = 0;
      const b = Math.max(1, Math.round(e.bounty));
      this.coins += b;
      if (t) { t.kills++; this.kills[t.type] = (this.kills[t.type] || 0) + 1; }
      this.ev({ e: 'kill', x: e.x, y: e.y, layer: e.layer, type: e.type, boss: e.boss, coins: b });
      this.resolve(e);
    }
    updateEnemies(dt) {
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (e.hitT > 0) e.hitT -= dt;
        if (e.state === 'fall') {
          e.fallT += dt;
          const f = Math.min(1, e.fallT / FALL_TIME);
          e.x = e.fx0 + (e.fx1 - e.fx0) * f; e.y = e.fy0 + (e.fy1 - e.fy0) * f; e.fz = f;
          if (f >= 1) this.land(e);
          continue;
        }
        if (e.frozenT > 0) e.frozenT -= dt;
        if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slowF = 0; }
        if (e.anchorT > 0) e.anchorT -= dt;
        if (e.heal) {
          e.healCd -= dt;
          if (e.healCd <= 0) {
            e.healCd = 2;
            let any = false;
            for (const o of this.byLayer[e.layer]) {
              if (o.dead || o.state === 'fall' || o.hp >= o.maxHp) continue;
              const dx = o.x - e.x, dy = o.y - e.y;
              if (dx * dx + dy * dy <= 1.6 * 1.6) { o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.08); any = true; }
            }
            if (any) this.ev({ e: 'heal', x: e.x, y: e.y, layer: e.layer });
          }
        }
        const path = this.layers[e.layer].paths[e.path];
        if (e.state === 'hold') {
          if (e.frozenT > 0) continue;
          e.heldT += dt;
          if (!this.holdAt(e, path)) this.dropVia(e, path);
          continue;
        }
        e.d += this.speedOf(e) * dt;
        if (e.d >= path.len) {
          e.d = path.len;
          const p = posAt(path, e.d); e.x = p[0]; e.y = p[1];
          if (path.end === 'core') { this.leak(e); continue; }
          if (this.holdAt(e, path)) { e.state = 'hold'; this.ev({ e: 'hold', x: e.x, y: e.y, layer: e.layer }); }
          else this.dropVia(e, path);
          continue;
        }
        const p = posAt(path, e.d); e.x = p[0]; e.y = p[1]; e.ang = p[2];
      }
    }

    /* ----- combat ----- */
    inRange(t, e, r2) { const dx = e.x - (t.x + 0.5), dy = e.y - (t.y + 0.5); return dx * dx + dy * dy <= r2; }
    findTarget(t, list) {
      const s = t.s, cx = t.x + 0.5, cy = t.y + 0.5, r2 = s.range * s.range;
      let best = null, bs = -Infinity;
      for (const e of list) {
        if (e.dead || e.state === 'fall') continue;
        if (e.air ? !s.air : !s.ground) continue;
        const dx = e.x - cx, dy = e.y - cy, d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const sc = t.mode === 'strong' ? e.hp : t.mode === 'close' ? -d2 : e.layer * 1000 + e.d;
        if (sc > bs) { bs = sc; best = e; }
      }
      return best;
    }
    listFor(li) { return this.collapseT > 0 ? this.alive : this.byLayer[li] || []; }
    updateTowers(dt) {
      for (const t of this.towers) {
        const s = t.s;
        if (t.type === 'miner') { this.mined[t.res] += s.mine * dt; continue; }
        t.cd -= dt;
        if (t.pulse > 0) t.pulse -= dt;
        if (t.type === 'frost' || t.type === 'anchor') {
          if (t.cd > 0) continue;
          t.cd = 0.25;
          const r2 = s.range * s.range;
          let any = false;
          for (const e of this.listFor(t.layer)) {
            if (e.dead || e.state === 'fall' || !this.inRange(t, e, r2)) continue;
            any = true;
            if (t.type === 'frost') { e.slowF = Math.max(e.slowF, s.slow); e.slowT = 0.45; } else e.anchorT = 0.45;
          }
          if (any && t.pulse <= 0) { t.pulse = 1.2; this.ev({ e: 'pulse', t }); }
          continue;
        }
        if (t.cd > 0) continue;
        const li = t.type === 'drill' ? t.layer + 1 : t.layer;
        if (li >= this.nL && this.collapseT <= 0) { t.cd = 0.5; continue; }
        const list = this.listFor(li);
        const tgt = this.findTarget(t, list);
        if (!tgt) { t.cd = 0.08; continue; }
        t.cd = 1 / s.rate;
        t.aim = Math.atan2(tgt.y - (t.y + 0.5), tgt.x - (t.x + 0.5));
        this.fire(t, s, tgt, list);
      }
    }
    fire(t, s, tgt, list) {
      const ox = t.x + 0.5, oy = t.y + 0.5, f = this.meta.forks;
      if (t.type === 'mortar') {
        const TT = 0.55;
        let tx = tgt.x, ty = tgt.y;
        if (tgt.state === 'walk') { const p = this.layers[tgt.layer].paths[tgt.path]; const q = posAt(p, Math.min(p.len, tgt.d + this.speedOf(tgt) * TT)); tx = q[0]; ty = q[1]; }
        this.shells.push({ x0: ox, y0: oy, x1: tx, y1: ty, layer: t.layer, tl: tgt.layer, t: 0, T: TT, dmg: s.dmg, r: s.splash, tower: t });
        this.ev({ e: 'shoot', t });
        return;
      }
      if (t.type === 'arc') {
        const pts = [[tgt.x, tgt.y]], hits = [tgt];
        let dmg = s.dmg, cur = tgt;
        this.hit(tgt, dmg, t);
        const pool = this.collapseT > 0 ? this.alive : this.byLayer[tgt.layer];
        for (let k = 0; k < s.chain; k++) {
          dmg *= 0.8;
          let nb = null, nd = 1.8 * 1.8;
          for (const e of pool) {
            if (e.dead || e.state === 'fall' || hits.includes(e)) continue;
            if (e.air ? !s.air : !s.ground) continue;
            const dx = e.x - cur.x, dy = e.y - cur.y, d2 = dx * dx + dy * dy;
            if (d2 < nd) { nd = d2; nb = e; }
          }
          if (!nb) break;
          hits.push(nb); pts.push([nb.x, nb.y]); this.hit(nb, dmg, t); cur = nb;
        }
        this.ev({ e: 'arc', t, layer: tgt.layer, pts });
        return;
      }
      if (t.type === 'drill') {
        const r2 = s.range * s.range, cand = [];
        for (const e of list) { if (!e.dead && e.state !== 'fall' && this.inRange(t, e, r2)) cand.push(e); }
        cand.sort((a, b) => (b.layer * 1000 + b.d) - (a.layer * 1000 + a.d));
        const hits = cand.slice(0, s.pierce);
        const pts = hits.map((e) => [e.x, e.y, e.layer]);
        hits.forEach((e, i) => this.hit(e, s.dmg * (i ? 0.8 : 1), t));
        this.ev({ e: 'drill', t, pts });
        return;
      }
      let dmg = s.dmg, crit = false;
      if (t.type === 'sniper' && f.sniperFork === 'crit' && this.rng() < 0.25) { dmg *= 3; crit = true; }
      const tx = tgt.x, ty = tgt.y, tl = tgt.layer;
      this.hit(tgt, dmg, t);
      if (t.type === 'sniper' && f.sniperFork === 'pierce') {
        let nb = null, nd = 1.4 * 1.4;
        for (const e of this.byLayer[tl]) { if (e.dead || e.state === 'fall' || e === tgt) continue; const d2 = (e.x - tx) ** 2 + (e.y - ty) ** 2; if (d2 < nd) { nd = d2; nb = e; } }
        if (nb) this.hit(nb, dmg * 0.6, t);
      }
      if (t.type === 'flak') {
        for (const e of this.byLayer[tl]) { if (e.dead || !e.air || e === tgt) continue; const d2 = (e.x - tx) ** 2 + (e.y - ty) ** 2; if (d2 < 0.7 * 0.7) this.hit(e, dmg * 0.45, t); }
      }
      this.ev({ e: 'shot', t, x0: ox, y0: oy, x1: tx, y1: ty, layer: t.layer, tl, crit });
    }
    splash(li, x, y, r, dmg, t, air) {
      const pool = this.collapseT > 0 ? this.alive : this.byLayer[li] || [];
      for (const e of pool) {
        if (e.dead || e.state === 'fall' || (e.air && !air)) continue;
        const d = Math.hypot(e.x - x, e.y - y);
        if (d <= r) this.hit(e, dmg * (d <= r * 0.5 ? 1 : 0.6), t);
      }
    }
    updateShells(dt) {
      for (let i = this.shells.length - 1; i >= 0; i--) {
        const s = this.shells[i];
        s.t += dt;
        if (s.t < s.T) continue;
        this.shells.splice(i, 1);
        this.splash(s.tl, s.x1, s.y1, s.r, s.dmg, s.tower, false);
        this.ev({ e: 'boom', x: s.x1, y: s.y1, layer: s.tl, r: s.r, kind: 'mortar' });
        const fork = this.meta.forks.mortarFork;
        if (fork === 'cluster') {
          for (let k = 0; k < 3; k++) {
            const a = k * 2.094 + s.t * 7, cx = s.x1 + Math.cos(a) * 0.65, cy = s.y1 + Math.sin(a) * 0.65;
            this.splash(s.tl, cx, cy, 0.55, s.dmg * 0.35, s.tower, false);
            this.ev({ e: 'boom', x: cx, y: cy, layer: s.tl, r: 0.55, kind: 'mini' });
          }
        } else if (fork === 'burn') {
          this.burns.push({ x: s.x1, y: s.y1, layer: s.tl, r: s.r * 0.8, t: 2.5, dps: s.dmg * 0.3, tower: s.tower });
        }
      }
      for (let i = this.burns.length - 1; i >= 0; i--) {
        const b = this.burns[i];
        b.t -= dt;
        if (b.t <= 0) { this.burns.splice(i, 1); continue; }
        for (const e of this.byLayer[b.layer] || []) { if (e.dead || e.air || e.state === 'fall') continue; if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 <= b.r * b.r) this.hit(e, b.dps * dt, b.tower); }
      }
      for (let i = this.strikes.length - 1; i >= 0; i--) {
        const s = this.strikes[i];
        s.t -= dt;
        if (s.t > 0) continue;
        this.strikes.splice(i, 1);
        for (const e of this.byLayer[s.layer] || []) { if (e.dead || e.state === 'fall') continue; const d = Math.hypot(e.x - s.x, e.y - s.y); if (d <= s.r) this.hit(e, s.dmg * (d < s.r * 0.5 ? 1 : 0.7), null); }
        this.ev({ e: 'boom', x: s.x, y: s.y, layer: s.layer, r: s.r, kind: 'strike' });
      }
    }

    /* ----- main step ----- */
    step(dt) {
      if (this.over || !this.started) return; // nothing runs until Start: no free crystals or energy for waiting
      this.time += dt;
      if (this.energy < this.energyMax) {
        this.energyT += dt * (1 + this.meta.energyRegen);
        if (this.energyT >= this.energyPeriod) { this.energyT -= this.energyPeriod; this.energy++; this.ev({ e: 'energy' }); }
      } else this.energyT = 0;
      if (this.wave < this.totalWaves) { this.waveT -= dt; if (this.waveT <= 0) this.startWave(); }
      while (this.spawnQ.length && this.spawnQ[0].at <= this.time) this.spawn(this.spawnQ.shift());
      for (const k in this.sealed) { this.sealed[k] -= dt; if (this.sealed[k] <= 0) delete this.sealed[k]; }
      if (this.collapseT > 0) this.collapseT -= dt;
      // per-layer lists
      for (const a of this.byLayer) a.length = 0;
      this.alive.length = 0;
      for (const e of this.enemies) if (!e.dead && e.state !== 'fall') { this.byLayer[e.layer].push(e); this.alive.push(e); }
      this.updateEnemies(dt);
      if (this.over) return;
      this.updateTowers(dt);
      this.updateShells(dt);
      let j = 0;
      for (let i = 0; i < this.enemies.length; i++) { const e = this.enemies[i]; if (!e.dead) this.enemies[j++] = e; }
      this.enemies.length = j;
      if (!this.endless && this.wave >= this.totalWaves && !this.spawnQ.length && !this.enemies.length && !this.over) this.finish(true);
      // Auto early wave: everything is dead, so call the next one. Half a second first, so you hear this one end.
      if (this.auto && !this.over && this.wave < this.totalWaves && !this.spawnQ.length && !this.enemies.length) {
        this.calm += dt;
        if (this.calm >= 0.5) { this.ev({ e: 'auto', bonus: this.earlyBonus() }); this.callNext(); }
      } else this.calm = 0;
    }
    finish(won) {
      if (this.over) return;
      this.over = true; this.won = won;
      this.ev({ e: 'end', won });
    }
    countOn(li) { let n = 0; for (const e of this.enemies) if (!e.dead && e.layer === li && e.state !== 'fall') n++; return n; }
    incoming(li) { let n = 0; for (const e of this.enemies) if (!e.dead && e.state === 'fall' && e.toLayer === li) n++; return n; }
  }
  LF.Game = Game;
})(window.LF);
