/* Layerfall - save data, research rules and meta (research -> in-game modifiers). */
(function (LF) {
  'use strict';
  const KEY = 'layerfall.v1';
  // runs: one saved run per level, saved at the start of each wave and whenever you leave or switch apps. lastRun: the one "Continue" opens.
  const defaults = () => ({
    v: 1, res: LF.noRes(), research: {}, forks: {}, levels: {}, endlessBest: 0,
    kills: {}, settings: { sound: true, shake: true, speed: 1, auto: false }, hints: {}, runs: {}, lastRun: null, played: 0,
  });
  const obj = (o) => (o && typeof o === 'object' ? o : {});
  const Save = (LF.Save = {
    data: defaults(),
    load() {
      let s = null;
      try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
      const d = defaults();
      if (s && typeof s === 'object') {
        for (const k in d) {
          if (s[k] === undefined || s[k] === null) continue;
          d[k] = d[k] && typeof d[k] === 'object' ? Object.assign(d[k], obj(s[k])) : s[k];
        }
        for (const id in d.runs) if (!LF.mapById(id) || !Array.isArray(obj(d.runs[id]).towers)) delete d.runs[id];
        if (!d.runs[d.lastRun]) d.lastRun = newestRun(d.runs);
        for (const n of LF.RESEARCH) if (n.kind === 'fork' && d.research[n.id] > 0 && !n.options.some((o) => o.id === d.forks[n.id])) d.forks[n.id] = n.options[0].id; // a choice that got lost
      }
      this.data = d;
      return d;
    },
    save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* storage full or blocked */ } },
    reset() { this.data = defaults(); this.save(); },
  });
  function newestRun(runs) { const ids = Object.keys(runs).sort((a, b) => (runs[b].at || 0) - (runs[a].at || 0)); return ids[0] || null; }

  /* ---------- levels ---------- */
  LF.cleared = (id) => !!(Save.data.levels[id] && Save.data.levels[id].stars > 0);
  LF.levelUnlocked = function (map) {
    if (map.endless) return LF.cleared('1.4');
    const i = LF.CAMPAIGN.indexOf(map);
    return i === 0 || LF.cleared(LF.CAMPAIGN[i - 1].id);
  };
  LF.starsFor = (game) => (!game.won ? 0 : game.lives >= game.maxLives - 2 ? 3 : game.lives >= game.maxLives / 2 ? 2 : 1);

  /* ---------- research ---------- */
  LF.nodeLevel = (id) => Save.data.research[id] || 0;
  LF.bandOpen = (b) => { const B = LF.BANDS[b - 1]; return !!B && !B.locked && (!B.opens || LF.cleared(B.opens)); };
  LF.nodeReachable = (n) => n.parents.length === 0 || n.parents.some((p) => LF.nodeLevel(p) > 0);
  LF.nodeState = function (n) {
    const lv = LF.nodeLevel(n.id);
    if (lv >= n.max) return 'max';
    if (!LF.bandOpen(n.band)) return 'locked';
    if (!LF.nodeReachable(n)) return lv > 0 ? 'done' : 'locked';
    const c = LF.researchCost(n, lv);
    if (lv > 0) return Save.data.res[c.res] >= c.n ? 'done+' : 'done';
    return Save.data.res[c.res] >= c.n ? 'avail' : 'reach';
  };
  LF.whyLocked = function (n) {
    if (!LF.bandOpen(n.band)) return LF.BANDS[n.band - 1].label;
    if (!LF.nodeReachable(n)) { const ps = n.parents.map((p) => LF.research(p).name); return 'Research ' + ps.join(' or ') + ' first'; }
    return '';
  };
  /* The best next buy: new towers first, then damage for the towers you own. ok is false when it's worth saving up for. */
  LF.suggestResearch = function () {
    let save = null;
    for (const res of LF.RES_KEYS) {
      let best = null;
      for (const n of LF.RESEARCH) {
        const lv = LF.nodeLevel(n.id);
        if (lv >= n.max || !LF.bandOpen(n.band) || !LF.nodeReachable(n)) continue;
        const c = LF.researchCost(n, lv);
        let v = (LF.WORTH[n.id] || 1) / c.n;
        // a cheap step can be worth it for the tower it leads to
        if (!lv) for (const k of LF.RESEARCH) if (k.kind === 'unlock' && k.parents.includes(n.id) && LF.bandOpen(k.band) && !LF.nodeReachable(k)) v = Math.max(v, (0.9 * LF.WORTH[k.id]) / k.cost);
        if (c.res === res && (!best || v > best.v)) best = { n, v, cost: c.n, res, have: Save.data.res[res] };
      }
      if (best && best.have >= best.cost) return Object.assign(best, { ok: true });
      if (best && best.have > 0 && (!save || best.have / best.cost > save.have / save.cost)) save = best;
    }
    return save && Object.assign(save, { ok: false });
  };
  LF.buyResearch = function (id) {
    const n = LF.research(id), lv = LF.nodeLevel(id);
    if (lv >= n.max || !LF.bandOpen(n.band) || !LF.nodeReachable(n)) return false;
    const c = LF.researchCost(n, lv);
    if (Save.data.res[c.res] < c.n) return false;
    Save.data.res[c.res] -= c.n;
    Save.data.research[id] = lv + 1;
    if (n.kind === 'fork' && !Save.data.forks[id]) Save.data.forks[id] = n.options[0].id;
    Save.save();
    return true;
  };
  LF.setFork = function (id, opt) { if (LF.nodeLevel(id) > 0) { Save.data.forks[id] = opt; Save.save(); return true; } return false; };
  LF.researchedCount = () => LF.RESEARCH.filter((n) => LF.nodeLevel(n.id) > 0).length;
  LF.researchReady = () => LF.RESEARCH.filter((n) => { const s = LF.nodeState(n); return s === 'avail' || s === 'done+'; }).length;

  /* ---------- meta: what research does in a level ---------- */
  LF.computeMeta = function () {
    const lv = (id) => LF.nodeLevel(id);
    const per = (id) => LF.research(id).per * lv(id);
    const m = {
      startCoins: per('coins'), bounty: per('bounty') / 100, minerRate: per('minerSpeed') / 100, waveBonus: per('waveBonus') / 100, lives: per('shield'),
      dmg: { pulse: per('pulseDmg') / 100, sniper: per('sniperDmg') / 100, mortar: per('mortarDmg') / 100, drill: per('drillDmg') / 100, arc: per('arcDmg') / 100, flak: per('flakDmg') / 100 },
      range: { pulse: per('gunRange') / 100, sniper: per('gunRange') / 100, flak: per('flakRange') / 100 },
      blastRadius: per('blastRadius') / 100, slow: per('frostPower') / 100, chain: per('arcJumps'), hold: per('anchorHold'),
      fall: per('fallDmg') / 100, landing: per('landing') / 100, energyRegen: per('energy') / 100, strikeDmg: per('strikeDmg') / 100, airDmg: per('tracking') / 100,
      towers: new Set(['pulse', 'miner']), abilities: new Set(['strike']), forks: {}, mastery: {},
    };
    for (const n of LF.RESEARCH) {
      if (n.kind === 'unlock' && lv(n.id) > 0) { const [k, v] = n.unlock.split(':'); (k === 'tower' ? m.towers : m.abilities).add(v); }
      if (n.kind === 'fork' && lv(n.id) > 0) m.forks[n.id] = Save.data.forks[n.id] || n.options[0].id;
    }
    for (const t in LF.TOWERS) m.mastery[t] = LF.masteryTier(Save.data.kills[t]);
    return m;
  };
  LF.emptyMeta = function () {
    return { startCoins: 0, bounty: 0, minerRate: 0, waveBonus: 0, lives: 0, dmg: {}, range: {}, blastRadius: 0, slow: 0, chain: 0, hold: 0, fall: 0, landing: 0, energyRegen: 0, strikeDmg: 0, airDmg: 0, towers: new Set(Object.keys(LF.TOWERS)), abilities: new Set(LF.ABILITY_ORDER), forks: {}, mastery: {} };
  };

  /* ---------- saved runs ---------- */
  LF.savedRun = (id) => Save.data.runs[id] || null;
  LF.runWave = (run) => (run.enemies ? Math.max(1, run.wave) : run.wave + 1); // 1.0.0 saved the waves already done
  LF.keepRun = function (game, run) {
    if (!game.wave && !game.towers.length) return; // nothing to come back to
    const d = Save.data;
    d.runs[game.map.id] = run || game.save(); d.lastRun = game.map.id;
    Save.save();
  };
  function addLoot(loot) {
    const d = Save.data, got = LF.noRes();
    for (const r in got) { got[r] = Math.floor((obj(loot.mined)[r] || 0) + (obj(loot.earned)[r] || 0)); d.res[r] += got[r]; }
    for (const t in obj(loot.kills)) d.kills[t] = (d.kills[t] || 0) + loot.kills[t];
    if (loot.id === 'E') d.endlessBest = Math.max(d.endlessBest, loot.cleared || 0);
    return got;
  }
  /* A saved run can still hold crystals nobody was paid for (the app was closed mid-level). Pay them out before dropping it. */
  LF.dropRun = function (id) {
    const d = Save.data, s = d.runs[id];
    if (!s) return;
    addLoot(s);
    delete d.runs[id];
    if (d.lastRun === id) d.lastRun = newestRun(d.runs);
    Save.save();
  };

  /* ---------- run results ---------- */
  LF.bankRun = function (game, finished) {
    const d = Save.data, id = game.map.id;
    const got = addLoot({ id, mined: game.mined, earned: game.earned, kills: game.kills, cleared: game.clearedWave });
    let firstClear = false, stars = 0;
    if (finished && game.won && !game.endless) {
      stars = LF.starsFor(game);
      const prev = d.levels[id];
      if (!prev || !prev.stars) { firstClear = true; for (const r in game.map.reward) { got[r] += game.map.reward[r]; d.res[r] += game.map.reward[r]; } }
      d.levels[id] = { stars: Math.max(stars, (prev && prev.stars) || 0), best: Math.max(game.lives, (prev && prev.best) || 0) };
    }
    delete d.runs[id];
    if (d.lastRun === id) d.lastRun = newestRun(d.runs);
    d.played++;
    Save.save();
    return { got, firstClear, stars };
  };
  /* Leave a level: pay out what was mined and keep the board exactly as it is, minus what was just paid. */
  LF.leaveRun = function (game) {
    const run = game.save(), { got } = LF.bankRun(game, false);
    run.mined = LF.noRes(); run.earned = LF.noRes(); run.kills = {};
    for (const r in got) run.mined[r] = game.mined[r] + game.earned[r] - got[r]; // the part of a crystal still in the cart
    LF.keepRun(game, run);
  };
})(window.LF);
