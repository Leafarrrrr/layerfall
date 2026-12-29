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
    request_queue_size = 64  # the usual 5 drops files when the computer is busy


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
    # the board slides when a sheet opens or closes: aim once it has stopped, like a person would
    pg.wait_for_function("LF.R.still()")
    p = pg.evaluate("([l, x, y]) => LF.R.tileScreen(l, x, y)", [layer, x, y])
    tap(pg, p[0], p[1], wait)


def notch(pg, t, r, b, l):
    """Pretend the phone has a notch and a home bar (emulators don't)."""
    pg.evaluate("(v) => { ['--st', '--sr', '--sb', '--sl'].forEach((k, i) => document.documentElement.style.setProperty(k, v[i] + 'px')); LF.R.resize(); LF.UI.layout(); }", [t, r, b, l])
    pg.wait_for_timeout(250)


def clear_of_notch(pg, name, t, r, b, l):
    bad = pg.evaluate("""([t, r, b, l]) => { const w = innerWidth, h = innerHeight, out = [];
      for (const el of document.querySelectorAll('.top > *, .lt, .ab, .next, .sheet:not(.off), .hint:not(.hidden), .pausebar button, .toast:not(.off), .box, .rplay, .rtip, .ib, .mi, .brand')) {
        const q = el.getBoundingClientRect(); if (!q.width || el.classList.contains('sp')) continue;
        if (q.left < l - 1 || q.right > w - r + 1 || q.top < t - 1 || q.bottom > h - b + 1) out.push(`${el.className || el.id}: ${[q.left, q.top, q.right, q.bottom].map(Math.round)}`); }
      return out; }""", [t, r, b, l])
    check(f"{name}: clear of the notch and home bar", not bad, "; ".join(bad))


def fits(pg, name):
    """Nothing important may hang off the screen."""
    pg.evaluate("() => Promise.race([Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 1500))]).then(() => 1)")
    bad = pg.evaluate("""() => { const w = innerWidth, h = innerHeight, out = [];
      for (const el of document.querySelectorAll('.top > *, .lt, .ab, .next, .sheet:not(.off), .hint:not(.hidden), .pausebar, .toast:not(.off), .box, .rplay, .mi, .brand')) {
        const r = el.getBoundingClientRect(); if (!r.width) continue;
        if (r.left < -1 || r.right > w + 1 || ((r.top < -1 || r.bottom > h + 1) && !el.closest('.screen, .modal'))) out.push(`${el.className || el.id}: ${[r.left, r.top, r.right, r.bottom].map(Math.round)} in ${w}x${h}`); }
      const nx = document.querySelector('.next'), box = nx && nx.getBoundingClientRect();
      for (const el of document.querySelectorAll('.sheet:not(.off) .btn, .sheet:not(.off) .ib')) { const r = el.getBoundingClientRect(), top = document.elementFromPoint((r.left + r.right) / 2, r.bottom - 4); if (top !== el) out.push(`the sheet's ${el.textContent.trim() || 'close'} button is cut off or covered`); }
      if (box) for (const el of document.querySelectorAll('.ab, .energy')) { const r = el.getBoundingClientRect(); if (r.right > box.left + 1 && r.left < box.right - 1 && r.bottom > box.top + 1 && r.top < box.bottom - 1) out.push(`${el.className} is under the wave button`); }
      return out; }""")
    check(f"{name}: everything fits", not bad, "; ".join(bad))


def whole_menu(pg, tag, inset=None):
    """The pause screen shows everything at once: no scrolling, and the switch is easy to hit."""
    pg.evaluate("document.querySelector('.pausebar [data-a=pausemenu]').click()")
    pg.wait_for_timeout(350)
    fits(pg, f"{tag} pause menu")
    if inset:
        clear_of_notch(pg, f"{tag} pause menu", *inset)
    r = pg.evaluate("""() => { const q = document.querySelector('#modal .in'), b = q.querySelector('[data-k=auto]').getBoundingClientRect(), hit = (y) => document.elementFromPoint((b.left + b.right) / 2, y), el = q.querySelector('[data-k=auto]');
      return [q.scrollHeight - q.clientHeight, hit(b.top - 5) === el && hit(b.bottom + 5) === el]; }""")
    check(f"{tag}: pause menu needs no scrolling", r[0] < 3, str(r))
    check(f"{tag}: the auto early wave switch is big enough to tap", r[1], str(r))
    shot(pg, f"size-{tag}-pause")
    pg.evaluate("document.querySelector('#modal [data-a=closemodal]').click()")
    pg.wait_for_timeout(100)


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
    edge = pg.evaluate("""() => { const g = LF.App.game, kind = (x, y) => (g.cell(0, x, y) || {}).kind;
      for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) if (kind(x, y) === 'plat' && kind(x + 1, y) === 'road' && kind(x + 2, y) !== 'road') {
        const c = LF.R.tileScreen(0, x, y), s = LF.R.tileSize(); return { x, y, near: [c[0] + s * 0.5 + 6, c[1]], mid: [c[0] + s, c[1]] }; } }""")
    tap(pg, *edge["near"], 400)
    check("a tap just beside a tile picks that tile", pg.evaluate("LF.App.sel && [LF.App.sel.x, LF.App.sel.y]") == [edge["x"], edge["y"]], json.dumps(edge))
    tap_sel(pg, "[data-a=close]")
    tap(pg, *edge["mid"], 300)
    check("a tap on the middle of the road picks nothing", pg.evaluate("LF.App.sel") is None)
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
    tap_sel(pg, "#modal [data-k=auto]")
    check("auto early wave switches on with a tap", pg.evaluate("[LF.Save.data.settings.auto, LF.App.game.auto]") == [True, True])
    shot(pg, "09-pause-menu-auto")
    tap_sel(pg, "#modal [data-k=auto]")
    check("and off again", pg.evaluate("[LF.Save.data.settings.auto, LF.App.game.auto]") == [False, False])
    look = "(() => { const g = LF.App.game; return [g.wave, g.coins, g.lives, g.enemies.length, g.spawnQ.length, g.towers.length]; })()"
    before = pg.evaluate(look)
    tap_sel(pg, "[data-a=quit]", 900)
    check("continue is offered", pg.locator("[data-a=resume]").count() == 1)
    shot(pg, "10-menu-continue")
    fits(pg, "menu with continue")
    tap_sel(pg, "[data-a=resume]", 800)
    after = pg.evaluate(look)
    check("continues from the exact moment you left", after == before, f"{before} -> {after}")
    check("waits for you, paused", pg.evaluate("LF.App.paused"))
    fits(pg, "continued")
    tap_sel(pg, ".pausebar [data-a=resumeplay]", 400)
    check("then carries on", pg.evaluate("LF.App.paused") is False)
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
    pos = pg.evaluate("(() => { const RV = LF.ResearchView, p = LF.Roots.pos(LF.research('fallDmg')); return [p.x * RV.k + RV.ox, p.y * RV.k + RV.oy]; })()")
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
    # resizing wipes the canvas, so it has to be drawn again before the browser gets to show it
    pg.evaluate("""() => { const R = LF.R, cv = document.getElementById('cv'), size = R.resize, frame = R.frame; window.__blank = 0; window.__turned = 0; let wiped = false;
      R.resize = function () { size.call(R); wiped = true; window.__turned++; setTimeout(() => { if (wiped) window.__blank++; }, 0); };
      R.frame = function (dt) { frame.call(R, dt); if (!wiped) return; wiped = false; const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); x.drawImage(cv, -(cv.width >> 1), -(cv.height >> 1)); if (!x.getImageData(0, 0, 1, 1).data[3]) window.__blank++; };
      window.__undo = () => { delete R.resize; delete R.frame; }; }""")
    pg.set_viewport_size({"width": 844, "height": 390})
    pg.wait_for_timeout(700)
    check("turning the phone never shows a blank frame", pg.evaluate("[window.__turned > 0, window.__blank]") == [True, 0], str(pg.evaluate("[window.__turned, window.__blank]")))
    pg.evaluate("window.__undo()")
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
    for w, h, tag in [(320, 568, "tiny"), (375, 667, "se"), (360, 740, "android"), (430, 932, "max"), (667, 375, "se-land"), (740, 360, "android-land"), (932, 430, "max-land"), (820, 1180, "tablet"), (1180, 820, "tablet-land"), (1440, 900, "desktop"),
                      (390, 664, "iphone-tab"), (750, 342, "iphone-tab-land"), (375, 553, "se-tab"), (667, 331, "se-tab-land"), (360, 616, "android-tab"), (740, 290, "android-tab-land"), (568, 320, "tiny-land"), (320, 454, "tiny-tab")]:
        pg.set_viewport_size({"width": w, "height": h})
        pg.evaluate("LF.UI.showMenu()")
        pg.wait_for_timeout(450)
        fits(pg, f"{tag} menu")
        if tag in ("tiny", "se", "tablet", "desktop"):
            shot(pg, f"size-{tag}-menu")
        pg.evaluate("LF.UI.startLevel('2.1', true)")
        pg.wait_for_timeout(450)
        fits(pg, f"{tag} level, paused")
        whole_menu(pg, tag)
        pg.evaluate("document.querySelector('.pausebar [data-a=resumeplay]').click(); LF.App.speed = 1")
        pg.wait_for_timeout(200)
        fits(pg, f"{tag} level")
        tile = pg.evaluate("LF.R.tileSize()")
        reach = tile + 2 * min(0.35 * tile, 9)  # taps on the road beside a tile count too
        check(f"{tag}: tiles are big enough to tap", tile >= 20 and reach >= 34, f"{tile:.0f}px, {reach:.0f}px with the forgiving edge")
        tap_tile(pg, 0, 3, 6, 400)
        pg.evaluate("document.querySelector('.card[data-t=drill]').click()")
        fits(pg, f"{tag} build sheet")
        check(f"{tag}: build sheet needs no scrolling", pg.evaluate("(() => { const s = document.querySelector('#sheet'); return s.scrollHeight - s.clientHeight; })()") < 3)
        shot(pg, f"size-{tag}-build")
        tap_sel(pg, "[data-a=close]", 200)
        tap_tile(pg, 0, 6, 4, 400)
        fits(pg, f"{tag} tower sheet")
        check(f"{tag}: tower sheet is open", pg.locator("#bUp").count() == 1)
        shot(pg, f"size-{tag}-tower")
        pg.evaluate("LF.UI.showMenu(); LF.App.game = null; LF.ResearchView.open()")
        for node in ("pulseDmg", "drill", "sniperFork"):
            pg.evaluate("(id) => LF.ResearchView.onClick('rtip', { dataset: { id } })", node)
            fits(pg, f"{tag} research, {node}")
            shot(pg, f"size-{tag}-{node}")

    # ---- phones with a notch, both ways up ----
    for w, h, tag, inset in [(393, 852, "notch", (59, 0, 34, 0)), (852, 393, "notch-land", (0, 59, 21, 59)), (844, 390, "iphone14-land", (0, 47, 21, 47)), (812, 375, "mini-land", (0, 50, 21, 50))]:
        pg.set_viewport_size({"width": w, "height": h})
        pg.evaluate("LF.UI.showMenu()")
        notch(pg, *inset)
        clear_of_notch(pg, f"{tag} menu", *inset)
        shot(pg, f"{tag}-1-menu")
        pg.evaluate("LF.UI.startLevel('2.1', true)")
        pg.wait_for_timeout(400)
        clear_of_notch(pg, f"{tag} paused", *inset)
        whole_menu(pg, tag, inset)
        shot(pg, f"{tag}-2-paused")
        pg.evaluate("document.querySelector('.pausebar [data-a=resumeplay]').click()")
        tap_tile(pg, 0, 3, 6, 400)
        tap_sel(pg, ".card[data-t=drill]", 400)
        clear_of_notch(pg, f"{tag} build sheet", *inset)
        fits(pg, f"{tag} build sheet")
        check(f"{tag}: build sheet needs no scrolling", pg.evaluate("(() => { const s = document.querySelector('#sheet'); return s.scrollHeight - s.clientHeight; })()") < 3)
        shot(pg, f"{tag}-3-build")
        tap_sel(pg, "[data-a=close]", 250)
        tap_tile(pg, 0, 6, 4, 400)
        fits(pg, f"{tag} tower sheet")
        shot(pg, f"{tag}-5-tower")
        pg.evaluate("LF.App.game = null; LF.ResearchView.open()")
        pg.wait_for_timeout(300)
        clear_of_notch(pg, f"{tag} research", *inset)
        shot(pg, f"{tag}-4-research")
    notch(pg, 0, 0, 0, 0)

    # ---- phones that can't draw in 3D, and a graphics chip that drops out ----
    NO3D = "{ const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; }"
    FILL = """() => { LF.UI.startLevel('2.1', false); const g = LF.App.game; g.coins = 9999; for (const [t, x, y] of [['pulse', 3, 2], ['mortar', 6, 4], ['frost', 6, 6]]) g.build(t, 0, x, y); g.coins = 900; g.callNext(); }"""
    UNLOCK = "() => { for (const n of LF.RESEARCH) LF.Save.data.research[n.id] = 1; for (const m of LF.CAMPAIGN) LF.Save.data.levels[m.id] = { stars: 3, best: 20 }; for (const k of ['build', 'start', 'layers', 'miner']) LF.Save.data.hints[k] = 1; }"
    c2 = browser.new_context(**phone)
    q = c2.new_page()
    watch(q)
    q.add_init_script(NO3D)
    q.goto(URL)
    q.wait_for_timeout(1500)
    check("no WebGL2: the plain board steps in", q.evaluate("!!(window.LF && LF.Renderer2D && LF.R instanceof LF.Renderer2D)"))
    fits(q, "no WebGL2, menu")
    q.evaluate(UNLOCK)
    q.evaluate(FILL)
    tap_tile(q, 0, 6, 4, 500)
    check("no WebGL2: a tap opens the tower, with a still picture", q.evaluate("(() => { const s = document.querySelector('.hbox .still'); return !!document.querySelector('#bUp') && !!s && s.offsetWidth > 40; })()"))
    tap_sel(q, "#bUp", 200)
    check("no WebGL2: upgrades", q.evaluate("LF.App.game.towerAt(0, 6, 4).lv") == 2)
    shot(q, "26-no-3d")
    q.evaluate("LF.App.game = null; LF.ResearchView.open()")
    q.wait_for_timeout(300)
    q.evaluate("LF.ResearchView.onClick('rtip', { dataset: { id: 'drill' } })")
    fits(q, "no WebGL2, research")
    c2.close()
    c2 = browser.new_context(**phone)
    q = c2.new_page()
    watch(q)
    q.goto(URL)
    q.wait_for_timeout(1500)
    q.evaluate(UNLOCK)
    q.evaluate(FILL)
    lose = q.evaluate("() => { if (!LF.R.S) return false; window.__x = LF.R.S.gl.getExtension('WEBGL_lose_context'); if (!window.__x) return false; window.__x.loseContext(); return true; }")
    if lose:
        q.wait_for_timeout(600)
        t0 = q.evaluate("LF.App.game.time")
        q.wait_for_timeout(500)
        check("chip gone: the level carries on", q.evaluate("LF.R.S.lost && LF.App.game.time") > t0)
        q.evaluate("window.__x.restoreContext()")
        q.wait_for_timeout(900)
        check("chip back: 3D again", q.evaluate("LF.R instanceof LF.Renderer && !LF.R.S.lost"))
        q.evaluate("LF.App.game.lives = 77; window.__x.loseContext()")
        q.wait_for_timeout(5600)
        check("chip gone for good: the plain board takes over, same level", q.evaluate("LF.R instanceof LF.Renderer2D && LF.R.game === LF.App.game && LF.App.game.lives > 20"))
        tap_tile(q, 0, 6, 6, 500)
        check("and taps still work", q.evaluate("LF.App.sel && LF.App.sel.tower && LF.App.sel.tower.type") == "frost")
        shot(q, "27-chip-gone")
    else:
        print("  (this browser can't fake losing the graphics chip)")
    c2.close()

    # ---- offline: the server really goes away ----
    if not args.url:
        pg.set_viewport_size({"width": 390, "height": 844})
        pg.goto(URL)
        ready = pg.evaluate("async () => { if (!navigator.serviceWorker) return 'no service workers here'; const r = await navigator.serviceWorker.ready; for (let i = 0; i < 40 && !navigator.serviceWorker.controller; i++) await new Promise(q => setTimeout(q, 100)); return !!r.active; }")
        check("offline copy is ready", ready is True, str(ready))
        srv.shutdown()
        srv.server_close()
        pg.reload()
        pg.wait_for_timeout(1500)
        check("starts with no server at all", pg.evaluate("!!(window.LF && LF.App && LF.App.demo)"))
        check("fonts work with no server", pg.evaluate("document.fonts.check('600 16px DINish')"))
        tap_sel(pg, "[data-a=levels]")
        tap_sel(pg, "[data-a=play][data-id='1.2']", 700)
        check("plays with no server", pg.evaluate("LF.App.game && LF.App.game.map.id") == "1.2")
        shot(pg, "25-offline")
        q = ctx.new_page()  # the plain board is a separate file: it has to be in the offline copy too
        watch(q)
        q.add_init_script(NO3D)
        q.goto(URL)
        q.wait_for_timeout(1500)
        check("plain board with no server", q.evaluate("!!(window.LF && LF.Renderer2D && LF.R instanceof LF.Renderer2D && LF.App.demo)"))
        q.close()
    elif args.browser == "edge":  # Playwright's WebKit can't fake being offline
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
