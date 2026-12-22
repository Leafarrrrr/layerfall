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
    ev("LF.App.game.mined.jade += 50")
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

    # ---- the app is closed in the middle of a wave ----
    ev("LF.App.game.mined.jade += 33.7")
    ev(FORWARD, 1)
    before = ev("LF.Save.data.res.jade")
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

    # ---- damaged saves ----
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
