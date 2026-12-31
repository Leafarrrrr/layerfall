/* Layerfall - game data: towers, enemies, abilities, maps, waves, research. */
window.LF = window.LF || {};
(function (LF) {
  'use strict';
  LF.VERSION = '1.4.0';
  LF.LAYER_COLORS = ['#f2dfb4', '#3ed3e2', '#b67dff', '#ff7aa8'];
  LF.LAYER_TINTS = ['#7f93c4', '#2fd3e6', '#a86bff', '#ff6a9e']; // a little of this goes into each layer's stone
  LF.layerNames = (n) => (n === 1 ? ['Top'] : n === 2 ? ['Top', 'Bottom'] : n === 3 ? ['Top', 'Middle', 'Bottom'] : ['Top', 'Upper', 'Lower', 'Bottom']);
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
    // twin: it walks the layer below as well. cargo: how many Regulars it drops through the floor on its way
    echo: { name: 'Echo', shape: 'ring', color: '#1ccbf2', hp: 75, speed: 0.95, bounty: 8, r: 0.3, leak: 1, gap: 1.1, weight: 2.4, twin: true },
    carrier: { name: 'Carrier', shape: 'barge', color: '#ff7f2a', hp: 200, speed: 0.6, bounty: 14, r: 0.42, leak: 2, gap: 2.2, weight: 5, air: true, cargo: 4 },
    // jam: it stops n towers within r tiles for so many seconds, every so often. plates: how many hits do nothing to it
    jammer: { name: 'Jammer', shape: 'fork', color: '#c94dff', hp: 70, speed: 0.9, bounty: 8, r: 0.3, leak: 1, gap: 1.2, weight: 2.3, jam: { r: 1.9, n: 1, time: 2.4, every: 4 } },
    plated: { name: 'Plated', shape: 'hex', color: '#f1e2c4', hp: 46, speed: 0.85, bounty: 7, r: 0.33, leak: 1, gap: 0.9, weight: 2, plates: 5 },
    boss: { name: 'Boss', shape: 'boss', color: '#ff1f48', hp: 900, speed: 0.42, bounty: 60, r: 0.5, leak: 5, gap: 0, weight: 0, boss: true },
    // the ones with a name; named is what it says under it when they come. every: it stands on every layer at once. shell: a wall over everything within `cover` tiles, as a share of its health
    eigen: { name: 'Eigen', shape: 'boss', color: '#a855ff', hp: 900, speed: 0.3, bounty: 120, r: 0.5, leak: 10, gap: 0, weight: 0, boss: true, named: 'It stands on every layer', every: true },
    interrupt: { name: 'Interrupt', shape: 'boss', color: '#ffa51f', hp: 1300, speed: 0.4, bounty: 140, r: 0.55, leak: 10, gap: 0, weight: 0, boss: true, named: 'It stops your towers', jam: { r: 2.7, n: 99, time: 2.6, every: 6.5 } },
    firmwall: { name: 'Firmwall', shape: 'boss', color: '#37a8ff', hp: 1200, speed: 0.38, bounty: 180, r: 0.55, leak: 10, gap: 0, weight: 0, boss: true, named: 'Break its wall first', shell: 0.3, cover: 1.7 },
  };
  LF.ENEMY_TIPS = {
    regular: 'Plain and steady.',
    fast: 'Quick but fragile.',
    tank: 'Slow and very tough. Costs 2 lives.',
    flyer: 'Flies. Only Pulse, Sniper, Arc, Flak and Drill can hit it.',
    armored: 'Takes half damage, except from Sniper and Mortar.',
    healer: 'Heals enemies around it.',
    diver: 'At half health it digs down to the layer below.',
    echo: 'Walks two layers at once. Hurt either one and you hurt both.',
    carrier: 'Flies, and drops Regulars through the floor until you shoot it down.',
    jammer: 'Stops the nearest tower for a moment. Hit it from far away.',
    plated: 'Each plate stops one hit, however big. Quick towers strip them.',
    boss: 'Huge. Costs 5 lives if it gets through.',
    eigen: 'It stands on every layer, but only one of them is real. The real one jumps when you hurt it.',
    interrupt: 'Its shock stops every tower near it. Towers on the layer above are out of reach.',
    firmwall: 'Its shell covers everything near it. Break the shell first: it grows back at every drop.',
  };
  /* new rules of a level, told once when it starts */
  LF.RULES = {
    gate: '<b>This shaft opens and shuts.</b> Enemies line up while it is shut, so hit them there.',
    fork: '<b>The road splits.</b> The arrow points to the open shaft, and that is the way they go.',
    four: '<b>Four layers.</b> One more chance to catch them, and one more road to guard.',
    sky: '<b>Flyers leave the road here.</b> They go straight for the next shaft, along the blue line.',
    lift: '<b>A lift.</b> It carries them back up, so they cross the top two layers twice.',
  };

  /* ---------- abilities ---------- */
  LF.ABILITIES = {
    strike: { name: 'Strike', cost: 2, color: '#ff8a3d', target: 'point', desc: 'Blast an area on this layer.' },
    freeze: { name: 'Freeze', cost: 2, color: '#3fc8f2', target: 'layer', desc: 'Freeze every enemy on this layer for 3 s.' },
    seal: { name: 'Seal', cost: 1, color: '#2fa3c4', target: 'via', desc: 'Close a shaft for 6 s. Enemies wait on top.' },
    collapse: { name: 'Collapse', cost: 4, color: '#b67dff', target: 'none', desc: 'For 6 s every tower hits every layer.' },
  };
  LF.ABILITY_ORDER = ['strike', 'freeze', 'seal', 'collapse'];

  /* ---------- stages: look says what their boards are cut from (models.js) ---------- */
  LF.STAGES = [
    { n: 1, name: 'Ingress', color: '#f2dfb4', about: 'One and two layers', look: 'slate', meet: [] },
    { n: 2, name: 'Cache', color: '#3ed3e2', about: 'Three layers', look: 'slate', meet: [] },
    { n: 3, name: 'Bus', color: '#5b8cff', about: 'Two layers at once', look: 'lapis', meet: ['echo', 'carrier', 'eigen'] },
    { n: 4, name: 'Kernel', color: '#ff7a33', about: 'Shafts open and shut', look: 'ember', meet: ['jammer', 'interrupt'] },
    { n: 5, name: 'Firmware', color: '#ff8fc4', about: 'Four layers', look: 'quartz', meet: ['plated', 'firmwall'] },
  ];
  LF.stageOf = (map) => LF.STAGES[map.stage - 1] || LF.STAGES[0];

  /* ---------- maps (11 x 13 grid; x 0-10, y 0-12) ----------
     A road ends at the core, in a shaft down to a road of the next layer, V(n), or in a lift back up, UP(n). Two roads that
     start on the same tile are one road that splits. gate: a shaft that is open for so many seconds, then shut for so many;
     the third number says how far into that it starts. boss: the waves with a boss; big: what the last of them is.
     last: the last wave, written out by hand; a boss with a name walks in front. rule: what is new here (LF.RULES). sky: flyers leave the road. */
  const V = (path) => ({ path }), UP = (path) => ({ path, up: true });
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
      id: '3.1', name: 'Mirror', stage: 3, waves: 25, coins: 250, hp: 3.6, reward: { cobalt: 130, amethyst: 90 },
      pool: { regular: 1, fast: 2, echo: 3, flyer: 6, tank: 8, healer: 11, armored: 14 }, last: [['echo', 7], ['regular', 15]],
      layers: [
        { paths: [{ pts: [[0, 1], [8, 1], [8, 4], [2, 4], [2, 8], [5, 8]], end: V(0) }], deps: [[10, 3, 'jade'], [4, 10, 'jade']] },
        { paths: [{ pts: [[5, 8], [8, 8], [8, 4], [2, 4], [2, 1], [10, 1]], end: V(0) }], deps: [[0, 3, 'cobalt'], [6, 10, 'cobalt']] },
        { paths: [{ pts: [[10, 1], [4, 1], [4, 5], [8, 5], [8, 9], [2, 9], [2, 6]], end: 'core' }], deps: [[6, 3, 'amethyst'], [5, 11, 'amethyst']] },
      ],
    },
    {
      id: '3.2', name: 'Freight', stage: 3, waves: 25, coins: 260, hp: 3.9, reward: { cobalt: 140, amethyst: 100 },
      pool: { regular: 1, fast: 2, carrier: 4, echo: 6, flyer: 7, tank: 9, diver: 12, armored: 14 }, last: [['carrier', 4], ['tank', 2], ['regular', 7]],
      layers: [
        { paths: [{ pts: [[0, 2], [9, 2], [9, 6], [1, 6], [1, 10], [6, 10]], end: V(0) }], deps: [[4, 0, 'jade'], [9, 8, 'jade']] },
        { paths: [{ pts: [[6, 10], [2, 10], [2, 2], [8, 2], [8, 7], [5, 7]], end: V(0) }], deps: [[5, 4, 'cobalt'], [9, 9, 'cobalt']] },
        { paths: [{ pts: [[5, 7], [5, 11], [9, 11], [9, 3], [2, 3], [2, 8]], end: 'core' }], deps: [[7, 9, 'amethyst'], [4, 1, 'amethyst']] },
      ],
    },
    {
      id: '3.3', name: 'Crossbar', stage: 3, waves: 25, coins: 270, hp: 2.95, reward: { cobalt: 150, amethyst: 110 },
      pool: { regular: 1, fast: 2, echo: 3, diver: 5, carrier: 7, tank: 8, healer: 10, armored: 12, flyer: 13 }, last: [['echo', 7], ['diver', 7], ['regular', 6]],
      layers: [
        { paths: [{ pts: [[5, 0], [5, 8], [9, 8], [9, 4], [1, 4], [1, 11], [7, 11]], end: V(0) }], deps: [[7, 6, 'jade'], [3, 7, 'jade']] },
        { paths: [{ pts: [[7, 11], [7, 2], [2, 2], [2, 7], [10, 7], [10, 10], [3, 10]], end: V(0) }], deps: [[9, 4, 'cobalt'], [4, 5, 'cobalt']] },
        { paths: [{ pts: [[3, 10], [3, 1], [8, 1], [8, 5], [1, 5], [1, 8], [6, 8]], end: 'core' }], deps: [[5, 3, 'amethyst'], [5, 11, 'amethyst']] },
      ],
    },
    {
      id: '3.4', name: 'Eigen', stage: 3, waves: 28, coins: 290, hp: 4.65, reward: { cobalt: 180, amethyst: 140 }, boss: [14, 28], big: 'eigen',
      pool: { regular: 1, fast: 2, echo: 3, flyer: 4, tank: 6, carrier: 8, diver: 10, armored: 11, healer: 13 }, last: [['eigen', 1], ['echo', 4], ['regular', 10]],
      layers: [
        { paths: [{ pts: [[0, 1], [9, 1], [9, 10], [1, 10], [1, 4], [6, 4], [6, 7], [4, 7]], end: V(0) }], deps: [[10, 12, 'jade'], [0, 12, 'jade']] },
        { paths: [{ pts: [[4, 7], [4, 4], [8, 4], [8, 9], [2, 9], [2, 1], [10, 1]], end: V(0) }], deps: [[6, 6, 'cobalt'], [10, 6, 'cobalt']] },
        { paths: [{ pts: [[10, 1], [10, 11], [1, 11], [1, 2], [7, 2], [7, 8], [4, 8], [4, 5]], end: 'core' }], deps: [[5, 0, 'amethyst'], [8, 5, 'amethyst']] },
      ],
    },
    {
      id: '4.1', name: 'Airlock', stage: 4, waves: 25, coins: 280, hp: 4.7, reward: { jade: 170, cobalt: 170, amethyst: 60 }, rule: 'gate',
      pool: { regular: 1, fast: 2, echo: 4, tank: 5, flyer: 7, armored: 9, diver: 11, healer: 12 }, last: [['armored', 8], ['tank', 4], ['fast', 8]],
      layers: [
        { paths: [{ pts: [[5, 0], [5, 2], [1, 2], [1, 9], [9, 9], [9, 4], [5, 4], [5, 6]], end: V(0), gate: [7, 9, 0] }], deps: [[7, 6, 'jade'], [3, 6, 'jade']] },
        { paths: [{ pts: [[5, 6], [5, 10], [9, 10], [9, 1], [1, 1], [1, 6], [3, 6]], end: V(0) }], deps: [[3, 3, 'cobalt'], [7, 3, 'cobalt']] },
        { paths: [{ pts: [[3, 6], [3, 3], [9, 3], [9, 11], [1, 11], [1, 8], [6, 8]], end: 'core' }], deps: [[6, 5, 'jade'], [6, 1, 'jade']] },
      ],
    },
    {
      id: '4.2', name: 'Lockstep', stage: 4, waves: 25, coins: 290, hp: 3.15, reward: { jade: 180, cobalt: 180, amethyst: 60 },
      pool: { regular: 1, fast: 2, jammer: 4, tank: 5, echo: 7, flyer: 8, armored: 10, carrier: 12, healer: 14 }, last: [['jammer', 5], ['armored', 9], ['fast', 5]],
      layers: [
        { paths: [{ pts: [[0, 2], [3, 2], [3, 6], [1, 6], [1, 10], [5, 10]], end: V(0), gate: [8, 8, 0] }, { pts: [[10, 2], [7, 2], [7, 6], [9, 6], [9, 10], [5, 10]], end: V(0) }], deps: [[5, 4, 'jade'], [5, 7, 'jade']] },
        { paths: [{ pts: [[5, 10], [5, 7], [1, 7], [1, 2], [9, 2], [9, 7], [7, 7]], end: V(0), gate: [8, 8, 8] }], deps: [[3, 4, 'cobalt'], [7, 4, 'cobalt']] },
        { paths: [{ pts: [[7, 7], [7, 11], [2, 11], [2, 4], [8, 4], [8, 1], [4, 1]], end: 'core' }], deps: [[4, 7, 'jade'], [9, 9, 'jade']] },
      ],
    },
    {
      id: '4.3', name: 'Switchyard', stage: 4, waves: 26, coins: 300, hp: 3.5, reward: { jade: 190, cobalt: 190, amethyst: 60 }, rule: 'fork',
      pool: { regular: 1, fast: 2, tank: 3, jammer: 5, diver: 7, armored: 8, echo: 10, healer: 12, flyer: 13 }, last: [['jammer', 4], ['tank', 5], ['regular', 11]],
      layers: [
        { paths: [{ pts: [[5, 0], [5, 4], [1, 4], [1, 10], [3, 10]], end: V(0), gate: [9, 9, 0] }, { pts: [[5, 0], [5, 4], [9, 4], [9, 10], [7, 10]], end: V(1), gate: [9, 9, 9] }], deps: [[3, 7, 'jade'], [7, 7, 'jade']] },
        { paths: [{ pts: [[3, 10], [3, 6], [1, 6], [1, 1], [5, 1], [5, 5]], end: V(0) }, { pts: [[7, 10], [7, 6], [9, 6], [9, 1], [5, 1], [5, 5]], end: V(0) }], deps: [[5, 8, 'cobalt'], [3, 3, 'cobalt']] },
        { paths: [{ pts: [[5, 5], [5, 2], [1, 2], [1, 9], [5, 9], [5, 11]], end: 'core' }, { pts: [[5, 5], [5, 2], [9, 2], [9, 9], [5, 9], [5, 11]], end: 'core' }], deps: [[3, 6, 'jade'], [7, 6, 'jade']] },
      ],
    },
    {
      id: '4.4', name: 'Interrupt', stage: 4, waves: 28, coins: 310, hp: 3.3, reward: { jade: 250, cobalt: 250, amethyst: 100 }, boss: [14, 28], big: 'interrupt',
      pool: { regular: 1, fast: 2, jammer: 3, echo: 5, tank: 6, flyer: 7, armored: 9, carrier: 11, healer: 12, diver: 13 }, last: [['interrupt', 1], ['armored', 6], ['fast', 9]],
      layers: [
        { paths: [{ pts: [[1, 0], [1, 10], [4, 10], [4, 2], [7, 2], [7, 10], [9, 10]], end: V(0), gate: [8, 9, 0] }], deps: [[4, 0, 'jade'], [9, 7, 'jade']] },
        { paths: [{ pts: [[9, 10], [9, 2], [6, 2], [6, 10], [3, 10], [3, 2], [1, 2], [1, 6]], end: V(0), gate: [9, 8, 9] }], deps: [[6, 0, 'cobalt'], [1, 9, 'cobalt']] },
        { paths: [{ pts: [[1, 6], [1, 11], [9, 11], [9, 8], [4, 8], [4, 5], [9, 5], [9, 1], [2, 1], [2, 3]], end: 'core' }], deps: [[6, 3, 'jade'], [3, 9, 'jade']] },
      ],
    },
    {
      id: '5.1', name: 'Four Deep', stage: 5, waves: 26, coins: 320, hp: 5.4, reward: { jade: 250, cobalt: 250 }, rule: 'four',
      pool: { regular: 1, fast: 2, plated: 3, flyer: 5, tank: 6, echo: 8, armored: 9, diver: 11, healer: 12, jammer: 14 }, last: [['plated', 8], ['tank', 4], ['regular', 7]],
      layers: [
        { paths: [{ pts: [[10, 1], [1, 1], [1, 11], [9, 11], [9, 8]], end: V(0) }], deps: [[3, 4, 'jade'], [7, 8, 'jade']] },
        { paths: [{ pts: [[9, 8], [9, 1], [5, 1], [5, 10], [1, 10], [1, 5]], end: V(0) }], deps: [[7, 5, 'cobalt'], [3, 3, 'cobalt']] },
        { paths: [{ pts: [[1, 5], [1, 1], [8, 1], [8, 5], [4, 5], [4, 10], [9, 10]], end: V(0) }], deps: [[5, 3, 'jade'], [7, 8, 'jade']] },
        { paths: [{ pts: [[9, 10], [9, 2], [1, 2], [1, 10], [6, 10], [6, 5], [4, 5]], end: 'core' }], deps: [[3, 7, 'cobalt'], [5, 0, 'cobalt']] },
      ],
    },
    {
      id: '5.2', name: 'Crow\u2019s Flight', stage: 5, waves: 26, coins: 330, hp: 6.85, reward: { jade: 260, cobalt: 260 }, rule: 'sky', sky: true,
      pool: { regular: 1, fast: 2, flyer: 3, plated: 5, tank: 6, carrier: 8, echo: 10, armored: 12, healer: 13, jammer: 15 }, last: [['flyer', 14], ['carrier', 2], ['plated', 5]],
      layers: [
        { paths: [{ pts: [[0, 1], [9, 1], [9, 5], [1, 5], [1, 10], [8, 10]], end: V(0) }], deps: [[5, 3, 'jade'], [4, 7, 'jade']] },
        { paths: [{ pts: [[8, 10], [2, 10], [2, 6], [9, 6], [9, 2], [1, 2]], end: V(0) }], deps: [[5, 4, 'cobalt'], [6, 8, 'cobalt']] },
        { paths: [{ pts: [[1, 2], [1, 11], [5, 11], [5, 2], [9, 2], [9, 9]], end: V(0) }], deps: [[3, 6, 'jade'], [7, 5, 'jade']] },
        { paths: [{ pts: [[9, 9], [9, 11], [1, 11], [1, 7], [8, 7], [8, 3], [2, 3], [2, 1]], end: 'core' }], deps: [[5, 9, 'cobalt'], [5, 5, 'cobalt']] },
      ],
    },
    {
      id: '5.3', name: 'Boomerang', stage: 5, waves: 27, coins: 340, hp: 6.8, reward: { jade: 270, cobalt: 270 }, rule: 'lift',
      pool: { regular: 1, fast: 2, plated: 3, tank: 4, diver: 6, flyer: 7, jammer: 9, armored: 10, carrier: 12, healer: 13 }, last: [['plated', 7], ['diver', 9], ['jammer', 4]],
      layers: [
        { paths: [{ pts: [[0, 1], [4, 1], [4, 5], [1, 5], [1, 9], [4, 9]], end: V(0) }, { pts: [[6, 9], [9, 9], [9, 5], [6, 5], [6, 1], [10, 1]], from: 'lift', end: V(1) }], deps: [[5, 3, 'jade'], [5, 7, 'jade']] },
        { paths: [{ pts: [[4, 9], [1, 9], [1, 3], [4, 3], [4, 6], [6, 6], [6, 9]], end: UP(1) }, { pts: [[10, 1], [10, 11], [2, 11]], end: V(0) }], deps: [[6, 3, 'cobalt'], [2, 1, 'cobalt']] },
        { paths: [{ pts: [[2, 11], [2, 8], [8, 8], [8, 4], [2, 4], [2, 1], [9, 1]], end: V(0) }], deps: [[5, 6, 'jade'], [6, 10, 'jade']] },
        { paths: [{ pts: [[9, 1], [9, 10], [1, 10], [1, 3], [6, 3], [6, 7], [4, 7]], end: 'core' }], deps: [[4, 5, 'cobalt'], [3, 1, 'cobalt']] },
      ],
    },
    {
      id: '5.4', name: 'Firmwall', stage: 5, waves: 30, coins: 360, hp: 5.42, reward: { jade: 400, cobalt: 400 }, boss: [10, 20, 30], big: 'firmwall', sky: true,
      pool: { regular: 1, fast: 2, plated: 3, flyer: 4, tank: 5, jammer: 7, echo: 8, armored: 9, carrier: 11, diver: 13, healer: 14 }, last: [['firmwall', 1], ['plated', 6], ['regular', 9]],
      layers: [
        { paths: [{ pts: [[0, 1], [10, 1], [10, 11], [1, 11], [1, 4], [7, 4], [7, 8], [3, 8]], end: V(0) }], deps: [[5, 6, 'jade'], [9, 3, 'jade']] },
        { paths: [{ pts: [[3, 8], [3, 3], [8, 3], [8, 10], [1, 10], [1, 1], [10, 1]], end: V(0), gate: [10, 7, 0] }], deps: [[5, 5, 'cobalt'], [10, 6, 'cobalt']] },
        { paths: [{ pts: [[10, 1], [10, 10], [6, 10], [6, 2], [2, 2], [2, 11]], end: V(0) }], deps: [[8, 5, 'jade'], [4, 6, 'jade']] },
        { paths: [{ pts: [[2, 11], [9, 11], [9, 7], [1, 7], [1, 1], [9, 1], [9, 4], [5, 4]], end: 'core' }], deps: [[4, 9, 'cobalt'], [5, 2, 'cobalt']] },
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
  /* which boss comes with this wave, if any */
  LF.bossOf = (map, w) => (map.endless ? (w % 10 === 0 ? 'boss' : null) : !(map.boss || []).includes(w) ? null : map.big && w === map.waves ? map.big : 'boss');
  LF.isBossWave = (map, w) => !!LF.bossOf(map, w);
  LF.makeWave = function (map, w) {
    if (map.last && w === map.waves) return map.last.map(([type, n]) => ({ type, n, gap: LF.ENEMIES[type].gap }));
    const r = LF.rng(hash(map.id) + w * 7919);
    const entries = Object.entries(map.pool);
    const avail = entries.filter(([, from]) => w >= from).map(([t]) => t);
    const fresh = entries.filter(([, from]) => from === w && from > 1).map(([t]) => t);
    const n = 6 + w * 0.9 + (w > 15 ? (w - 15) * 0.35 : 0);
    const boss = LF.bossOf(map, w);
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
    if (boss) groups.push({ type: boss, n: 1 });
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
