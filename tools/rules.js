/* Layerfall - the rules of stages 3 to 5, one block for each. test_rules.py loads this into the page and calls LFRules().
   Gives back [what, fine, detail] for every check. */
window.LFRules = function () {
  'use strict';
  const LF = window.LF, out = [], check = (n, c, d) => { out.push([n, !!c, d === undefined ? '' : JSON.stringify(d)]); };
  const game = (id, meta) => { const g = new LF.Game(LF.mapById(id), Object.assign(LF.emptyMeta(), meta)); g.started = true; g.wave = 1; g.waveT = 1e9; g.lives = 100; return g; };
  const send = (g, type, path = 0) => { g.waveLeft[1] = (g.waveLeft[1] || 0) + 1; g.spawn({ type, path, wave: 1 }); return g.enemies[g.enemies.length - 1]; };
  const run = (g, s, each) => { for (let i = 0; i < s * 60; i++) { g.step(1 / 60); if (each && each(g, i / 60) === false) return i / 60; g.waveT = 1e9; } return s; };
  const again = (g) => LF.Game.restore(g.map, g.meta, JSON.parse(JSON.stringify(g.save())));

  { // Echo
    const g = game('3.1'); send(g, 'echo'); const [a, b] = g.enemies;
    check('an Echo is in two places', g.enemies.length === 2 && a.layer === 0 && b.layer === 1 && g.countOn(0) === 1 && g.countOn(1) === 1);
    run(g, 3); g.hit(a, 10, null); check('one hurt, both hurt', a.hp === b.hp && a.hp < a.maxHp, [a.hp, b.hp]);
    const h = again(g); check('a save keeps them tied', h.enemies.length === 2 && h.enemies[0].pals[0] === h.enemies[1] && h.waveLeft[1] === 1, h.waveLeft);
    const h2 = again(h); check('and a save of that', h2.enemies[0].link === h2.enemies[1].link && h2.waveLeft[1] === 1);
    h.hit(h.enemies[1], 1e9, null); h.step(1 / 60); check('and they die together, once', h.enemies.length === 0 && h.waveLeft[1] === 0 && h.clearedWave === 1, [h.enemies.length, h.waveLeft]);
    const c0 = g.coins; g.kill(a, null); check('paid once', g.coins - c0 >= Math.round(a.bounty) && g.waveLeft[1] === 0 && b.dead);
    const k = game('3.1'); send(k, 'echo'); run(k, 400, (q) => q.enemies.length > 0); check('one gets through: one life, and it is over', k.lives === 99 && k.enemies.length === 0 && k.waveLeft[1] === 0, [k.lives, k.waveLeft]);
  }
  { // Carrier
    const g = game('3.2'); send(g, 'carrier'); let top = 0; run(g, 400, (q) => { top = Math.max(top, q.waveLeft[1]); return q.enemies.length > 0; });
    check('a Carrier drops 4 Regulars, and the wave waits for all of them', top === 5 && g.waveLeft[1] === 0 && g.lives === 100 - 2 - 4, [top, g.waveLeft, g.lives]);
    const h = game('3.2'), c = send(h, 'carrier'); run(h, 1); h.kill(c, null); run(h, 60); check('shot early it drops nothing', h.waveLeft[1] === 0 && h.lives === 100);
  }
  { // Jammer
    const g = game('4.2'), L = g.layers[0]; g.coins = 1e6; const t = g.build('pulse', 0, 1, 1), m = g.place('miner', 0, 2, 1, 0), far = g.build('pulse', 0, 6, 1); m.res = 'jade'; g.hit = () => {};
    const e = send(g, 'jammer'); let stop = 0, was = 0; run(g, 2.2, () => { if (t.jam > 0) stop++; });
    check('a Jammer stops the nearest tower, not a Miner, not one far away', stop > 30 && !(m.jam > 0) && !(far.jam > 0), [stop, m.jam, far.jam]);
    const h = again(g); check('a save remembers it', h.towerAt(0, 1, 1).jam > 0 && !(h.towerAt(0, 6, 1).jam > 0), h.towers.map((q) => q.jam));
    g.kill(e, null); run(g, 3); check('and it starts again', !(t.jam > 0), t.jam);
  }
  { // Plated
    const g = game('5.1'), e = send(g, 'plated'); for (let i = 0; i < 5; i++) g.hit(e, 9999, { type: 'pulse', dealt: 0 }); check('five plates, five hits', e.plates === 0 && e.hp === e.maxHp && !e.dead);
    g.hit(e, 9999, null); check('then it dies', e.dead);
    const f = send(g, 'plated'); g.hit(f, 5, null, 'burn'); check('fire can not get at it', f.plates === 5 && f.hp === f.maxHp); g.hit(f, 5, null, 'strike'); check('a Strike knocks them all off', f.plates === 0 && f.hp < f.maxHp);
    const k = send(g, 'plated'); g.hit(k, 5, null, 'fall'); check('a fall hurts through plates', k.plates === 5 && k.hp < k.maxHp);
  }
  { // Eigen
    const g = game('3.4'), last = () => g.enemies.find((e) => !e.ghost && !e.dead); send(g, 'eigen');
    check('Eigen stands on all three layers, one of them real', g.enemies.length === 3 && g.enemies.filter((e) => !e.ghost).length === 1 && g.countOn(0) === 1 && g.countOn(1) === 0);
    run(g, 5); const f = g.enemies.map((e) => +(e.d / g.road(e).len).toFixed(4)); check('all as far along', new Set(f).size === 1 && f[0] > 0.02, f);
    g.hit(g.enemies[1], 1e6, null); check('the others can not be hurt', g.enemies.every((e) => e.hp === e.maxHp));
    const seq = [last().layer]; for (let i = 0; i < 3; i++) { g.hit(last(), 1e9, null); seq.push(last().layer); } check('it jumps at 75, 50 and 25%', seq.join() === '0,2,1,0' && Math.abs(last().hp / last().maxHp - 0.25) < 1e-6, [seq, last().hp / last().maxHp]);
    const h = again(g); check('a save keeps which one is real', h.enemies.filter((e) => !e.ghost).length === 1 && h.enemies.find((e) => !e.ghost).layer === 0 && h.enemies[0].pals.length === 2 && h.waveLeft[1] === 1);
    h.hit(h.enemies.find((e) => !e.ghost), 1e9, null); h.step(1 / 60); check('then it is gone everywhere', h.enemies.length === 0 && h.waveLeft[1] === 0);
    const t = run(g, 400, (q) => q.enemies.length > 0); check('left alone it reaches the core once: 10 lives', g.lives === 90 && g.enemies.length === 0 && t > 60, [g.lives, t]);
  }
  { // Firmwall
    const g = game('5.4'), b = send(g, 'firmwall'), e = send(g, 'regular'); run(g, 0.5);
    g.hit(e, 10, null); check('its shell covers what is near it', e.hp === e.maxHp && b.shell < b.shellMax);
    const s0 = b.shell; g.hit(b, 10, null); check('and itself', b.hp === b.maxHp && b.shell < s0); g.hit(b, 1e9, null); check('until it breaks', b.shell === 0 && b.hp === b.maxHp); g.step(1 / 60); g.hit(e, 10, null); check('then they can be hurt', e.hp < e.maxHp);
    run(g, 300, () => b.layer === 0); run(g, 0.1); check('it grows back when it drops', b.layer === 1 && b.shell === b.shellMax, [b.layer, b.shell, b.shellMax]);
  }
  { // a shaft that opens and shuts
    const g = game('4.1'), v = g.layers[0].vias[0]; g.time = 7; for (let i = 0; i < 14; i++) { send(g, i % 3 ? 'regular' : 'fast'); run(g, 0.5); } let fell = [], inline = 0;
    run(g, 60, () => { const shut = g.opensIn(v) > 0; for (const q of g.events) if (q.e === 'fall' && q.layer === 0) fell.push(shut); g.events.length = 0; const w = g.enemies.filter((e) => e.layer === 0 && e.state !== 'fall' && (e.wait || e.state === 'hold')).map((e) => e.d).sort((a, b) => b - a); if (shut && w.length > 4) { inline++; for (let i = 1; i < w.length; i++) if (w[i - 1] - w[i] < 0.3) fell.push('crowded'); } });
    check('nobody falls while it is shut, and they stand in line', fell.length === 14 && !fell.some(Boolean) && inline > 60, [fell, inline]);
  }
  { // a road that splits
    const g = game('4.3'), [a, b] = g.layers[0].vias, f = g.layers[0].forks[0]; check('one gate where they come in, one fork', g.layers[0].forks.length === 1 && f.at === 4 && f.x === 5 && f.y === 4);
    const went = [], told = new Set(); for (let i = 0; i < 40; i++) { send(g, 'regular'); run(g, 1, () => { for (const e of g.enemies) if (e.layer === 0 && e.d >= 4 && !told.has(e)) { told.add(e); went.push([e.path, g.opensIn([a, b][e.path])]); } }); }
    check('they take the way that is open', went.length > 30 && went.every(([, t]) => t < 0.05) && new Set(went.map((q) => q[0])).size === 2, went.filter(([, t]) => t >= 0.05));
    g.sealed[a.key] = 1e9; const e = send(g, 'regular'); run(g, 5); check('Seal sends them the other way', e.path === 1, e.path);
    const h = game('4.3'); h.layers[2].forks[0].n = 0; const ps = []; for (let i = 0; i < 4; i++) { const q = send(h, 'regular'); q.layer = 2; q.path = 0; q.d = 2.5; run(h, 2); ps.push(q.path); } check('with no gates they take turns', ps.join() === '0,1,0,1', ps);
  }
  { // a lift
    const g = game('5.3'), e = send(g, 'regular'), seen = []; run(g, 400, () => { const k = e.state === 'fall' ? e.why : 'L' + (e.layer + 1); if (seen[seen.length - 1] !== k) seen.push(k); return !e.dead; });
    check('down, back up, and down again', seen.join(' ') === 'L1 via L2 lift L1 via L2 via L3 via L4', seen.join(' '));
  }
  { // flyers leave the road
    const g = game('5.2'), e = send(g, 'flyer'), r = send(g, 'regular'); let off = 0; const t = run(g, 200, () => { const L = g.layers[e.layer], c = L.cells.get(Math.floor(e.x) + ',' + Math.floor(e.y)); if (e.state !== 'fall' && (!c || c.kind === 'plat' || c.kind === 'dep')) off++; return !e.dead; });
    check('a flyer cuts across', off > 200 && t < 40 && !r.dead, [off, t]);
    const h = game('5.1'), q = send(h, 'flyer'); check('but not in other levels', h.road(q) === h.layers[0].paths[0]);
  }
  { // every new level: stop in the middle of a crowd, carry on, and finish
    for (const m of LF.MAPS.filter((q) => q.stage > 2)) {
      const g = new LF.Game(m, LF.emptyMeta()); g.lives = 1e6; while (g.wave < m.waves) { g.callNext(); for (let i = 0; i < 300; i++) g.step(1 / 60); } g.events.length = 0;
      const key = (q) => [q.wave, Math.round(q.coins), q.lives, q.enemies.length, q.spawnQ.length, Object.values(q.waveLeft).filter((v) => v > 0).reduce((a, v) => a + v, 0)].join(), h = again(g); check(m.id + ': continues exactly', key(g) === key(h), [key(g), key(h)]); h.lives = 1e6;
      let n = 0; while (!h.over && n < 60 * 60 * 20) { h.step(1 / 60); n++; h.events.length = 0; } check(m.id + ': and it ends', h.won && h.clearedWave === m.waves && h.enemies.length === 0, [h.won, h.clearedWave, h.enemies.length, Math.round(n / 60)]);
      check(m.id + ': a full board still makes a small save', JSON.stringify(g.save()).length < 250000, JSON.stringify(g.save()).length);
    }
  }
  return out;
};
