/* Layerfall - game data: towers, enemies, abilities, maps, waves, research. */
window.LF = window.LF || {};
(function (LF) {
  'use strict';
  LF.VERSION = '1.3.0';
  LF.LAYER_COLORS = ['#f2dfb4', '#3ed3e2', '#b67dff', '#ff7aa8'];
  LF.LAYER_TINTS = ['#7f93c4', '#2fd3e6', '#a86bff', '#ff6a9e']; // a little of this goes into each layer's stone
  LF.layerNames = (n) => (n === 1 ? ['Top'] : n === 2 ? ['Top', 'Bottom'] : ['Top', 'Middle', 'Bottom']);
  LF.RES = {
    jade: { name: 'Jade', color: '#58d860' },
    cobalt: { name: 'Cobalt', color: '#4f86ff' },
    amethyst: { name: 'Amethyst', color: '#b35cff' },
  };
  LF.RES_KEYS = Object.keys(LF.RES); // in layer order: jade on layer 1, cobalt on 2, amethyst on 3
  LF.noRes = () => ({ jade: 0, cobalt: 0, amethyst: 0 });

  /* ---------- towers ---------- */
  LF.TOWERS = {
    pulse: { name: 'Pulse', glyph: 'basic', color: '#a4e02a', cost: 40, range: 2.6, rate: 2.2, dmg: 9, air: true, ground: true, rotate: true, desc: 'Quick single shots. Hits air and ground.' },
    sniper: { name: 'Sniper', glyph: 'sniper', color: '#2f7dff', cost: 90, range: 5.0, rate: 0.55, dmg: 62, air: true, ground: true, rotate: true, pierceArmor: true, desc: 'Long range, heavy hits. Ignores armour.' },
    mortar: { name: 'Mortar', glyph: 'cannon', color: '#ff6a1f', cost: 110, range: 3.4, rate: 0.7, dmg: 38, splash: 1.2, air: false, ground: true, rotate: true, explosive: true, desc: 'Explosive shells hit groups. Ground only.' },
    frost: { name: 'Frost', glyph: 'freezing', color: '#58d4ff', cost: 80, range: 2.2, slow: 0.35, air: true, ground: true, support: true, desc: 'Slows everything in range.' },
    arc: { name: 'Arc', glyph: 'tesla', color: '#8f5bff', cost: 140, range: 2.5, rate: 1.0, dmg: 26, chain: 3, air: true, ground: true, desc: 'Lightning that jumps between enemies.' },
    flak: { name: 'Flak', glyph: 'antiair', color: '#ff3d8b', cost: 80, range: 3.6, rate: 2.0, dmg: 36, air: true, ground: false, rotate: true, desc: 'Shreds flyers. Air only.' },
    drill: { name: 'Drill', glyph: 'drill', color: '#ffae1a', cost: 140, range: 2.0, rate: 0.9, dmg: 54, pierce: 3, below: true, air: true, ground: true, desc: 'Fires down through the floor at the layer below.' },
    anchor: { name: 'Anchor', glyph: 'anchor', color: '#12b8a0', cost: 120, range: 1.9, hold: 2.0, slow: 0.2, support: true, desc: 'Holds enemies at a shaft for a while before they drop.' },
    miner: { name: 'Miner', glyph: 'miner', color: '#ffc52e', cost: 70, mine: 1 / 3, support: true, desc: 'Mines crystals for research. Build it on crystals.' },
  };
  LF.TOWER_ORDER = ['pulse', 'sniper', 'mortar', 'frost', 'arc', 'flak', 'drill', 'anchor', 'miner'];
  LF.MAX_LEVEL = 10;
  LF.LEVEL_DMG = 0.35; // extra damage per tower level
  LF.upgradeCost = (type, lv) => Math.round(LF.TOWERS[type].cost * 0.5 * Math.pow(1.3, lv - 1));

  /* ---------- enemies ---------- */
  LF.ENEMIES = {
    regular: { name: 'Regular', shape: 'square', color: '#ff4263', hp: 30, speed: 1.0, bounty: 3, r: 0.27, leak: 1, gap: 0.6, weight: 1 },
    fast: { name: 'Fast', shape: 'tri', color: '#ffc61a', hp: 18, speed: 1.75, bounty: 3, r: 0.25, leak: 1, gap: 0.42, weight: 1 },
    tank: { name: 'Tank', shape: 'hex', color: '#e8262f', hp: 110, speed: 0.62, bounty: 8, r: 0.34, leak: 2, gap: 1.0, weight: 2.6 },
    flyer: { name: 'Flyer', shape: 'wings', color: '#3f6dff', hp: 26, speed: 1.3, bounty: 4, r: 0.3, leak: 1, gap: 0.6, weight: 1, air: true },
    armored: { name: 'Armored', shape: 'pent', color: '#9fabc2', hp: 60, speed: 0.8, bounty: 6, r: 0.32, leak: 1, gap: 0.8, weight: 1.7, armor: 0.5 },
    healer: { name: 'Healer', shape: 'cross', color: '#2fd45c', hp: 45, speed: 0.9, bounty: 6, r: 0.29, leak: 1, gap: 0.9, weight: 2, heal: true },
    diver: { name: 'Diver', shape: 'drop', color: '#ff2fae', hp: 40, speed: 1.1, bounty: 5, r: 0.3, leak: 1, gap: 0.65, weight: 1.3, diver: true },
    boss: { name: 'Boss', shape: 'boss', color: '#ff1f48', hp: 900, speed: 0.42, bounty: 60, r: 0.5, leak: 5, gap: 0, weight: 0, boss: true },
  };
  LF.ENEMY_TIPS = {
    regular: 'Plain and steady.',
    fast: 'Quick but fragile.',
    tank: 'Slow and very tough. Costs 2 lives.',
    flyer: 'Flies. Only Pulse, Sniper, Arc, Flak and Drill can hit it.',
    armored: 'Takes half damage, except from Sniper and Mortar.',
    healer: 'Heals enemies around it.',
    diver: 'At half health it digs down to the layer below.',
    boss: 'Huge. Costs 5 lives if it gets through.',
  };

  /* ---------- abilities ---------- */
  LF.ABILITIES = {
    strike: { name: 'Strike', cost: 2, color: '#ff8a3d', target: 'point', desc: 'Blast an area on this layer.' },
    freeze: { name: 'Freeze', cost: 2, color: '#3fc8f2', target: 'layer', desc: 'Freeze every enemy on this layer for 3 s.' },
    seal: { name: 'Seal', cost: 1, color: '#2fa3c4', target: 'via', desc: 'Close a shaft for 6 s. Enemies wait on top.' },
    collapse: { name: 'Collapse', cost: 4, color: '#b67dff', target: 'none', desc: 'For 6 s every tower hits every layer.' },
  };
  LF.ABILITY_ORDER = ['strike', 'freeze', 'seal', 'collapse'];

  /* ---------- maps (11 x 13 grid; x 0-10, y 0-12) ---------- */
  const V = (path) => ({ path });
  LF.MAPS = [
    {
      id: '1.1', name: 'First Light', stage: 1, waves: 15, coins: 120, hp: 1.45, reward: { jade: 80 },
      pool: { regular: 1, fast: 4 },
      layers: [
        { paths: [{ pts: [[0, 1], [8, 1], [8, 4], [2, 4], [2, 7], [8, 7], [8, 10], [3, 10]], end: 'core' }], deps: [[10, 2, 'jade'], [0, 9, 'jade']] },
      ],
    },
    {
      id: '1.2', name: 'Drop', stage: 1, waves: 20, coins: 150, hp: 1.45, reward: { jade: 90, cobalt: 30 },
      pool: { regular: 1, fast: 3, flyer: 9 },
      layers: [
        { paths: [{ pts: [[0, 2], [7, 2], [7, 6], [2, 6], [2, 10], [6, 10]], end: V(0) }], deps: [[10, 0, 'jade'], [0, 12, 'jade']] },
        { paths: [{ pts: [[6, 10], [9, 10], [9, 2], [1, 2], [1, 7], [5, 7]], end: 'core' }], deps: [[5, 4, 'cobalt'], [3, 11, 'cobalt']] },
      ],
    },
    {
      id: '1.3', name: 'Crossfall', stage: 1, waves: 20, coins: 160, hp: 1.7, reward: { jade: 100, cobalt: 40 },
      pool: { regular: 1, fast: 3, flyer: 5, tank: 10 },
      layers: [
        { paths: [{ pts: [[5, 0], [5, 3], [1, 3], [1, 9], [9, 9], [9, 5], [6, 5]], end: V(0) }], deps: [[10, 12, 'jade'], [3, 6, 'jade']] },
        { paths: [{ pts: [[6, 5], [6, 11], [1, 11], [1, 1], [9, 1], [9, 8]], end: 'core' }], deps: [[3, 5, 'cobalt'], [8, 10, 'cobalt']] },
      ],
    },
    {
      id: '1.4', name: 'Sieve', stage: 1, waves: 20, coins: 180, hp: 1.5, reward: { jade: 120, cobalt: 60 }, boss: [20],
      pool: { regular: 1, fast: 2, flyer: 5, tank: 7, healer: 12 },
      layers: [
        { paths: [{ pts: [[0, 1], [4, 1], [4, 4], [1, 4], [1, 8], [5, 8]], end: V(0) }, { pts: [[10, 1], [6, 1], [6, 4], [9, 4], [9, 8], [5, 8]], end: V(0) }], deps: [[5, 6, 'jade'], [5, 11, 'jade']] },
        { paths: [{ pts: [[5, 8], [5, 11], [9, 11], [9, 2], [1, 2], [1, 6], [6, 6]], end: 'core' }], deps: [[3, 4, 'cobalt'], [7, 8, 'cobalt']] },
      ],
    },
    {
      id: '2.1', name: 'Cache', stage: 2, waves: 20, coins: 200, hp: 1.85, reward: { cobalt: 80, amethyst: 30 },
      pool: { regular: 1, fast: 2, flyer: 4, tank: 5, armored: 8, healer: 11 },
      layers: [
        { paths: [{ pts: [[0, 1], [9, 1], [9, 5], [2, 5], [2, 9], [6, 9]], end: V(0) }], deps: [[5, 3, 'jade'], [8, 11, 'jade']] },
        { paths: [{ pts: [[6, 9], [9, 9], [9, 11], [1, 11], [1, 3], [6, 3]], end: V(0) }], deps: [[4, 7, 'cobalt'], [8, 5, 'cobalt']] },
        { paths: [{ pts: [[6, 3], [6, 7], [9, 7], [9, 11], [3, 11], [3, 5]], end: 'core' }], deps: [[5, 9, 'amethyst'], [8, 3, 'amethyst']] },
      ],
    },
    {
      id: '2.2', name: 'Undertow', stage: 2, waves: 25, coins: 210, hp: 1.35, reward: { cobalt: 90, amethyst: 40 },
      pool: { regular: 1, fast: 2, diver: 4, flyer: 6, tank: 8, healer: 11, armored: 13 },
      layers: [
        { paths: [{ pts: [[5, 0], [5, 2], [1, 2], [1, 6], [9, 6], [9, 10], [4, 10]], end: V(0) }], deps: [[3, 4, 'jade'], [7, 12, 'jade']] },
        { paths: [{ pts: [[4, 10], [1, 10], [1, 3], [9, 3], [9, 9], [6, 9]], end: V(0) }], deps: [[5, 6, 'cobalt'], [3, 12, 'cobalt']] },
        { paths: [{ pts: [[6, 9], [6, 6], [2, 6], [2, 11], [9, 11], [9, 2], [4, 2]], end: 'core' }], deps: [[4, 8, 'amethyst'], [7, 4, 'amethyst']] },
      ],
    },
    {
      id: '2.3', name: 'Split', stage: 2, waves: 25, coins: 230, hp: 1.3, reward: { cobalt: 100, amethyst: 50 },
      pool: { regular: 1, fast: 2, flyer: 3, diver: 5, tank: 6, armored: 9, healer: 10 },
      layers: [
        { paths: [{ pts: [[0, 1], [4, 1], [4, 5], [1, 5], [1, 9], [3, 9]], end: V(0) }, { pts: [[10, 1], [6, 1], [6, 5], [9, 5], [9, 9], [7, 9]], end: V(1) }], deps: [[5, 7, 'jade'], [5, 11, 'jade']] },
        { paths: [{ pts: [[3, 9], [1, 9], [1, 3], [4, 3], [4, 6], [5, 6]], end: V(0) }, { pts: [[7, 9], [9, 9], [9, 3], [6, 3], [6, 6], [5, 6]], end: V(0) }], deps: [[5, 9, 'cobalt'], [5, 1, 'cobalt']] },
        { paths: [{ pts: [[5, 6], [5, 10], [1, 10], [1, 2], [9, 2], [9, 8], [7, 8]], end: 'core' }], deps: [[3, 5, 'amethyst'], [7, 5, 'amethyst']] },
      ],
    },
    {
      id: '2.4', name: 'Gradient', stage: 2, waves: 25, coins: 250, hp: 2.2, reward: { cobalt: 120, amethyst: 80 }, boss: [10, 20, 25],
      pool: { regular: 1, fast: 2, flyer: 3, diver: 4, tank: 5, armored: 7, healer: 9 },
      layers: [
        { paths: [{ pts: [[0, 6], [3, 6], [3, 1], [8, 1], [8, 11], [4, 11], [4, 8]], end: V(0) }], deps: [[6, 5, 'jade'], [1, 1, 'jade']] },
        { paths: [{ pts: [[4, 8], [6, 8], [6, 5], [1, 5], [1, 11], [9, 11], [9, 2], [4, 2]], end: V(0) }], deps: [[7, 0, 'cobalt'], [3, 0, 'cobalt']] },
        { paths: [{ pts: [[4, 2], [1, 2], [1, 9], [5, 9], [5, 5], [9, 5], [9, 10], [7, 10]], end: 'core' }], deps: [[3, 5, 'amethyst'], [7, 7, 'amethyst']] },
      ],
    },
    {
      id: 'E', name: 'Bottomless', stage: 0, endless: true, coins: 220, hp: 1.9, reward: {},
      pool: { regular: 1, fast: 2, flyer: 3, diver: 5, tank: 6, armored: 8, healer: 10 },
      layers: [
        { paths: [{ pts: [[0, 1], [8, 1], [8, 5], [2, 5], [2, 9], [8, 9], [8, 11], [5, 11]], end: V(0) }], deps: [[5, 3, 'jade'], [10, 7, 'jade']] },
        { paths: [{ pts: [[5, 11], [1, 11], [1, 7], [9, 7], [9, 2], [4, 2]], end: V(0) }], deps: [[5, 9, 'cobalt'], [2, 4, 'cobalt']] },
        { paths: [{ pts: [[4, 2], [1, 2], [1, 10], [6, 10], [6, 5], [9, 5], [9, 11]], end: 'core' }], deps: [[3, 6, 'amethyst'], [8, 2, 'amethyst']] },
      ],
    },
  ];
  LF.MAPS.forEach((m) => { m.w = 11; m.h = 13; });
  LF.mapById = (id) => LF.MAPS.find((m) => m.id === id);
  LF.CAMPAIGN = LF.MAPS.filter((m) => !m.endless);

  /* ---------- waves ---------- */
  LF.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  LF.hpScale = (w) => (1 + 0.11 * (w - 1)) * Math.pow(1.068, w - 1) * (w > 30 ? Math.pow(1.03, w - 30) : 1);
  /* A level's own toughness, eased in over the first waves so there's time to set up. */
  LF.mapHp = (map, w) => (map.hp || 1) * Math.min(1, 0.6 + 0.05 * w);
  LF.isBossWave = (map, w) => (map.endless ? w % 10 === 0 : (map.boss || []).includes(w));
  LF.makeWave = function (map, w) {
    const r = LF.rng(hash(map.id) + w * 7919);
    const entries = Object.entries(map.pool);
    const avail = entries.filter(([, from]) => w >= from).map(([t]) => t);
    const fresh = entries.filter(([, from]) => from === w && from > 1).map(([t]) => t);
    const n = 6 + w * 0.9 + (w > 15 ? (w - 15) * 0.35 : 0);
    const boss = LF.isBossWave(map, w);
    const scale = boss ? 0.55 : 1;
    const groups = [];
    const cnt = (t, k) => Math.max(1, Math.round((k * scale) / LF.ENEMIES[t].weight));
    if (fresh.length) {
      groups.push({ type: fresh[0], n: Math.max(3, cnt(fresh[0], n * 0.65)) });
    } else if (avail.length === 1) {
      groups.push({ type: avail[0], n: cnt(avail[0], n) });
    } else {
      const pick = () => avail[Math.floor(Math.pow(r(), 0.8) * avail.length)];
      const main = pick();
      let second = pick();
      if (second === main) second = avail[(avail.indexOf(main) + 1 + Math.floor(r() * (avail.length - 1))) % avail.length];
      const third = w >= 12 && avail.length > 2 && r() < 0.5 ? avail.find((t) => t !== main && t !== second) : null;
      const split = third ? [0.5, 0.3, 0.2] : [0.6, 0.4];
      groups.push({ type: main, n: cnt(main, n * split[0]) });
      groups.push({ type: second, n: cnt(second, n * split[1]) });
      if (third) groups.push({ type: third, n: cnt(third, n * split[2]) });
    }
    if (boss) groups.push({ type: 'boss', n: 1 });
    return groups.map((g) => Object.assign(g, { gap: LF.ENEMIES[g.type].gap }));
  };

  /* ---------- research: the roots ---------- */
  LF.ROOTS = [
    { id: 'econ', name: 'Economy', color: '#ffc94a', x: 150 },
    { id: 'gun', name: 'Gunners', color: '#3f86ff', x: 340 },
    { id: 'blast', name: 'Blasters', color: '#ff8a3d', x: 530 },
    { id: 'depth', name: 'Depth', color: '#3ed3e2', x: 720 },
    { id: 'elem', name: 'Elements', color: '#5bd35b', x: 910 },
    { id: 'air', name: 'Air', color: '#9b6bff', x: 1100 },
    { id: 'abil', name: 'Abilities', color: '#ff4f86', x: 1290 },
  ];
  LF.BANDS = [
    { name: 'Ingress', res: 'jade', color: '#f2dfb4', opens: null, label: 'Open from the start' },
    { name: 'Cache', res: 'cobalt', color: '#3ed3e2', opens: '1.2', label: 'Opens when you clear 1.2' },
    { name: 'Bus', res: 'amethyst', color: '#b67dff', opens: '2.2', label: 'Opens when you clear 2.2' },
    { name: 'Kernel', res: null, color: '#3fb8ff', locked: true, label: 'Deeper roots come in a later update' },
    { name: 'Firmware', res: null, color: '#8f7dff', locked: true },
    { name: 'Silicon', res: null, color: '#b67dff', locked: true },
    { name: 'Core', res: null, color: '#ff7aa8', locked: true },
  ];
  const S = (id, root, band, row, dx, name, max, per, unit, glyph, parents, desc) => ({ id, root, band, row, dx, kind: 'stat', name, max, per, unit, glyph, parents, desc });
  const U = (id, root, band, row, dx, name, unlock, cost, glyph, parents, desc) => ({ id, root, band, row, dx, kind: 'unlock', name, unlock, cost, glyph, parents, desc, max: 1 });
  const F = (id, root, band, row, dx, name, options, cost, glyph, parents, desc) => ({ id, root, band, row, dx, kind: 'fork', name, options, cost, glyph, parents, desc, max: 1 });
  LF.RESEARCH = [
    // Economy
    S('coins', 'econ', 1, 1, 0, 'Starting coins', 10, 15, ' coins', 'coin', [], 'More coins at the start of every level.'),
    S('bounty', 'econ', 1, 2, 0, 'Bounty', 10, 4, '%', 'm_bounty', ['coins'], 'More coins for every kill.'),
    S('minerSpeed', 'econ', 2, 1, -44, 'Miner speed', 10, 10, '%', 'miner', ['bounty'], 'Miners dig faster.'),
    S('waveBonus', 'econ', 2, 1, 44, 'Wave bonus', 10, 10, '%', 'pct', ['bounty'], 'More coins when you clear a wave.'),
    S('shield', 'econ', 3, 1, 0, 'Core shield', 5, 1, ' lives', 'heart', ['minerSpeed', 'waveBonus'], 'Extra lives in every level.'),
    // Gunners
    S('pulseDmg', 'gun', 1, 1, 0, 'Pulse damage', 15, 6, '%', 'basic', [], 'Pulse towers hit harder.'),
    U('sniper', 'gun', 1, 2, 0, 'Sniper', 'tower:sniper', 110, 'sniper', ['pulseDmg'], 'Unlocks the Sniper tower: long range, ignores armour.'),
    S('sniperDmg', 'gun', 2, 1, -44, 'Sniper damage', 15, 6, '%', 'sniper', ['sniper'], 'Sniper towers hit harder.'),
    S('gunRange', 'gun', 2, 1, 44, 'Gunner range', 10, 2, '%', 'm_search', ['sniper'], 'Pulse and Sniper reach further.'),
    F('sniperFork', 'gun', 3, 1, 0, 'Sniper rounds', [{ id: 'pierce', name: 'Pierce', desc: 'Each shot also hits the enemy behind for 60%.' }, { id: 'crit', name: 'Crit', desc: '1 in 4 shots deals triple damage.' }], 220, 'sniper', ['sniperDmg'], 'Pick how Sniper shots behave. Swap for free between levels.'),
    // Blasters
    U('mortar', 'blast', 1, 1, 0, 'Mortar', 'tower:mortar', 150, 'cannon', [], 'Unlocks the Mortar tower: shells that hit groups.'),
    S('mortarDmg', 'blast', 1, 2, 0, 'Mortar damage', 15, 6, '%', 'cannon', ['mortar'], 'Mortar shells hit harder.'),
    S('blastRadius', 'blast', 2, 1, 0, 'Blast radius', 10, 4, '%', 'blast', ['mortarDmg'], 'Bigger explosions.'),
    F('mortarFork', 'blast', 3, 1, 0, 'Mortar shells', [{ id: 'cluster', name: 'Cluster', desc: 'Each shell splits into 3 small blasts.' }, { id: 'burn', name: 'Burn', desc: 'Shells leave fire on the ground for 2.5\u00a0s.' }], 220, 'cannon', ['blastRadius'], 'Pick how Mortar shells behave. Swap for free between levels.'),
    // Depth
    S('fallDmg', 'depth', 1, 1, 0, 'Fall damage', 20, 1, '%', 'fall', [], 'Enemies lose health for every layer they fall.'),
    U('drill', 'depth', 2, 1, -44, 'Drill', 'tower:drill', 160, 'drill', ['fallDmg'], 'Unlocks the Drill: fires down at the layer below.'),
    U('anchor', 'depth', 2, 1, 44, 'Anchor', 'tower:anchor', 150, 'anchor', ['fallDmg'], 'Unlocks the Anchor: holds enemies at a shaft.'),
    S('drillDmg', 'depth', 2, 2, -44, 'Drill damage', 15, 6, '%', 'drill', ['drill'], 'Drill towers hit harder.'),
    S('anchorHold', 'depth', 2, 2, 44, 'Anchor hold', 10, 0.3, ' s', 'anchor', ['anchor'], 'Anchors hold enemies longer.'),
    S('landing', 'depth', 3, 1, 0, 'Landing zone', 10, 4, '%', 'm_damage', ['drillDmg', 'anchorHold'], 'Towers next to where enemies land hit harder.'),
    // Elements
    U('frost', 'elem', 1, 1, 0, 'Frost', 'tower:frost', 120, 'freezing', [], 'Unlocks the Frost tower: slows everything nearby.'),
    S('frostPower', 'elem', 1, 2, 0, 'Frost strength', 10, 2, '%', 'freezing', ['frost'], 'Frost slows more.'),
    U('arc', 'elem', 2, 1, 0, 'Arc', 'tower:arc', 170, 'tesla', ['frostPower'], 'Unlocks the Arc tower: chain lightning.'),
    S('arcDmg', 'elem', 2, 2, 0, 'Arc damage', 15, 6, '%', 'tesla', ['arc'], 'Arc towers hit harder.'),
    S('arcJumps', 'elem', 3, 1, 0, 'Arc jumps', 3, 1, ' jumps', 'tesla', ['arcDmg'], 'Lightning jumps to more enemies.'),
    // Air
    U('flak', 'air', 1, 1, 0, 'Flak', 'tower:flak', 140, 'antiair', [], 'Unlocks the Flak tower: shreds flyers.'),
    S('flakDmg', 'air', 1, 2, 0, 'Flak damage', 15, 6, '%', 'antiair', ['flak'], 'Flak towers hit harder.'),
    S('flakRange', 'air', 2, 1, 0, 'Flak range', 10, 3, '%', 'antiair', ['flakDmg'], 'Flak reaches further.'),
    S('tracking', 'air', 3, 1, 0, 'Tracking', 10, 3, '%', 'm_search', ['flakRange'], 'Every tower deals more damage to flyers.'),
    // Abilities
    S('energy', 'abil', 1, 1, 0, 'Energy regen', 10, 6, '%', 'energy', [], 'Ability energy comes back faster.'),
    U('freeze', 'abil', 1, 2, -44, 'Freeze', 'ability:freeze', 120, 'freezing', ['energy'], 'Unlocks Freeze: stops a whole layer for 3\u00a0s.'),
    S('strikeDmg', 'abil', 1, 2, 44, 'Strike damage', 10, 10, '%', 'fireball', ['energy'], 'Strike hits harder.'),
    U('seal', 'abil', 2, 1, 0, 'Seal', 'ability:seal', 140, 'seal', ['freeze'], 'Unlocks Seal: closes a shaft for 6\u00a0s.'),
    U('collapse', 'abil', 3, 1, 0, 'Collapse', 'ability:collapse', 260, 'collapse', ['seal'], 'Unlocks Collapse: every tower hits every layer for 6\u00a0s.'),
  ];
  LF.research = (id) => LF.RESEARCH.find((n) => n.id === id);
  /* How much each one helps a typical run. Used for the "Good next step" tip; tools/career.py checks the advice works. */
  LF.WORTH = { sniper: 130, frost: 95, mortar: 150, flak: 80, freeze: 24, drill: 190, arc: 185, anchor: 40, seal: 12, collapse: 20, sniperFork: 60, mortarFork: 70,
    pulseDmg: 24, coins: 13, bounty: 15, sniperDmg: 20, mortarDmg: 22, blastRadius: 12, frostPower: 9, flakDmg: 7, flakRange: 4, fallDmg: 7, energy: 2, strikeDmg: 2, minerSpeed: 9, waveBonus: 9, gunRange: 12, drillDmg: 20, anchorHold: 3, arcDmg: 24, arcJumps: 40, landing: 7, shield: 25, tracking: 5 };
  const BASE = { 1: 20, 2: 24, 3: 30 };
  LF.researchCost = function (node, lv) {
    const res = LF.BANDS[node.band - 1].res;
    if (node.kind === 'stat') return { res, n: Math.round(BASE[node.band] * Math.pow(1.25, lv)) };
    return { res, n: node.cost };
  };
  LF.MASTERY = [200, 1000, 4000];
  LF.masteryTier = (kills) => LF.MASTERY.filter((k) => (kills || 0) >= k).length;
})(window.LF);
