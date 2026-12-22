"""Layerfall phone test. Plays the real game with touch in phone emulation, takes pictures and checks the rules hold.

    python tools/test_mobile.py [outdir] [--browser edge|webkit] [--url https://...]

Without --url it serves this folder itself. webkit is the engine iPhones use (python -m playwright install webkit).
"""
import argparse, functools, http.server, json, pathlib, socketserver, sys, threading, time

ROOT = pathlib.Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser()
ap.add_argument("out", nargs="?", default=str(ROOT / "tools" / "shots"))
ap.add_argument("--browser", default="edge", choices=["edge", "webkit"])
ap.add_argument("--url")
ap.add_argument("--port", type=int, default=8765)
args = ap.parse_args()
OUT = pathlib.Path(args.out)
OUT.mkdir(parents=True, exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".js": "text/javascript"}

    def log_message(self, *a):
        pass


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


URL = args.url
if not URL:
    srv = Server(("127.0.0.1", args.port), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    URL = f"http://127.0.0.1:{args.port}/"

from playwright.sync_api import sync_playwright

errors, fails, passed = [], [], 0


def check(name, ok, detail=""):
    global passed
    if ok:
        passed += 1
    else:
        fails.append(f"{name} {detail}")
        print("  FAIL", name, detail)


def watch(pg):
    pg.on("console", lambda m: errors.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
    pg.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))


def shot(pg, name):
    pg.screenshot(path=str(OUT / f"{name}.png"))


def tap(pg, x, y, wait=250):
    pg.touchscreen.tap(x, y)
    pg.wait_for_timeout(wait)


def tap_sel(pg, sel, wait=300):
    pg.locator(sel).first.scroll_into_view_if_needed()
    b = pg.locator(sel).first.bounding_box()
    tap(pg, b["x"] + b["width"] / 2, b["y"] + b["height"] / 2, wait)


def tap_tile(pg, layer, x, y, wait=350):
    p = pg.evaluate("([l, x, y]) => LF.R.tileScreen(l, x, y)", [layer, x, y])
    tap(pg, p[0], p[1], wait)


def fits(pg, name):
    """Nothing important may hang off the screen."""
    bad = pg.evaluate("""() => { const w = innerWidth, h = innerHeight, out = [];
      for (const el of document.querySelectorAll('.top > *, .lt, .ab, .next, .sheet:not(.off), .hint:not(.hidden), .pausebar, .toast:not(.off), .box, .rplay, .mi, .brand')) {
        const r = el.getBoundingClientRect(); if (!r.width) continue;
        if (r.left < -1 || r.right > w + 1 || ((r.top < -1 || r.bottom > h + 1) && !el.closest('.screen, .modal'))) out.push(`${el.className || el.id}: ${[r.left, r.top, r.right, r.bottom].map(Math.round)} in ${w}x${h}`); }
      const nx = document.querySelector('.next'), box = nx && nx.getBoundingClientRect();
      if (box) for (const el of document.querySelectorAll('.ab, .energy')) { const r = el.getBoundingClientRect(); if (r.right > box.left + 1 && r.left < box.right - 1 && r.bottom > box.top + 1 && r.top < box.bottom - 1) out.push(`${el.className} is under the wave button`); }
      return out; }""")
    check(f"{name}: everything fits", not bad, "; ".join(bad))


with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge") if args.browser == "edge" else p.webkit.launch()
    phone = {k: v for k, v in p.devices["iPhone 14"].items() if k != "default_browser_type"}
    phone["viewport"] = {"width": 390, "height": 844}
    ctx = browser.new_context(**phone)
    pg = ctx.new_page()
    watch(pg)
    pg.goto(URL)
    pg.wait_for_timeout(1600)
    shot(pg, "01-menu")
    fits(pg, "menu")
    check("fonts loaded", pg.evaluate("document.fonts.check('600 16px DINish')"))

    # ---- first level, by touch only ----
    tap_sel(pg, "[data-a=levels]")
    shot(pg, "02-levels")
    tap_sel(pg, "[data-a=play][data-id='1.1']", 900)
    shot(pg, "03-level-start")
    fits(pg, "level start")
    tap_tile(pg, 0, 3, 2, 500)
    shot(pg, "04-build-sheet")
    fits(pg, "build sheet")
    tap_sel(pg, ".card[data-t=pulse]", 350)
    shot(pg, "05-card-focused")
    tap_sel(pg, ".card[data-t=pulse]", 400)
    check("built by tapping twice", pg.evaluate("LF.App.game.towers.length") == 1)
    check("paid for it", pg.evaluate("LF.App.game.coins") == 80)
    tap_sel(pg, "[data-a=toastact]", 300)
    check("undo gives all the coins back", pg.evaluate("[LF.App.game.towers.length, LF.App.game.coins]") == [0, 120])
    for x, y in [(3, 2), (7, 3), (4, 5)]:
        tap_tile(pg, 0, x, y)
        tap_sel(pg, ".card[data-t=pulse]")
        tap_sel(pg, ".card[data-t=pulse]", 350)
    check("three towers", pg.evaluate("LF.App.game.towers.length") == 3)
    tap_sel(pg, "#bNext", 400)
    check("wave 1 started", pg.evaluate("LF.App.game.wave") == 1)
    tap_sel(pg, "[data-a=speed]")
    tap_sel(pg, "[data-a=speed]")
    check("speed x4", pg.evaluate("LF.App.speed") == 4)
    pg.wait_for_timeout(4200)
    shot(pg, "06-wave-running")

    # ---- pause, and build while paused ----
    tap_sel(pg, "[data-a=pause]", 500)
    t0 = pg.evaluate("LF.App.game.time")
    pg.wait_for_timeout(500)
    check("pause stops time", pg.evaluate("LF.App.game.time") == t0)
    fits(pg, "paused")
    shot(pg, "07-paused")
    pg.evaluate("LF.App.game.coins += 40")
    tap_tile(pg, 0, 6, 6)
    tap_sel(pg, ".card[data-t=pulse]")
    tap_sel(pg, ".card[data-t=pulse]", 350)
    check("built while paused", pg.evaluate("LF.App.game.towers.length") == 4)
    tap_sel(pg, ".pausebar [data-a=resumeplay]", 400)
    check("resumes", pg.evaluate("LF.App.game.time") > t0)

    # ---- tower sheet, buttons stay put while the numbers change ----
    pg.evaluate("LF.App.game.coins += 100")
    tap_tile(pg, 0, 3, 2, 500)
    shot(pg, "08-tower-sheet")
    fits(pg, "tower sheet")
    same = pg.evaluate("""async () => { const b = document.querySelector('#bUp'), kid = b.firstElementChild; await new Promise(r => setTimeout(r, 600)); return b.firstElementChild === kid; }""")
    check("upgrade button isn't redrawn while idle", same)
    tap_sel(pg, "[data-a=upgrade]")
    check("upgraded", pg.evaluate("LF.App.game.towerAt(0,3,2).lv") == 2)
    tap_sel(pg, "[data-a=close]")

    # ---- leave and continue ----
    pg.wait_for_timeout(300)
    tap_sel(pg, "[data-a=pause]")
    tap_sel(pg, ".pausebar [data-a=pausemenu]", 400)
    shot(pg, "09-pause-menu")
    fits(pg, "pause menu")
    before = pg.evaluate("(() => { const g = LF.App.game; return { wave: g.wave, snap: g.snap.wave }; })()")
    tap_sel(pg, "[data-a=quit]", 900)
    check("continue is offered", pg.locator("[data-a=resume]").count() == 1)
    shot(pg, "10-menu-continue")
    fits(pg, "menu with continue")
    tap_sel(pg, "[data-a=resume]", 800)
    check("continues at the start of that wave", pg.evaluate("LF.App.game.wave") in (before["wave"], before["snap"]))
    check("run isn't lost by looking and leaving", pg.evaluate("(() => { LF.leaveRun(LF.App.game); return !!LF.savedRun('1.1'); })()"))

    # ---- finish the level, then results and research ----
    pg.evaluate("LF.UI.startLevel('1.1', false)")
    pg.wait_for_timeout(300)
    res = pg.evaluate("""() => { const g = LF.App.game; g.coins = 4000; for (const [x, y] of [[3,2],[5,2],[7,3],[4,5],[6,6],[9,5],[5,8],[7,9],[3,3],[7,2]]) g.build('pulse', 0, x, y); g.build('miner', 0, 10, 2);
      let n = 0; while (!g.over && n < 60 * 60 * 20) { if (!g.started) g.callNext(); g.step(1 / 60); n++; } return { won: g.won, lives: g.lives }; }""")
    check("level 1.1 can be won", res["won"], json.dumps(res))
    pg.wait_for_timeout(1500)
    shot(pg, "11-results")
    fits(pg, "results")
    check("crystals banked", pg.evaluate("LF.Save.data.res.jade") > 100)
    tap_sel(pg, ".box [data-a=research]", 900)
    shot(pg, "12-research")
    pos = pg.evaluate("(() => { const RV = LF.ResearchView; return [630 * RV.k + RV.ox, (130 + 42) * RV.k + RV.oy]; })()")
    tap(pg, pos[0], pos[1], 500)
    shot(pg, "13-research-node")
    fits(pg, "research node")
    j = pg.evaluate("LF.Save.data.res.jade")
    tap_sel(pg, "[data-a=rbuy]", 400)
    check("research bought", pg.evaluate("LF.nodeLevel('fallDmg')") == 1 and pg.evaluate("LF.Save.data.res.jade") < j)
    tap_sel(pg, "[data-a=rclose]", 400)
    tap_sel(pg, ".rplay", 900)
    check("research leads to the next level", pg.evaluate("LF.App.game && LF.App.game.map.id") == "1.2")
    shot(pg, "14-two-layers")

    # ---- three layers with everything unlocked ----
    pg.evaluate("""() => { const d = LF.Save.data; for (const n of LF.RESEARCH) d.research[n.id] = Math.ceil(n.max / 2); for (const m of LF.CAMPAIGN) d.levels[m.id] = { stars: 3, best: 20 }; d.res = { jade: 5000, cobalt: 3000, amethyst: 1500 };
      for (const k of ['layers','miner','foe_fast','foe_tank','foe_flyer','foe_armored','foe_healer','foe_diver','foe_boss']) d.hints[k] = 1; LF.Save.save(); LF.UI.startLevel('2.1', false); }""")
    pg.wait_for_timeout(500)
    pg.evaluate("""() => { const g = LF.App.game; g.coins = 9999;
      const want = [['pulse',0,3,2],['mortar',0,6,4],['frost',0,6,6],['drill',0,4,8],['sniper',0,8,3],['miner',0,5,3],['arc',1,7,10],['anchor',1,5,4],['drill',1,2,10],['flak',1,3,2],['frost',1,8,8],['mortar',2,7,6],['arc',2,4,10],['pulse',2,8,8],['sniper',2,5,4]];
      for (const [t, l, x, y] of want) { const tw = g.build(t, l, x, y); if (tw) { tw.lv = 3; g.refresh(tw); } }
      g.wave = 11; g.coins = 640; g.callNext(); LF.UI.tick(1); }""")
    pg.evaluate("LF.App.speed = 2")
    pg.wait_for_timeout(9000)
    shot(pg, "15-three-layers")
    fits(pg, "three layers")
    tap_sel(pg, "#bFan", 700)
    pg.wait_for_timeout(2500)
    shot(pg, "16-fan")
    pos = pg.evaluate("(() => { const c = LF.R.cam(); return LF.R.proj(c, 5.5, 11.5, 1); })()")
    tap(pg, pos[0], pos[1], 700)
    check("tapping a layer in the fan opens it", pg.evaluate("[LF.R.view.hand, LF.R.view.target]") == [1, 0], str(pg.evaluate("[LF.R.view.hand, LF.R.view.target]")))
    pg.evaluate("LF.App.game.energy = 5")
    tap_sel(pg, "[data-a=ab][data-n=freeze]")
    tap_sel(pg, "[data-a=ab][data-n=strike]")
    fits(pg, "aiming")
    e0 = pg.evaluate("LF.App.game.energy")
    tap_tile(pg, 1, 5, 11, 150)
    check("strike lands where you tap", pg.evaluate("LF.App.game.energy") < e0)
    shot(pg, "17-abilities")
    tap_sel(pg, "[data-a=layer][data-l='0']", 500)
    tap_tile(pg, 0, 3, 6, 400)
    tap_sel(pg, ".card[data-t=drill]", 400)
    shot(pg, "18-drill-road")
    fits(pg, "drill card")
    tap_sel(pg, "[data-a=close]")

    # ---- landscape ----
    pg.set_viewport_size({"width": 844, "height": 390})
    pg.wait_for_timeout(700)
    shot(pg, "19-landscape")
    fits(pg, "landscape level")
    tap_sel(pg, "[data-a=pause]", 400)
    fits(pg, "landscape paused")
    shot(pg, "20-landscape-paused")
    tap_sel(pg, ".pausebar [data-a=resumeplay]", 300)
    tap_tile(pg, 0, 8, 3, 500)
    shot(pg, "21-landscape-tower")
    fits(pg, "landscape tower sheet")
    tap_sel(pg, "[data-a=close]")
    tap_sel(pg, "#bFan", 800)
    shot(pg, "22-landscape-fan")
    fps = pg.evaluate("""async () => { const t0 = performance.now(); let n = 0; await new Promise(r => { const f = () => { n++; performance.now() - t0 < 2000 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); }); return Math.round(n / ((performance.now() - t0) / 1000)); }""")
    print("fps in a busy fan:", fps)
    tap_sel(pg, "[data-a=pause]", 300)
    tap_sel(pg, ".pausebar [data-a=pausemenu]", 400)
    fits(pg, "landscape pause menu")
    tap_sel(pg, "[data-a=quit]", 900)
    shot(pg, "23-landscape-menu")
    tap_sel(pg, "[data-a=research]", 900)
    shot(pg, "24-landscape-research")
    fits(pg, "landscape research")

    # ---- other screen sizes: every screen has to fit ----
    for w, h, tag in [(320, 568, "tiny"), (375, 667, "se"), (360, 740, "android"), (430, 932, "max"), (667, 375, "se-land"), (740, 360, "android-land"), (932, 430, "max-land"), (820, 1180, "tablet"), (1180, 820, "tablet-land"), (1440, 900, "desktop")]:
        pg.set_viewport_size({"width": w, "height": h})
        pg.evaluate("LF.UI.showMenu()")
        pg.wait_for_timeout(450)
        fits(pg, f"{tag} menu")
        if tag in ("tiny", "se", "tablet", "desktop"):
            shot(pg, f"size-{tag}-menu")
        pg.evaluate("LF.UI.startLevel('2.1', true)")
        pg.wait_for_timeout(450)
        fits(pg, f"{tag} level")
        tile = pg.evaluate("LF.R.tileSize()")
        check(f"{tag}: tiles are big enough to tap", tile >= 24, f"{tile:.0f}px")
        tap_tile(pg, 0, 3, 6, 400)
        fits(pg, f"{tag} build sheet")
        shot(pg, f"size-{tag}-build")
        tap_sel(pg, "[data-a=close]", 200)

    # ---- offline ----
    if args.browser == "edge" or args.url:
        pg.set_viewport_size({"width": 390, "height": 844})
        pg.goto(URL)
        ready = pg.evaluate("async () => { const r = await navigator.serviceWorker.ready; await new Promise(r => setTimeout(r, 1200)); return !!r.active; }")
        check("offline copy is ready", ready)
        ctx.set_offline(True)
        pg.reload()
        pg.wait_for_timeout(1200)
        check("starts with no internet", pg.evaluate("!!(window.LF && LF.App && LF.App.demo)"))
        check("fonts work with no internet", pg.evaluate("document.fonts.check('600 16px DINish')"))
        tap_sel(pg, "[data-a=levels]")
        tap_sel(pg, "[data-a=play][data-id='1.2']", 700)
        check("plays with no internet", pg.evaluate("LF.App.game && LF.App.game.map.id") == "1.2")
        ctx.set_offline(False)
    browser.close()

print(f"{args.browser}: {passed} checks passed, {len(fails)} failed")
for f in fails:
    print(" -", f)
print("console errors:", json.dumps(errors, indent=1) if errors else "none")
sys.exit(1 if fails or errors else 0)
