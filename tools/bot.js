/* Layerfall balance bot. Plays levels headless.
   run(level, research, opts)  one level with a given research table (for sweeps; the save is put back afterwards)
   career(opts)                a new player from nothing: plays in order, buys research with what it really earned, retries when it loses */
window.LFBot = (function () {
  // worth per bit of road covered, set so the bot ranks towers the way measured damage per coin does
  const VALUE = { pulse: 19.8, sniper: 17, mortar: 30, arc: 84, flak: 40, drill: 125, frost: 22, anchor: 14 };
  const SKILL = {
    good: { every: 0.5, noise: 0, spare: 0 }, // places well, spends at once
    casual: { every: 5, noise: 0.6, spare: 0.1 }, // so-so spots, slow to spend, keeps some coins unspent. Never uses abilities.
    novice: { every: 12, noise: 0.85, spare: 0.35 }, // first tower defence ever: poor spots, very slow to spend
  };
  /* the road in half tiles: a tower is worth as much as it covers. air: the way flyers go where they leave the road */
  function samples(L, air) {
    const pts = [];
    for (const q of L.paths) {
      const p = air ? q.air : q;
      for (let d = 0.25; d < p.len; d += 0.5) pts.push(LF.posAt(p, d));
      if (p.via && p.via.gate) for (let d = 0.25; d < 2; d += 0.25) pts.push(LF.posAt(p, p.len - d)); // they line up at a shaft that shuts
    }
    return pts;
  }
  function play(map, meta, o) {
    const sk = SKILL[o.skill || 'good'], rnd = LF.rng(o.seed || 1), fuzz = () => 1 - sk.noise + sk.noise * rnd();
    const g = new LF.Game(map, meta), S = g.layers.map((L) => samples(L)), sky = map.sky ? g.layers.map((L) => samples(L, true)) : S;
    const hasAir = !!(map.pool.flyer || map.pool.carrier), types = [...meta.towers].filter((t) => t !== 'miner');
    const cov = (li, x, y, r, P = S) => { let n = 0; for (const [px, py] of P[li] || []) if ((px - x - 0.5) ** 2 + (py - y - 0.5) ** 2 <= r * r) n++; return n; };
    const nearVia = (li, x, y, r) => g.layers[li].vias.some((v) => (v.x - x) ** 2 + (v.y - y) ** 2 <= r * r);
    // build where the trouble is: the top layer first, a lower layer once enemies keep landing on it
    const heat = g.layers.map(() => 0), need = (li) => (li === 0 ? 1 : 0.3 + Math.min(0.9, heat[li] / 6));
    const spot = {}; // each tile's fuzz stays the same through a level: a casual player likes the spots they like
    const taste = (li, x, y) => (spot[li + ',' + x + ',' + y] = spot[li + ',' + x + ',' + y] || fuzz());
    function score(type, li, x, y, lv) {
      const st = g.stats({ type, lv, landing: false }, lv), one = LF.TOWERS[type], mul = one.dmg ? ((1 + LF.LEVEL_DMG * (lv - 1)) * st.rate) / one.rate : 1;
      if (type === 'drill') return li >= g.nL - 1 ? 0 : cov(li + 1, x, y, st.range) * VALUE.drill * mul * need(li + 1);
      if (type === 'anchor') return nearVia(li, x, y, st.range) ? 60 : 0;
      if (type === 'flak' && !hasAir) return 0;
      return cov(li, x, y, st.range, type === 'flak' ? sky : S) * VALUE[type] * mul * need(li) * (type === 'flak' ? 0.5 : 1);
    }
    function decide() {
      for (let guard = 0; guard < 20; guard++) {
        let best = null;
        const purse = g.coins * (1 - (g.wave > 3 ? sk.spare : 0)), miners = g.towers.filter((t) => t.type === 'miner').length;
        if (g.wave >= 2 && o.miners !== false && miners < g.nL) {
          // like a player: one miner per layer, top layer first, saving up for each, but not while enemies are pouring through
          let dep = null;
          for (let li = 0; li < g.nL && !dep; li++) {
            if (g.towers.some((t) => t.type === 'miner' && t.layer === li)) continue;
            for (const c of g.layers[li].cells.values()) if (c.kind === 'dep') { dep = { li, x: c.x, y: c.y }; break; }
          }
          if (dep && g.wave >= 2 + dep.li * 3 && heat[g.nL - 1] < 1) { if (g.coins >= LF.TOWERS.miner.cost) { g.build('miner', dep.li, dep.x, dep.y); continue; } break; }
        }
        const counts = {}; g.towers.forEach((t) => (counts[t.type] = (counts[t.type] || 0) + 1));
        for (const type of types) {
          if ((type === 'frost' && (counts.frost || 0) >= g.nL * 2) || (type === 'anchor' && (counts.anchor || 0) >= g.layers.reduce((a, L) => a + L.vias.length, 0)) || (type === 'flak' && (counts.flak || 0) >= 3)) continue;
          const cost = LF.TOWERS[type].cost;
          for (let li = 0; li < g.nL; li++) for (const c of g.layers[li].cells.values()) {
            if (c.kind !== 'plat' || g.towerAt(li, c.x, c.y)) continue;
            const v = (score(type, li, c.x, c.y, 1) / cost) * taste(li, c.x, c.y);
            if (!best || v > best.v) best = { build: 1, type, li, x: c.x, y: c.y, v, cost };
          }
        }
        for (const t of g.towers) {
          if (t.type === 'miner' || t.lv >= LF.MAX_LEVEL) continue;
          const cost = LF.upgradeCost(t.type, t.lv), v = ((score(t.type, t.layer, t.x, t.y, t.lv + 1) - score(t.type, t.layer, t.x, t.y, t.lv)) / cost) * 1.1 * fuzz();
          if (!best || v > best.v) best = { t, v, cost };
        }
        if (!best || best.v <= 0 || purse < best.cost) break;
        if (best.build) g.build(best.type, best.li, best.x, best.y); else g.upgrade(best.t);
      }
    }
    let steps = 0, next = 0;
    decide(); g.callNext();
    while (!g.over && steps < 60 * 60 * 40) {
      if (g.time >= next) { decide(); next = g.time + sk.every; }
      g.step(1 / 60); steps++;
      for (const v of g.events) if (v.e === 'land') heat[v.layer]++;
      g.events.length = 0;
      if (steps % 60 === 0) for (let li = 0; li < g.nL; li++) heat[li] *= 0.975; // forgets over about 40 s
    }
    return g;
  }
  const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]));
  const board = (g) => g.layers.map((L, li) => Object.entries(g.towers.filter((t) => t.layer === li).reduce((a, t) => { (a[t.type] = a[t.type] || []).push(t.lv); return a; }, {})).map(([k, v]) => k + ' ' + v.sort((a, b) => b - a).join(',')).join(' | '));
  const report = (g) => ({ level: g.map.id, won: g.won, wave: g.wave, lives: g.lives, of: g.maxLives, towers: g.towers.length, coins: Math.round(g.coins), mined: round(g.mined), cleared: g.clearedWave, minutes: +(g.time / 60).toFixed(1), board: board(g) });

  function run(levelId, research, o) {
    o = o || {};
    const keep = LF.Save.data, m = LF.mapById(levelId);
    LF.Save.data = Object.assign(JSON.parse(JSON.stringify(keep)), { research: research || {}, forks: o.forks || {}, kills: {} });
    const meta = LF.computeMeta();
    LF.Save.data = keep;
    return report(play(Object.assign({}, m, { hp: m.hp * (o.hpMul || 1), coins: m.coins + (o.coinAdd || 0) }), meta, o));
  }

  function shop(how, rnd) {
    for (let guard = 0; guard < 400; guard++) {
      const open = LF.RESEARCH.filter((n) => LF.nodeLevel(n.id) < n.max && LF.bandOpen(n.band) && LF.nodeReachable(n)).map((n) => ({ n, c: LF.researchCost(n, LF.nodeLevel(n.id)) }));
      const can = open.filter((q) => LF.Save.data.res[q.c.res] >= q.c.n);
      if (!can.length) return;
      if (how === 'random') { LF.buyResearch(can[Math.floor(rnd() * can.length)].n.id); continue; }
      const tip = LF.suggestResearch(); // sensible = follows the game's own advice
      if (!tip || !tip.ok) return;
      LF.buyResearch(tip.n.id);
    }
  }
  function career(o) {
    o = Object.assign({ skill: 'good', shop: 'sensible', seed: 1, tries: 10 }, o);
    const keep = LF.Save.data, save = LF.Save.save;
    LF.Save.save = () => {}; LF.Save.reset();
    const rnd = LF.rng(o.seed * 7919), log = [];
    let seed = o.seed * 1000;
    for (const m of [...LF.CAMPAIGN, ...(o.endless ? [LF.mapById('E')] : [])]) {
      let t = 0, r;
      const waves = [];
      do {
        t++;
        const g = play(m, LF.computeMeta(), { skill: o.skill, seed: ++seed });
        r = report(g);
        waves.push(r.wave); r.got = LF.bankRun(g, true).got;
        shop(o.shop, rnd);
      } while (!r.won && !m.endless && t < o.tries);
      log.push({ level: m.id, waves, board: r.board, tries: t, won: r.won, lives: r.lives, of: r.of, cleared: r.cleared, minutes: r.minutes, got: r.got, left: Object.assign({}, LF.Save.data.res) });
      if (!r.won && !m.endless) break;
    }
    const research = Object.assign({}, LF.Save.data.research);
    LF.Save.data = keep; LF.Save.save = save;
    return { log, research };
  }
  return { run, career, play, report, shop };
})();
