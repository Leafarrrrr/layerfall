"""Layerfall rules test: saving, crystals, research, results and keyboard. Quick, no pictures.

    python tools/test_rules.py
"""
import json, pathlib, sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
errors, fails, passed = [], [], 0


def check(name, ok, detail=""):
    global passed
    if ok:
        passed += 1
    else:
        fails.append(f"{name} {detail}")
        print("  FAIL", name, detail)


FORWARD = """(waves) => { const g = LF.App.game; g.lives = 999; let n = 0; const to = g.wave + waves;
  while (!g.over && n < 60 * 60 * 30 && g.wave < to) { if (!g.started || g.wave < to) g.callNext(); for (let i = 0; i < 60; i++) { g.step(1 / 60); n++; } LF.UI.onEvents(g.events.splice(0)); } return g.wave; }"""

with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    ctx = b.new_context(viewport={"width": 1280, "height": 800})
    pg = ctx.new_page()
    pg.on("console", lambda m: errors.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
    pg.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    url = (ROOT / "index.html").as_uri()
    ev = pg.evaluate

    def click(sel, wait=120):
        pg.locator(sel).first.click()
        pg.wait_for_timeout(wait)

    pg.goto(url)
    pg.wait_for_timeout(700)
    check("maps are valid", ev("LF.validateMaps().length") == 0)

    # ---- one saved run per level ----
    ev("LF.UI.startLevel('1.1', false)")
    ev("LF.App.game.build('pulse', 0, 3, 2)")
    ev(FORWARD, 3)
    ev("LF.App.game.mined.jade = 50; LF.App.game.earned.jade = 0")
    click("[data-a=pause]")
    click("[data-a=pausemenu]")
    click("[data-a=quit]", 400)
    jade = ev("LF.Save.data.res.jade")
    check("leaving banks what was mined", jade >= 50, str(jade))
    check("menu offers Continue", pg.locator(".mi.main b").inner_text() == "Continue")
    ev("LF.Save.data.levels['1.1'] = { stars: 1, best: 5 }")
    ev("LF.UI.startLevel('1.2', false)")
    ev(FORWARD, 2)
    ev("LF.leaveRun(LF.App.game); LF.App.game = null; LF.UI.showMenu()")
    check("both runs are kept", sorted(ev("Object.keys(LF.Save.data.runs)")) == ["1.1", "1.2"])
    check("Continue opens the newest", ev("LF.Save.data.lastRun") == "1.2")
    click("[data-a=levels]", 200)
    check("level list shows saved runs", pg.locator(".lv small em").count() == 2)
    click(".lv[data-id='1.1']", 200)
    check("asks before starting over", pg.locator("[data-a=fresh]").count() == 1)
    click("[data-a=resume]", 300)
    g = ev("(() => { const g = LF.App.game; return { id: g.map.id, wave: g.wave, towers: g.towers.length, mined: g.mined.jade }; })()")
    check("continues with the same towers and no double crystals", g["id"] == "1.1" and g["towers"] == 1 and g["mined"] == 0, json.dumps(g))
    click("[data-a=resumeplay]")

    # ---- the app is closed in the middle of a wave ----
    ev("LF.App.game.mined.jade += 33.7")
    ev(FORWARD, 1)
    before = ev("LF.Save.data.res.jade")
    ev("LF.App.game.mined.jade += 0.01; window.dispatchEvent(new Event('pagehide'))")
    pg.reload()
    pg.wait_for_timeout(600)
    check("run survives closing the app", ev("!!LF.savedRun('1.1')"))
    held = ev("(() => { const r = LF.savedRun('1.1'); return Math.floor(r.mined.jade + r.earned.jade); })()")
    ev("LF.UI.showLevels()")
    click(".lv[data-id='1.1']", 200)
    click("[data-a=fresh]", 300)
    after = ev("LF.Save.data.res.jade")
    check("starting again still pays the crystals from the closed run", held >= 33 and after == before + held, f"{before} + {held} -> {after}")
    check("fresh start is really fresh", ev("[LF.App.game.wave, LF.App.game.towers.length]") == [0, 0])

    # ---- Continue carries on from the exact moment, enemies and all ----
    ev("LF.Save.reset(); LF.UI.startLevel('1.1', false)")
    ev("for (const [x, y] of [[3, 2], [5, 2]]) LF.App.game.build('pulse', 0, x, y)")
    ev("(() => { const g = LF.App.game; for (let k = 0; k < 6; k++) { g.callNext(); for (let i = 0; i < 90; i++) g.step(1 / 60); } LF.UI.onEvents(g.events.splice(0)); })()")
    state = "(() => { const g = LF.App.game; return { wave: g.wave, coins: g.coins, lives: g.lives, time: Math.round(g.time * 100), foes: g.enemies.length, queue: g.spawnQ.length, hp: Math.round(g.enemies.reduce((a, e) => a + e.hp, 0)), at: Math.round(g.enemies.reduce((a, e) => a + e.d, 0)), left: Object.values(g.waveLeft).filter((v) => v > 0).reduce((a, v) => a + v, 0), kills: g.towers.map((t) => t.kills) }; })()"
    ev("LF.App.paused = true")  # hold still while we compare
    was = ev(state)
    check("there are enemies out and more on the way", was["foes"] > 3 and was["queue"] > 3, json.dumps(was))
    ev("LF.leaveRun(LF.App.game); LF.App.game = null; LF.UI.showMenu()")
    label = pg.locator(".mi.main small").inner_text()
    check("Continue names the wave you're on", label.endswith(f"wave {was['wave']}"), label)
    click("[data-a=resume]", 400)
    now = ev(state)
    check("nothing on the board has changed", now == was, f"{json.dumps(was)} -> {json.dumps(now)}")
    check("it waits, paused, until you press Resume", ev("LF.App.paused") is True and pg.locator(".pausebar").is_visible())
    end = ev("(() => { const g = LF.App.game; g.lives = 1e6; let n = 0; while (!g.over && n < 60 * 60 * 30) { g.step(1 / 60); n++; } g.events.length = 0; return [g.won, g.clearedWave, g.enemies.length]; })()")
    check("and the level can still be finished", end == [True, 15, 0], str(end))

    # ---- the three ways to get free crystals or skip enemies in 1.0.0 ----
    ev("LF.Save.reset(); LF.UI.startLevel('1.1', false)")
    ev("(() => { const g = LF.App.game; while (g.wave < 15) g.callNext(); g.step(1 / 60); LF.UI.onEvents(g.events.splice(0)); LF.leaveRun(g); LF.UI.startLevel('1.1', true); })()")
    n = ev("[LF.App.game.spawnQ.length + LF.App.game.enemies.length, LF.App.game.wave]")
    check("calling every wave, leaving and continuing doesn't remove a single enemy", n[0] > 150 and n[1] == 15, str(n))
    ev("LF.Save.reset(); LF.UI.startLevel('1.1', false); LF.App.game.build('miner', 0, 10, 2)")
    ev("(() => { const g = LF.App.game; for (let i = 0; i < 60 * 600; i++) g.step(1 / 60); })()")
    check("waiting before wave 1 earns nothing", ev("[LF.App.game.mined.jade, LF.App.game.energy]") == [0, 2])
    ev("LF.App.game.lives = 1e6; LF.App.game.callNext()")
    banked = []
    for _ in range(5):
        ev("(() => { const g = LF.App.game; for (let i = 0; i < 60 * 4; i++) g.step(1 / 60); g.events.length = 0; LF.leaveRun(g); LF.UI.startLevel('1.1', true); })()")
        banked.append(ev("LF.Save.data.res.jade"))
    total = ev("LF.Save.data.res.jade + LF.App.game.mined.jade + LF.App.game.earned.jade")
    check("leaving over and over pays exactly what was mined", abs(total - 20 / 3) < 0.05, f"{banked} total {total}")
    click("[data-a=pausemenu]", 200)
    ev("LF.App.game.wave = 4")
    click("[data-a=restart]", 200)
    check("restarting part-way asks first", ev("LF.App.game.wave") == 4 and "Restart this level?" in pg.locator("#modal").inner_text())
    click("#modal [data-a=closemodal]", 200)
    check("and can be cancelled", ev("[LF.App.game.wave, LF.App.modal]") == [4, False])

    # ---- auto early wave: the next wave starts by itself once everything is dead ----
    LULL = """(auto) => { const g = LF.App.game, w = g.wave; g.auto = auto; while (g.spawnQ.length) g.step(1 / 60); for (const e of g.enemies) g.kill(e, null); g.step(1 / 60);
      const left = g.waveT, coins = g.coins; let n = 0; g.events.length = 0; while (g.wave === w && n < 60 * 60) { g.step(1 / 60); n++; }
      const a = g.events.find((v) => v.e === 'auto'); return { after: n / 60, left, got: g.coins - coins, said: a ? a.bonus : null, due: Math.max(0, left - n / 60) * (1 + w * 0.12) }; }"""
    ev("LF.Save.reset(); LF.UI.startLevel('1.1', false); LF.App.game.auto = true; for (let i = 0; i < 600; i++) LF.App.game.step(1 / 60)")
    check("auto early wave never starts the first wave", ev("LF.App.game.wave") == 0)
    ev("LF.App.game.callNext()")
    r = ev(LULL, False)
    check("switched off, the next wave waits for its time", abs(r["after"] - r["left"]) < 0.1 and r["got"] == 0 and r["said"] is None and r["left"] > 5, json.dumps(r))
    r = ev(LULL, True)
    check("switched on, it starts half a second after the last one dies", 0.4 < r["after"] < 0.6 and r["left"] > 5, json.dumps(r))
    check("and pays the same coins as pressing Next wave", r["got"] == r["said"] and r["got"] > 0 and abs(r["got"] - r["due"]) < 1, json.dumps(r))
    PLAY = """(auto) => { LF.UI.startLevel('1.3', false); const g = LF.App.game; g.auto = auto; g.callNext(); let n = 0, dead = 0, all = 0; for (let w = 1; w <= g.totalWaves; w++) for (const q of LF.makeWave(g.map, w)) all += q.n;
      while (!g.over && n < 60 * 60 * 30) { g.step(1 / 60); n++; if (!g.over) for (const e of g.enemies) if (!e.dead) g.kill(e, null); for (const v of g.events.splice(0)) if (v.e === 'kill') dead++; }
      return { won: g.won, wave: g.wave, of: g.totalWaves, cleared: g.clearedWave, missed: all - dead, time: Math.round(g.time) }; }"""
    slow, quick = ev(PLAY, False), ev(PLAY, True)
    check("a whole level on auto: every enemy still comes, then you win", quick["won"] and quick["wave"] == quick["of"] == quick["cleared"] and quick["missed"] == 0, json.dumps(quick))
    check("and it's over sooner", quick["time"] < slow["time"], f"{slow['time']} s -> {quick['time']} s")

    ev("LF.Save.reset(); LF.UI.startLevel('1.1', false); LF.App.game.callNext()")
    pg.wait_for_timeout(150)
    check("it's off to start with", ev("[LF.Save.data.settings.auto, LF.App.game.auto]") == [False, False] and pg.locator("#bEarly").inner_text().endswith("if early"))
    click("[data-a=pause]")
    click("[data-a=pausemenu]", 250)
    check("its switch is on the pause screen", pg.locator("#modal [data-k=auto]").get_attribute("aria-pressed") == "false")
    click("#modal [data-k=auto]")
    check("one press turns it on, for this level too", ev("[LF.Save.data.settings.auto, LF.App.game.auto]") == [True, True] and pg.locator("#modal [data-k=auto]").get_attribute("aria-pressed") == "true")
    click("#modal [data-a=resumeplay]", 200)
    check("the wave button says it's on", pg.locator("#bEarly").inner_text().startswith("Auto +"), pg.locator("#bEarly").inner_text())
    ev("(() => { const g = LF.App.game; while (g.spawnQ.length) g.step(1 / 60); for (const e of g.enemies) g.kill(e, null); g.events.length = 0; })()")
    pg.wait_for_function("LF.App.game.wave === 2", timeout=5000)
    check("the next wave comes by itself and says what it paid", "Called early: +" in pg.locator("#toast").inner_text(), pg.locator("#toast").inner_text())
    ev("(() => { const g = LF.App.game; g.coins = 500; LF.UI.toast('Built Pulse', 'Undo', 4500, () => {}); while (g.spawnQ.length) g.step(1 / 60); for (const e of g.enemies) g.kill(e, null); g.events.length = 0; })()")
    pg.wait_for_function("LF.App.game.wave === 3", timeout=5000)
    check("it never covers an Undo", pg.locator("#toast [data-a=toastact]").is_visible())
    ev("LF.leaveRun(LF.App.game); LF.App.game = null; LF.UI.showMenu()")
    pg.reload()
    pg.wait_for_timeout(500)
    check("it's remembered next time", ev("LF.Save.data.settings.auto") is True)
    click("[data-a=resume]", 300)
    check("and in a level you carry on", ev("[LF.App.game.auto, LF.App.paused]") == [True, True])
    click("[data-a=pausemenu]", 250)
    click("#modal [data-k=auto]")
    check("another press turns it off", ev("[LF.Save.data.settings.auto, LF.App.game.auto]") == [False, False])
    click("#modal [data-a=closemodal]")

    # ---- a win counts even if the app is closed before the results show ----
    ev("LF.Save.reset(); LF.UI.startLevel('1.1', false); LF.App.game.build('pulse', 0, 3, 2); LF.App.game.callNext(); LF.App.game.earned.jade = 25; LF.App.game.finish(true)")
    pg.wait_for_timeout(120)
    pg.reload()
    pg.wait_for_timeout(500)
    check("win is saved at once", ev("LF.cleared('1.1') && LF.Save.data.res.jade === 105 && !LF.savedRun('1.1')"), str(ev("LF.Save.data.res")))

    # ---- saves from version 1.0.0, and maps that changed ----
    old = '{"v":1,"res":{"jade":7},"levels":{"1.1":{"stars":2,"best":14}},"runs":{"1.2":{"id":"1.2","wave":4,"coins":77,"lives":18,"maxLives":20,"energy":3,"energyT":2,"towers":[{"type":"pulse","layer":0,"x":3,"y":1,"lv":2,"spent":60,"mode":"first"}],"mined":{"jade":3,"cobalt":0,"amethyst":0},"earned":{"jade":0,"cobalt":0,"amethyst":0},"kills":{},"cleared":4,"at":5}},"lastRun":"1.2"}'
    ev("(s) => localStorage.setItem('layerfall.v1', s)", old)
    pg.reload()
    pg.wait_for_timeout(500)
    check("an old save still offers wave 5", pg.locator(".mi.main small").inner_text().endswith("wave 5"))
    click("[data-a=resume]", 400)
    r = ev("(() => { const g = LF.App.game; return [g.wave, g.coins, g.towers.length, g.towers[0] && g.towers[0].lv, g.started]; })()")
    check("an old save loads", r == [4, 77, 1, 2, False], str(r))
    ev("(() => { const g = LF.App.game; g.callNext(); for (let i = 0; i < 300; i++) g.step(1 / 60); const s = g.save(); s.enemies[0].path = 7; LF.Save.data.runs['1.2'] = s; LF.UI.startLevel('1.2', true); })()")
    r = ev("[LF.App.game.wave, LF.App.game.enemies.length, LF.App.game.started, LF.App.game.towers.length]")
    check("if a map changed, that wave is played again", r == [4, 0, False, 1], str(r))
    check("a big Endless save stays small", ev("(() => { const g = new LF.Game(LF.mapById('E'), LF.emptyMeta()); while (g.wave < 30) g.callNext(); for (let i = 0; i < 1200; i++) g.step(1 / 60); return JSON.stringify(g.save()).length; })()") < 250000)

    # ---- damaged saves ----
    ev("LF.App.game = null; LF.UI.showMenu()")  # an open level would save itself over these
    for bad in ["{", "null", "[]", '{"res":5,"runs":{"1.1":{"wave":3}},"levels":null,"settings":"x"}', '{"runs":{"9.9":{"towers":[]}},"lastRun":"9.9"}']:
        ev("(s) => localStorage.setItem('layerfall.v1', s)", bad)
        pg.reload()
        pg.wait_for_timeout(350)
        check(f"starts with a damaged save {bad[:24]}", ev("!!(LF.App && LF.App.demo) && LF.Save.data.res.jade === 0"))
        ev("LF.UI.showLevels(); LF.ResearchView.open(); LF.UI.showMenu()")
    ev("LF.Save.reset()")
    pg.reload()
    pg.wait_for_timeout(400)

    # ---- research rules ----
    ev("LF.Save.data.res = { jade: 9999, cobalt: 9999, amethyst: 9999 }")
    check("can't skip ahead in a root", ev("LF.buyResearch('sniper')") is False)
    check("band 2 is shut at the start", ev("LF.buyResearch('drill')") is False)
    check("first step can be bought", ev("LF.buyResearch('pulseDmg')") is True)
    check("then the next", ev("LF.buyResearch('sniper')") is True)
    ev("LF.buyResearch('fallDmg'); LF.Save.data.levels['1.1'] = LF.Save.data.levels['1.2'] = { stars: 1, best: 1 }")
    check("clearing 1.2 opens band 2", ev("LF.buyResearch('drill')") is True)
    check("Drill is unlocked in play", ev("LF.computeMeta().towers.has('drill')"))
    check("band 4 stays shut", ev("LF.bandOpen(4)") is False)
    ids = ev("LF.RESEARCH.map((n) => n.id)")
    check("every step has a worth, a cost and real parents", ev("LF.RESEARCH.every((n) => LF.WORTH[n.id] > 0 && LF.researchCost(n, 0).n > 0 && n.parents.every((p) => LF.research(p)))"))
    ev("for (const m of LF.CAMPAIGN) LF.Save.data.levels[m.id] = { stars: 3, best: 20 }; LF.Save.data.res = { jade: 1e7, cobalt: 1e7, amethyst: 1e7 }")
    left = ev("(() => { let n = 0; for (;;) { const t = LF.suggestResearch(); if (!t || !t.ok) break; LF.buyResearch(t.n.id); if (++n > 900) break; } return LF.RESEARCH.filter((q) => LF.nodeLevel(q.id) < q.max).map((q) => q.id); })()")
    check("everything can be researched", not left, str(left))
    check("no tip once it's all done", ev("LF.suggestResearch()") is None)
    m = ev("(() => { const m = LF.computeMeta(); return [m.towers.size, m.abilities.size]; })()")
    check("all 9 towers and 4 abilities", m == [9, 4], str(m))
    check("slow never reaches a full stop", ev("(() => { const g = new LF.Game(LF.mapById('2.1'), LF.computeMeta()); return g.stats({ type: 'frost', lv: 10 }, 10).slow; })()") <= 0.75)

    # ---- results screen ----
    ev("LF.Save.reset()")
    for m_id in ["1.1", "1.2", "1.3"]:
        ev("(id) => { LF.Save.data.levels[id] = { stars: 1, best: 1 }; }", m_id)
    ev("LF.UI.startLevel('1.4', false); LF.App.game.lives = 19; LF.App.game.finish(true)")
    pg.wait_for_timeout(1300)
    txt = pg.locator("#modal").inner_text()
    check("clearing 1.4 says Endless is open", "Endless is open" in txt, txt[:200])
    check("19 of 20 lives is 3 stars", ev("LF.Save.data.levels['1.4'].stars") == 3)
    pg.keyboard.press("Escape")
    check("Escape can't close the results", pg.locator("#modal").count() == 1)
    click("#modal [data-a=levels]", 200)
    ev("LF.UI.startLevel('1.1', false); LF.App.game.lives = 1; LF.App.game.finish(false)")
    pg.wait_for_timeout(1300)
    check("losing offers Try again", "Try again" in pg.locator("#modal").inner_text())
    click("#modal [data-a=play]", 300)
    check("Try again starts the level", ev("LF.App.game.map.id") == "1.1")

    # ---- keyboard ----
    pg.keyboard.press("Space")
    check("Space starts a wave", ev("LF.App.game.wave") == 1)
    pg.keyboard.press("p")
    check("P pauses", ev("LF.App.paused") is True)
    pg.keyboard.press("Space")
    check("calling a wave un-pauses", ev("[LF.App.paused, LF.App.game.wave]") == [False, 2])
    pg.keyboard.press("f")
    check("F changes speed", ev("LF.App.speed") == 2)
    click("[data-a=speed]")
    pg.keyboard.press("Space")
    check("Space still calls waves after a click", ev("LF.App.game.wave") == 3 and ev("LF.App.speed") == 4)
    pg.keyboard.press("Escape")
    check("Escape opens the pause menu", pg.locator("#modal").count() == 1)
    pg.keyboard.press("Escape")
    check("Escape closes it, still paused", pg.locator("#modal").count() == 0 and ev("LF.App.paused"))
    check("speed is remembered", ev("LF.Save.data.settings.speed") == 4)

    # ---- what stages 3 to 5 add: every enemy, boss, shaft, fork and lift (tools/rules.js) ----
    pg.add_script_tag(path=str(ROOT / "tools" / "rules.js"))
    for what, ok, detail in ev("LFRules()"):
        check(what, ok, detail)

    # ---- every level plays to an end without errors, with every tower and ability in use ----
    for m_id in ev("LF.MAPS.map((m) => m.id)"):
        r = ev("""(id) => { const meta = LF.emptyMeta(); meta.forks = { sniperFork: 'crit', mortarFork: 'cluster' }; meta.fall = 0.1; const g = new LF.Game(LF.mapById(id), meta); g.coins = 1e6; let k = 0;
          const types = LF.TOWER_ORDER; for (const L of g.layers) for (const c of L.cells.values()) if ((c.kind === 'plat' && (c.x + c.y) % 2) || c.kind === 'dep') { const t = c.kind === 'dep' ? 'miner' : types[k++ % 8]; const tw = g.build(t, L.i, c.x, c.y); if (tw) for (let i = 0; i < 5; i++) g.upgrade(tw); }
          let n = 0, bad = 0; g.callNext(); while (!g.over && n < 60 * 60 * 30 && g.wave < 40) { g.step(1 / 60); n++; g.events.length = 0;
            if (n % 600 === 0) { g.energy = 5; g.meta.forks.sniperFork = n % 1200 ? 'crit' : 'pierce'; g.meta.forks.mortarFork = n % 1200 ? 'burn' : 'cluster'; g.cast(LF.ABILITY_ORDER[(n / 600) % 4], { x: 5, y: 5, layer: 0, via: g.layers[0].vias[0] }); g.callNext(); }
            if (n % 60 === 0) for (const e of g.enemies) if (!isFinite(e.x + e.y + e.hp) || e.layer < 0 || e.layer >= g.nL) bad++; }
          return { won: g.won, wave: g.wave, bad, coins: isFinite(g.coins), waveLeft: Object.values(g.waveLeft).every((v) => v >= 0) }; }""", m_id)
        check(f"level {m_id} runs cleanly", r["bad"] == 0 and r["coins"] and r["waveLeft"] and (r["won"] or m_id == "E"), json.dumps(r))
    b.close()

print(f"{passed} checks passed, {len(fails)} failed")
for f in fails:
    print(" -", f)
print("console errors:", json.dumps(errors, indent=1) if errors else "none")
sys.exit(1 if fails or errors else 0)
