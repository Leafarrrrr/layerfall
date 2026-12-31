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


def launch(p):
    """The browser. On a busy computer WebKit needs seconds for one 3D picture, so nothing gives up early."""
    b = p.chromium.launch(channel="msedge") if args.browser == "edge" else p.webkit.launch()
    fresh = b.new_context

    def patient(**k):
        c = fresh(**k)
        c.set_default_timeout(180000)
        return c

    b.new_context = patient
    return b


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
      for (const el of document.querySelectorAll('.lt .cnt, .next b, .next small, .next .prev')) { if (!el.textContent || !el.getClientRects().length) continue; const t = document.createRange(); t.selectNodeContents(el); const r = t.getBoundingClientRect(), q = el.closest('button').getBoundingClientRect(); if (r.left < q.left + 4 || r.right > q.right - 2 || r.top < q.top || r.bottom > q.bottom) out.push(`"${el.textContent}" spills out of its button`); }
      if (box) for (const el of document.querySelectorAll('.ab, .energy')) { const r = el.getBoundingClientRect(); if (r.right > box.left + 1 && r.left < box.right - 1 && r.bottom > box.top + 1 && r.top < box.bottom - 1) out.push(`${el.className} is under the wave button`); }
      return out; }""")
    check(f"{name}: everything fits", not bad, "; ".join(bad))


def fingers(pg, frm, to, steps=10, hold=120, end="pointerup"):
    """Put one or two fingers down, move them, let go. Playwright can't pinch, so this sends what a phone would send."""
    pg.evaluate("""async ([frm, to, steps, hold, end]) => { const cv = LF.R.cv, wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const send = (type, i, x, y) => cv.dispatchEvent(new PointerEvent(type, { pointerId: 900 + i, pointerType: 'touch', isPrimary: !i, clientX: x, clientY: y, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true }));
      frm.forEach((p, i) => send('pointerdown', i, ...p));
      for (let k = 1; k <= steps; k++) { frm.forEach((p, i) => send('pointermove', i, p[0] + ((to[i][0] - p[0]) * k) / steps, p[1] + ((to[i][1] - p[1]) * k) / steps)); await wait(16); }
      await wait(hold); to.forEach((p, i) => send(end, i, ...p)); }""", [frm, to, steps, hold, end])


def under(pg, x, y):
    return pg.evaluate("([x, y]) => { const p = LF.R.pick(x, y); return p && [p.layer, p.fx, p.fy]; }", [x, y])


def same_place(a, b, far):
    return bool(a and b and a[0] == b[0] and abs(a[1] - b[1]) < far and abs(a[2] - b[2]) < far)


RIG = "(() => { const r = LF.R.rig, q = r.at[r.m], b = document.querySelector('#bWhole'); return { k: +q.k.toFixed(3), x: +q.x.toFixed(2), y: +q.y.toFixed(2), moved: r.moved(), button: !b.classList.contains('off'), sel: LF.App.sel && [LF.App.sel.layer, LF.App.sel.x, LF.App.sel.y] }; })()"
SHOWN = """() => { const g = LF.App.game, R = LF.R, a = R.area; let out = 0, n = 0; for (const c of g.layers[R.view.hand].cells.values()) { const p = R.tileScreen(R.view.hand, c.x, c.y); n++; if (p[0] < a.x || p[0] > a.x + a.w || p[1] < a.y || p[1] > a.y + a.h) out++; } return [n, out]; }"""


def settle(pg):
    pg.wait_for_function("LF.R.still()")
    pg.evaluate("LF.UI.tick(1)")


def whole_button(pg, name, must=True):
    """The button that puts the camera back: there when you need it, with nothing on top of it or underneath."""
    settle(pg)
    pg.wait_for_timeout(260)
    bad = pg.evaluate("""(must) => { const b = document.querySelector('#bWhole'), r = b.getBoundingClientRect(), seen = (q) => getComputedStyle(q).visibility !== 'hidden'; if (!seen(b)) return must ? ['it is missing'] : [];
      const out = [], e = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); if (!e || !e.closest('#bWhole')) out.push('something covers it');
      if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) out.push('it is off the screen');
      for (const q of document.querySelectorAll('.top > *:not(.sp), .lt, .ab, .energy, .next, .sheet:not(.off), .hint:not(.hidden), .pausebar, .aimbar:not(.hidden), .toast:not(.off)')) { const s = q.getBoundingClientRect(); if (s.width && seen(q) && s.left < r.right && s.right > r.left && s.top < r.bottom && s.bottom > r.top) out.push('it overlaps ' + (q.id || q.className)); }
      return out; }""", must)
    check(f"{name}: the button that puts the camera back is in the clear", not bad, "; ".join(bad))


def camera(pg, name):
    """Zooming and moving on whichever board is drawing. Expects a level with a few towers, looking straight at layer 1."""
    ax, ay, aw, ah = pg.evaluate("(() => { const a = LF.R.area; return [a.x, a.y, a.w, a.h]; })()")
    cx, cy = ax + aw * 0.4, ay + ah * 0.45
    settle(pg)
    check(f"{name}: starts with the whole board in view", pg.evaluate(SHOWN)[1] == 0 and pg.evaluate(RIG)["button"] is False, str(pg.evaluate(RIG)))
    a = under(pg, cx, cy)
    fingers(pg, [(cx - 25, cy), (cx + 25, cy)], [(cx - 70, cy), (cx + 70, cy)])
    settle(pg)
    r, b = pg.evaluate(RIG), under(pg, cx, cy)
    check(f"{name}: a pinch zooms in", r["k"] > 2, str(r))
    check(f"{name}: and keeps the same spot under your fingers", same_place(a, b, 0.12), f"{a} -> {b}")
    check(f"{name}: a pinch picks nothing", r["sel"] is None, str(r))
    a = under(pg, cx + 60, cy + 60)
    fingers(pg, [(cx + 60, cy + 60)], [(cx - 20, cy - 60)])
    settle(pg)
    r, b = pg.evaluate(RIG), under(pg, cx - 20, cy - 60)
    check(f"{name}: a drag moves the board with your finger", same_place(a, b, 0.3), f"{a} -> {b}")
    check(f"{name}: a drag picks nothing", r["sel"] is None, str(r))
    fingers(pg, [(cx - 30, cy), (cx + 30, cy)], [(cx - 30, cy), (cx + 30, cy)], steps=1, hold=30)
    check(f"{name}: a tap with two fingers picks nothing", pg.evaluate(RIG)["sel"] is None)
    settle(pg)
    t = pg.evaluate("""() => { const g = LF.App.game, R = LF.R, a = R.area; let best = null, bd = 1e9; for (const c of g.layers[R.view.hand].cells.values()) { if (c.kind !== 'plat' || g.towerAt(R.view.hand, c.x, c.y)) continue; const p = R.tileScreen(R.view.hand, c.x, c.y), d = Math.hypot(p[0] - a.x - a.w / 2, p[1] - a.y - a.h / 2); if (d < bd) { bd = d; best = [R.view.hand, c.x, c.y]; } } return best; }""")
    tap_tile(pg, *t, wait=450)
    check(f"{name}: a tap while zoomed in picks the right tile", pg.evaluate(RIG)["sel"] == t, f"{t} {pg.evaluate(RIG)}")
    settle(pg)
    clear = pg.evaluate("([l, x, y]) => { const p = LF.R.tileScreen(l, x, y), s = document.querySelector('#sheet').getBoundingClientRect(); return p[1] < s.top || p[0] < s.left; }", t)
    check(f"{name}: and the panel doesn't cover it", clear)
    tap_sel(pg, "[data-a=close]")
    fingers(pg, [(cx, cy)], [(cx + 60, cy + 40)], hold=0, end="pointercancel")
    settle(pg)
    check(f"{name}: a finger the phone takes away does no harm", pg.evaluate("LF.R.rig.grip === null && LF.App.sel === null"))
    for dx, dy in ((240, 300), (-260, -340)):
        for _ in range(5):
            fingers(pg, [(cx - dx / 2, cy - dy / 2)], [(cx + dx / 2, cy + dy / 2)], steps=4, hold=0)
        settle(pg)
        check(f"{name}: you can't lose the board", pg.evaluate("(() => { const r = LF.R.rig, g = LF.App.game, p = LF.R.pick(...r.mid()); return r.over(0, r.at[0]).every((v) => Math.abs(v) < 0.01) && !!p && p.fx > -0.5 && p.fy > -0.5 && p.fx < g.W + 0.5 && p.fy < g.H + 0.5; })()"), str(pg.evaluate(RIG)))
    whole_button(pg, name)
    tap_sel(pg, "#bWhole", 200)
    settle(pg)
    r = pg.evaluate(RIG)
    check(f"{name}: one tap shows the whole board again", pg.evaluate(SHOWN)[1] == 0 and not r["moved"] and not r["button"], str(r))
    # far too close, then all the way out
    fingers(pg, [(cx - 12, cy), (cx + 12, cy)], [(cx - 140, cy), (cx + 140, cy)])
    settle(pg)
    check(f"{name}: zoom has a limit", pg.evaluate("LF.R.rig.at[0].k <= LF.R.rig.near(0) + 0.001"), str(pg.evaluate(RIG)))
    for _ in range(3):
        fingers(pg, [(cx - 130, cy), (cx + 130, cy)], [(cx - 25, cy), (cx + 25, cy)])
    settle(pg)
    r = pg.evaluate(RIG)
    check(f"{name}: pinched all the way out, everything is in view", pg.evaluate(SHOWN)[1] == 0 and 0.59 < r["k"] <= 1 and r["x"] == r["y"] == 0, str(r))
    pg.evaluate("LF.R.rig.reset()")
    settle(pg)
    # a mouse and a keyboard
    a = under(pg, cx, cy)
    pg.evaluate("([x, y]) => { for (let i = 0; i < 4; i++) LF.R.cv.dispatchEvent(new WheelEvent('wheel', { clientX: x, clientY: y, deltaY: -100, bubbles: true, cancelable: true })); }", [cx, cy])
    settle(pg)
    r, b = pg.evaluate(RIG), under(pg, cx, cy)
    check(f"{name}: the mouse wheel zooms in on the pointer", r["k"] > 1.6 and same_place(a, b, 0.12), f"{r} {a} -> {b}")
    pg.keyboard.press("0")
    settle(pg)
    check(f"{name}: 0 shows it all", pg.evaluate(RIG)["moved"] is False)
    pg.keyboard.press("+")
    pg.keyboard.press("+")
    pg.keyboard.press("ArrowRight")
    settle(pg)
    r = pg.evaluate(RIG)
    check(f"{name}: + zooms and arrows move", r["k"] > 1.4 and r["x"] > 0.3, str(r))
    pg.keyboard.press("-")
    pg.keyboard.press("-")
    settle(pg)
    check(f"{name}: - goes back out", pg.evaluate(RIG)["k"] == 1, str(pg.evaluate(RIG)))
    pg.keyboard.press("0")
    settle(pg)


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


# research: own `part` of every level (and the two forks, or not), with plenty of crystals, and look at the roots
# what stages 3 to 5 bring to the screen: the longer level list, hints with a picture, a boss's card and its health, four layer buttons
LIST = """() => { const out = [], sc = document.querySelector('.levels'); if (sc.scrollWidth > sc.clientWidth + 1) out.push('the list is wider than the screen');
  const text = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r; };
  for (const r of document.querySelectorAll('.lv')) { const b = r.querySelector('b'), q = r.getBoundingClientRect(), a = r.querySelector('.art').getBoundingClientRect(), last = [...b.parentElement.children].pop().getBoundingClientRect();
    if (b.getBoundingClientRect().height > 34) out.push(r.dataset.id + ': its name takes two lines'); if (last.bottom > q.bottom - 2) out.push(r.dataset.id + ' runs out of its row'); if (Math.max(...[...text(b).getClientRects()].map((c) => c.right)) > a.left + 26) out.push(r.dataset.id + ': its name is under its picture'); }
  for (const h of document.querySelectorAll('.stage-h')) { const t = h.querySelector('span'); if (h.querySelector('small').getBoundingClientRect().height > 22 || t.scrollWidth > t.clientWidth + 1) out.push(t.textContent + ': too long'); }
  const h = document.querySelector('.bar h2').getBoundingClientRect(), t = document.querySelector('.tally').getBoundingClientRect(), k = [...document.querySelectorAll('.bar .ib')].pop().getBoundingClientRect(); if (h.height > 40 || t.height > 30) out.push('the title or the stars take two lines'); if (h.right > t.left - 6 || t.right > k.left - 4 || k.right > innerWidth - 13) out.push('the title bar is too full');
  return out; }"""
TOP = """(what) => { const out = [], W = innerWidth, H = innerHeight, R = (s) => { const e = typeof s === 'string' ? document.querySelector(s) : s; if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return r.width && getComputedStyle(e).visibility !== 'hidden' ? r : null; };
  const over = (a, b) => a && b && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1, here = (n, r) => { if (!r) out.push(n + ' is missing'); else if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) out.push(n + ' is off the screen'); };
  const rs = [...document.querySelectorAll('.layerbar .lt')].map(R); rs.forEach((r, i) => { here('layer button ' + (i + 1), r); rs.forEach((q, k) => { if (k > i && over(r, q)) out.push(`layer buttons ${i + 1} and ${k + 1} overlap`); }); });
  const wb = R('.wavebox'); for (const q of ['.top .pill', '#sCoins', '#sLives', '.layerbar .lt']) if (over(wb, R(q))) out.push('the wave box is on ' + q); const t = document.querySelector('#hWhat').parentElement; if (t.scrollWidth > t.clientWidth + 1) out.push('the wave text is cut off');
  if (what === 'hint') { const h = R('.hint'); here('the hint', h); if (!R('.hint .pi') && !R('.hint > svg')) out.push('the hint has no picture'); for (const q of ['.tray .next', '#abils', '.wavebox']) if (over(h, R(q))) out.push('the hint is over ' + q); }
  if (what === 'boss') { here('the name', R('.bosscard .nm')); here('its picture', R('.bosscard .pi')); const b = document.querySelector('.bosscard b'); if (b.getBoundingClientRect().height > 60) out.push('the name takes two lines'); if (over(R('.bosscard'), R('#sLives'))) out.push('it covers your lives'); }
  if (what === 'bar' && !document.querySelector('.wavebox.boss')) out.push('no boss health'); return out; }"""


def late(pg, tag, inset=None):
    """The same for one size of screen."""
    pg.evaluate("LF.App.game = null; LF.UI.showLevels()")
    pg.wait_for_timeout(200)
    bad = pg.evaluate(LIST)
    check(f"{tag}: the level list fits", not bad, "; ".join(bad))
    if inset:
        clear_of_notch(pg, f"{tag} level list", *inset)
    for lv in ("4.3", "5.1"):
        pg.evaluate("(id) => { delete LF.Save.data.hints['rule_' + LF.mapById(id).rule]; LF.UI.startLevel(id, false); }", lv)
        pg.wait_for_timeout(250)
        bad = pg.evaluate(TOP, "hint")
        check(f"{tag}, {lv}: the hint fits", not bad, "; ".join(bad))
        if inset:
            clear_of_notch(pg, f"{tag}, {lv}", *inset)
        if tag in ("tiny", "se-land", "tablet", "desktop"):
            shot(pg, f"size-{tag}-{lv}")
    pg.evaluate("() => { LF.UI.startLevel('5.4', false); const g = LF.App.game; g.started = true; g.wave = g.totalWaves - 1; g.callNext(); LF.UI.tick(1); LF.App.paused = true; }")
    pg.wait_for_timeout(900)
    bad = pg.evaluate(TOP, "boss")
    check(f"{tag}: the boss's card fits", not bad, "; ".join(bad))
    if tag in ("tiny", "se-land", "tablet", "desktop"):
        shot(pg, f"size-{tag}-boss")
    pg.evaluate("""() => { const g = LF.App.game; for (let i = 0; i < 900; i++) g.step(1 / 60); g.events.length = 0; g.coins = 12345; const e = g.named(); if (e) { e.shell *= 0.6; e.hp *= 0.86; }
      document.querySelectorAll('.bosscard').forEach((q) => q.remove()); g.countOn = (i) => [104, 87, 23, 6][i]; g.incoming = (i) => [0, 12, 9, 3][i]; LF.UI.tick(1); }""")
    bad = pg.evaluate(TOP, "bar")
    check(f"{tag}: four crowded layers and the boss's health fit", not bad, "; ".join(bad))
    fits(pg, f"{tag}, four layers")
    pg.evaluate("LF.App.paused = false; LF.App.game = null; LF.UI.showMenu()")


PLAYED = """([id, plain]) => { LF.UI.startLevel(id, false); const g = LF.App.game, m = g.map, kinds = Object.keys(m.pool), R = LF.R, all = LF.TOWER_ORDER.filter((t) => t !== 'miner'); g.coins = 1e6; g.started = true; g.lives = g.maxLives = 999; let k = 0;
  for (const L of g.layers) for (const c of L.cells.values()) if (c.kind === 'dep' || (c.kind === 'plat' && (c.x * 7 + c.y * 3) % 9 === 0)) { const t = g.build(c.kind === 'dep' ? 'miner' : all[k++ % 8], L.i, c.x, c.y); if (t) { t.lv = 1 + (k % 9); g.refresh(t); } }
  g.wave = 6; g.waveT = 1e6; const real = g.hit; g.hit = function (e, a, t, h) { real.call(this, e, a * 0.02, t, h); };
  const send = (type) => { g.waveLeft[6] = (g.waveLeft[6] || 0) + 1; g.spawn({ type, path: 0, wave: 6 }); }; if (m.big) send(m.big); for (let n = 0; n < 60 * 16; n++) { if (n % 40 === 0 && n < 900) send(kinds[(n / 40) % kinds.length]); g.step(1 / 60); if (n % 6 === 0) R.frame(1 / 10); }
  g.coins = 420; const on = new Set(g.enemies.map((e) => e.type)); LF.UI.tick(1); return { stone: plain || LF.LOOKS[LF.stageOf(m).look] === R.look, kinds: on.size, of: kinds.length, layers: g.nL }; }"""


def stages(pg, plain=False):
    """Every level of stages 3 to 5 with a bit of everything on it, flat and fanned out."""
    for lv in pg.evaluate("LF.CAMPAIGN.filter((m) => m.stage > 2).map((m) => m.id)"):
        r = pg.evaluate(PLAYED, [lv, plain])
        check(f"{lv}: runs in its own stone, with its enemies on the road", r["stone"] and r["kinds"] >= r["of"] - 2, str(r))
        if lv in ("3.4", "4.3", "4.4", "5.2", "5.3", "5.4"):
            pg.wait_for_timeout(250)
            shot(pg, f"{'plain' if plain else 'stage'}-{lv}")
            pg.evaluate("document.querySelector('#bFan').click()")
            pg.wait_for_timeout(700)
            shot(pg, f"{'plain' if plain else 'stage'}-{lv}-fan")
    if plain:
        return
    for lv, layer, find, says in (("4.1", 0, "q.gate", "opens and shuts"), ("4.3", 0, "q.fork", "arrow points"), ("5.3", 1, "q.kind === 'lift'", "Lift: "), ("5.3", 0, "q.rise", "come back up")):
        pg.evaluate("(id) => LF.UI.startLevel(id, false)", lv)
        tap_sel(pg, f"[data-a=layer][data-l='{layer}']", 300)
        x, y = pg.evaluate(f"(() => {{ const c = [...LF.App.game.layers[{layer}].cells.values()].find((q) => {find}); return [c.x, c.y]; }})()")
        tap_tile(pg, layer, x, y, 250)
        said = pg.locator("#toast").inner_text()
        check(f"{lv}: a tap says what the {says.strip(': ')} thing is", says in said, said)


OWN = """([part, forks]) => { const d = LF.Save.data; d.levels = {}; for (const m of LF.CAMPAIGN) d.levels[m.id] = { stars: 3, best: 20 }; d.forks = {}; d.research = {};
  for (const n of LF.RESEARCH) { const l = n.kind === 'fork' && !forks ? 0 : Math.round(n.max * part); if (l) { d.research[n.id] = l; if (n.kind === 'fork') d.forks[n.id] = n.options[0].id; } }
  d.res = { jade: 99999, cobalt: 99999, amethyst: 99999 }; LF.Save.save(); LF.App.game = null; LF.ResearchView.open(); }"""
PANEL = """() => { const t = (id) => { const e = document.getElementById(id); return e ? e.innerText.replace(/\\s+/g, ' ').trim() : null; }, RV = LF.ResearchView, n = LF.research(RV.sel), s = document.getElementById('rsheet');
  return { num: t('rNum') === null ? null : +t('rNum'), lit: document.querySelectorAll('#rSeg .on').length, gold: !!document.querySelector('#rSeg.max'), next: t('rNext'), val: t('rVal'), level: LF.nodeLevel(n.id), busy: !!RV.build, live: !!document.querySelector('#rbox .hero3d'), full: !!document.querySelector('#ract .full'), spare: s.scrollHeight - s.clientHeight, held: s.style.minHeight, blank: Math.round(s.getBoundingClientRect().bottom - Math.max(...[...s.children].filter((e) => e.offsetHeight).map((e) => e.getBoundingClientRect().bottom))),
    clash: t('rNum') !== null && t('rNext') ? Math.round(s.querySelector('.big').getBoundingClientRect().bottom - s.querySelector('.nxt').getBoundingClientRect().top) : 0 }; }"""
# how many pixels of a thing's picture change with each piece, from the side where you see that piece best
PIECES = """() => { const out = { n: 0, want: 0, names: [], least: [1e9] }, cv = document.createElement('canvas'), w = (cv.width = 248), h = (cv.height = 264), cx = cv.getContext('2d', { willReadFrequently: true }), TURNS = [0, 1.57, 3.14, 4.71];
  for (const n of LF.RESEARCH) { const W = n.kind === 'fork' ? null : LF.WORKS[n.id];
    if (n.kind === 'fork') { for (const o of n.options) if (!LF.WORKS[o.id] || LF.WORKS[o.id].names.length !== 1) out.names.push(o.id); continue; }
    if (n.kind !== 'stat') continue; out.want += n.max;
    if (!W || W.names.length !== n.max || new Set(W.names).size !== n.max || W.names.some((q) => !q.trim())) { out.names.push(n.id); continue; }
    const yaw = W.yaw; let was = null; const look = (lv) => TURNS.map((a) => { W.yaw = (yaw || 0) + a; LF.Hero.photo(cv, { work: n.id, lv, max: 0, color: '#ffffff' }, 2, 62, 86); return cx.getImageData(0, 0, w, h).data; });
    for (let l = 0; l <= n.max; l++) { const now = look(l); if (was) { out.n++; const best = Math.max(...now.map((d, i) => { let c = 0; for (let j = 0; j < d.length; j += 4) if (Math.abs(d[j] - was[i][j]) + Math.abs(d[j + 1] - was[i][j + 1]) + Math.abs(d[j + 2] - was[i][j + 2]) + Math.abs(d[j + 3] - was[i][j + 3]) > 40) c++; return c; })); if (best < out.least[0]) out.least = [best, n.id, l, W.names[l - 1]]; } was = now; }
    W.yaw = yaw; }
  return out; }"""


def node(pg, name, wait=350):
    """Go to something in the roots and open its panel."""
    pg.evaluate("(id) => LF.ResearchView.onClick('rtip', { dataset: { id } })", name)
    pg.wait_for_timeout(wait)
    return pg.evaluate(PANEL)


def built(pg):
    """Every piece you paid for is on."""
    pg.wait_for_function("LF.ResearchView.build === null")
    pg.wait_for_timeout(60)
    return pg.evaluate(PANEL)


def research(browser, phone):
    """Every level of every piece of research bolts something onto its thing, in the panel and in the roots."""
    c = browser.new_context(**phone)
    q = c.new_page()
    watch(q)
    q.goto(URL)
    q.wait_for_timeout(1500)
    if not q.evaluate("LF.Hero.can()"):
        check("research: this browser draws in 3D", False)
    r = q.evaluate(PIECES)
    check("research: every level has a piece with a name of its own", not r["names"] and r["n"] == r["want"] > 200, str(r))
    check("research: and you can see each of them", r["least"][0] > 250, str(r["least"]))
    print("  pieces:", r["n"], "hardest to see:", r["least"])

    # the roots take a picture of all of them
    q.evaluate("() => { const H = LF.Hero, f = H.photo; window.__shots = []; H.photo = (...a) => { const r = f(...a), w = a[1]; window.__shots.push({ id: String(w.work || w.type || w.prop), lv: w.lv, dark: !!w.dark, ghost: !!w.ghost, r }); return r; }; }")
    LAST = "() => { const o = {}; for (const s of window.__shots) o[s.id] = s; return o; }"
    q.evaluate(OWN, [0, False])
    q.wait_for_function("window.__shots.length >= LF.RESEARCH.length && !LF.Roots.moving")
    r = q.evaluate(LAST)
    check("roots: a picture of every one", len(r) == q.evaluate("LF.RESEARCH.length") and all(s["r"] for s in r.values()), f"{len(r)}")
    check("roots: a hologram of what you could build, a dark shape of what you can't yet", r["pulseDmg"]["ghost"] and not r["pulseDmg"]["dark"] and r["sniper"]["dark"], f"{r['pulseDmg']} {r['sniper']}")
    shot(q, "28-roots-new")

    names = q.evaluate("() => { const o = {}; for (const k in LF.WORKS) o[k] = LF.WORKS[k].names; return o; }")
    top = {n["id"]: n["max"] for n in q.evaluate("LF.RESEARCH.map((n) => ({ id: n.id, max: n.max }))")}

    # one level
    r = node(q, "pulseDmg")
    check("panel: names the first piece", r["next"] == f"First piece {names['pulseDmg'][0]}" and r["num"] == 0 and r["live"], str(r))
    fits(q, "research, nothing built")
    tap_sel(q, "[data-a=rbuy]", 60)
    r = built(q)
    check("panel: one level, one piece", r["num"] == r["lit"] == r["level"] == 1 and r["next"] == f"Next piece {names['pulseDmg'][1]}", str(r))
    q.wait_for_function("(() => { const s = window.__shots.filter((s) => s.id === 'pulseDmg').pop(); return s.lv === 1 && !s.ghost; })()")
    check("roots: the piece is on there too", True)

    # as far as the crystals go, one piece after another
    q.evaluate("() => { window.__seen = []; new MutationObserver(() => window.__seen.push([+document.getElementById('rNum').textContent, document.getElementById('rNext').innerText])).observe(document.getElementById('rNum'), { childList: true, characterData: true, subtree: true }); }")
    tap_sel(q, "[data-a=rmax]", 420)
    shot(q, "29-pieces-landing")
    r = built(q)
    n = top["pulseDmg"]
    seen = q.evaluate("window.__seen.map((s) => s[0])")
    check("panel: every level on the way lands its own piece", seen == list(range(2, n + 1)), str(seen))
    check("panel: finished, and all gold", r["num"] == r["lit"] == r["level"] == n and r["gold"] and r["full"] and r["next"] == f"Last piece {names['pulseDmg'][-1]}", str(r))
    q.wait_for_function("!document.getElementById('rsheet').getAnimations().length")
    r = q.evaluate(PANEL)
    check("panel: closes up round what is left when it's finished", r["blank"] < 20, str(r))
    shot(q, "30-piece-by-piece-done")
    fits(q, "research, finished")
    q.wait_for_function("(n) => window.__shots.filter((s) => s.id === 'pulseDmg').pop().lv === n", arg=n)
    check("roots: finished there too", True)
    tap_sel(q, "[data-a=rclose]", 500)
    rough = [k for k, s in q.evaluate(LAST).items() if s["r"] == "rough"]
    check("roots: no rough pictures left once the panel is closed", not rough, str(rough))

    # hurrying
    node(q, "coins")
    for _ in range(4):
        q.evaluate("document.querySelector('[data-a=rbuy]').click()")
        q.wait_for_timeout(50)
    r = built(q)
    check("panel: pressing four times quickly builds four pieces", r["num"] == r["lit"] == r["level"] == 4 and r["next"] == f"Next piece {names['coins'][4]}", str(r))
    node(q, "bounty")
    q.evaluate("document.querySelector('[data-a=rmax]').click()")
    q.wait_for_timeout(250)
    q.evaluate("document.querySelector('[data-a=rclose]').click()")
    q.wait_for_function("(n) => window.__shots.filter((s) => s.id === 'bounty').pop().lv === n", arg=top["bounty"])
    r = node(q, "bounty")
    check("closing the panel halfway loses nothing", r["num"] == r["lit"] == r["level"] == top["bounty"] and not r["busy"], str(r))
    node(q, "energy")
    q.evaluate("document.querySelector('[data-a=rmax]').click()")
    q.wait_for_timeout(200)
    q.evaluate("LF.UI.showMenu()")
    q.wait_for_timeout(500)
    q.evaluate("LF.ResearchView.open()")
    r = node(q, "energy")
    check("nor does leaving altogether", r["num"] == r["level"] == top["energy"] and not r["busy"] and r["live"], str(r))
    node(q, "mortar")
    q.evaluate("document.querySelector('[data-a=rbuy]').click()")
    r = built(q)
    check("unlocking a tower: it stands there, ready", r["level"] == 1 and r["full"] and r["live"] and "build it now" in q.locator("#ract").inner_text(), str(r))
    q.evaluate("document.querySelector('[data-a=rclose]').click()")

    # with a keyboard
    node(q, "flak")
    q.evaluate("document.querySelector('[data-a=rbuy]').click()")
    built(q)
    node(q, "flakDmg")
    q.focus("[data-a=rbuy]")
    q.keyboard.press("Enter")
    q.wait_for_timeout(120)
    q.keyboard.press("Enter")
    r = built(q)
    check("with a keyboard: Enter twice is two levels", r["num"] == r["level"] == 2 and q.evaluate("document.activeElement.dataset.a") == "rbuy", str(r))

    # turning the phone while the panel holds its height
    check("panel: keeps its height while you buy", r["held"] != "", str(r))
    q.set_viewport_size({"width": 844, "height": 390})
    q.wait_for_function("document.getElementById('rsheet').style.minHeight === ''")
    r = q.evaluate(PANEL)
    check("panel: turned on its side right after buying, it fits again", r["held"] == "" and r["spare"] < 3 and r["num"] == 2, str(r))
    fits(q, "research turned on its side")
    q.set_viewport_size({"width": 390, "height": 844})
    q.wait_for_timeout(500)

    # the ones where you pick a way to go
    q.evaluate(OWN, [0.5, False])
    r = node(q, "sniperFork")
    check("two ways to go: both stand there", r["next"] == "Pick one Pierce or Crit" and r["live"], str(r))
    tap_sel(q, "[data-a=rbuy]", 60)
    r = built(q)
    check("two ways to go: the first is in use", r["next"] == f"In use {names['pierce'][0]}", str(r))
    tap_sel(q, "[data-a=rfork][data-o=crit]", 60)
    r = built(q)
    check("two ways to go: and it swaps", r["next"] == f"In use {names['crit'][0]}" and q.evaluate("LF.Save.data.forks.sniperFork") == "crit", str(r))
    q.wait_for_function("window.__shots.filter((s) => /pierce|crit/.test(s.id)).pop().id === 'crit'")
    q.wait_for_function("!document.getElementById('rsheet').getAnimations().length")
    r = q.evaluate(PANEL)
    check("two ways to go: no hole where the button was", r["blank"] < 20, str(r))
    fits(q, "research, two ways to go")
    shot(q, "31-two-ways")
    q.evaluate("() => { delete LF.Save.data.forks.sniperFork; delete LF.Save.data.forks.mortarFork; LF.Save.data.research.mortarFork = 1; LF.Save.save(); }")
    q.reload()
    q.wait_for_timeout(1500)
    check("a choice that got lost is put right", q.evaluate("[LF.Save.data.forks.sniperFork, LF.Save.data.forks.mortarFork]") == ["pierce", "cluster"], str(q.evaluate("LF.Save.data.forks")))

    # words, and no scrolling anywhere
    q.evaluate(OWN, [0, False])
    q.evaluate("() => { Object.assign(LF.Save.data.research, { minerSpeed: 1, arcDmg: 1 }); LF.ResearchView.open(); }")
    a, b = node(q, "shield")["val"], node(q, "arcJumps")["val"]
    check("one life, one jump", a == "+1 life" and b == "+1 jump", f"{a} / {b}")
    for part in (0, 0.45, 1):
        q.evaluate(OWN, [part, True])
        q.wait_for_timeout(200)
        long = [k for k in top if node(q, k, 40)["spare"] > 2]
        check(f"research, {part:.0%} built: no panel needs scrolling", not long, str(long))
    q.wait_for_function("!LF.Roots.moving")
    q.evaluate("document.querySelector('[data-a=rclose]').click()")
    q.wait_for_timeout(600)
    shot(q, "32-roots-finished")
    c.close()

    # someone who asked for less movement
    c = browser.new_context(**dict(phone, reduced_motion="reduce"))
    q = c.new_page()
    watch(q)
    q.goto(URL)
    q.wait_for_timeout(1500)
    q.evaluate(OWN, [0, False])
    node(q, "coins")
    q.evaluate("() => { window.__seen = []; new MutationObserver(() => window.__seen.push(+document.getElementById('rNum').textContent)).observe(document.getElementById('rNum'), { childList: true, characterData: true, subtree: true }); }")
    q.evaluate("document.querySelector('[data-a=rmax]').click()")
    r = built(q)
    check("less movement: all the pieces are on at once", r["num"] == r["lit"] == r["level"] == top["coins"] and q.evaluate("window.__seen") == [top["coins"]], f"{r} {q.evaluate('window.__seen')}")
    c.close()

    # the graphics chip goes away while the pieces are landing
    c = browser.new_context(**phone)
    q = c.new_page()
    watch(q)
    q.goto(URL)
    q.wait_for_timeout(1500)
    q.evaluate(OWN, [0, False])
    node(q, "pulseDmg")
    q.evaluate("document.querySelector('[data-a=rmax]').click()")
    q.wait_for_timeout(300)
    if q.evaluate("() => { const g = document.querySelector('.hero3d').getContext('webgl2'); window.__h = g && g.getExtension('WEBGL_lose_context'); if (!window.__h) return false; window.__h.loseContext(); return true; }"):
        r = built(q)
        check("chip gone while pieces land: the panel carries on with a plain picture", r["num"] == r["level"] == top["pulseDmg"] and not r["live"] and not r["busy"] and q.evaluate("!!document.querySelector('#rsheet .glyph')"), str(r))
        r = node(q, "coins")
        q.evaluate("document.querySelector('[data-a=rbuy]').click()")
        r = built(q)
        check("chip gone: research still works", r["num"] == r["lit"] == r["level"] == 1, str(r))
        shot(q, "33-chip-gone-research")
        q.evaluate("window.__h.restoreContext()")
        q.wait_for_function("LF.Hero.can()")
        r = node(q, "bounty")
        check("chip back: the pieces are back too", r["live"], str(r))
    c.close()


with sync_playwright() as p:
    browser = launch(p)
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
    check("the zoom tip came up during the first level", pg.evaluate("!!LF.Save.data.hints.view"))
    pg.evaluate("() => { delete LF.Save.data.hints.view; delete LF.Save.data.hints.layers; LF.UI.startLevel('1.2', false); }")
    pg.wait_for_timeout(400)
    check("someone who skips that level gets it here", pg.evaluate("LF.App.hints.map((h) => h.key)") == ["layers", "view"], str(pg.evaluate("LF.App.hints.map((h) => h.key)")))
    tap_sel(pg, "[data-a=hintx]")
    check("the tip says how to zoom", "zoom" in pg.locator("#hint").inner_text(), pg.locator("#hint").inner_text())
    fits(pg, "zoom tip")
    shot(pg, "14-zoom-tip")
    fingers(pg, [(150, 400), (210, 400)], [(100, 400), (260, 400)])
    check("zooming puts the tip away for good", pg.evaluate("LF.App.hints.length === 0 && !!LF.Save.data.hints.view"))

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

    # ---- zoom and move ----
    pg.evaluate("LF.App.paused = true")
    camera(pg, "3D board")
    grain = pg.evaluate("""() => { const g = LF.App.game, R = LF.R, cv = R.cv, l = R.view.hand, d = cv.width / cv.getBoundingClientRect().width; R.frame(0);
      const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); x.canvas.width = cv.width; x.canvas.height = cv.height; x.drawImage(cv, 0, 0);
      const n = Math.round(R.tileSize() * d * 0.3), all = [];
      for (const c of g.layers[l].cells.values()) { if (c.kind !== 'plat' || g.towerAt(l, c.x, c.y)) continue; const p = R.tileScreen(l, c.x, c.y), q = x.getImageData(Math.round(p[0] * d - n / 2), Math.round(p[1] * d - n / 2), n, n).data; let s = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n - 1; i++) { const a = (j * n + i) * 4; s += Math.abs(q[a] - q[a + 4]) + Math.abs(q[a + 1] - q[a + 5]) + Math.abs(q[a + 2] - q[a + 6]); } all.push(s / (3 * n * (n - 1))); }
      all.sort((a, b) => a - b); return +all[all.length >> 1].toFixed(3); }""")
    check("the stone is clean: no grain or dust on it", grain < 1.1, str(grain))  # 1.1 had 2.0
    pg.evaluate("LF.App.paused = false")
    tap_sel(pg, "#bFan", 500)
    settle(pg)
    fx, fy = pg.evaluate("LF.R.proj(LF.R.cam(), 5.5, 11.5, 1).slice(0, 2)")
    a = under(pg, fx, fy)
    fingers(pg, [(fx - 25, fy), (fx + 25, fy)], [(fx - 80, fy), (fx + 80, fy)])
    settle(pg)
    r, b = pg.evaluate(RIG), under(pg, fx, fy)
    check("Fan: a pinch zooms in on the same spot", r["k"] > 2 and same_place(a, b, 0.15), f"{r} {a} -> {b}")
    fingers(pg, [(fx, fy)], [(fx - 40, fy - 100)])
    settle(pg)
    check("Fan: a drag moves it", abs(pg.evaluate(RIG)["y"] - r["y"]) > 0.3 and pg.evaluate("LF.R.view.target") == 1, str(pg.evaluate(RIG)))
    shot(pg, "18-fan-zoomed")
    c = under(pg, fx - 40, fy - 100)
    check("Fan: what you dragged is still under your finger", same_place(a, c, 0.4), f"{a} -> {c}")
    tap(pg, fx - 40, fy - 100, 500)
    settle(pg)
    r = pg.evaluate("[LF.R.view.hand, LF.R.view.target]")
    check("Fan: a tap while zoomed in opens the layer you tapped", c and r == [c[0], 0], f"{c} {r}")
    tap_sel(pg, "#bFan", 500)
    settle(pg)
    check("Fan opens with every layer in view again", pg.evaluate(RIG)["moved"] is False)
    tap_sel(pg, "[data-a=layer][data-l='0']", 400)
    pg.evaluate("LF.R.rig.reset()")
    settle(pg)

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
        pg.evaluate("() => { const g = LF.App.game; g.countOn = (i) => [104, 87, 23][i]; g.incoming = (i) => [0, 12, 9][i]; LF.UI.tick(1); }")
        fits(pg, f"{tag} crowded layers")
        pg.evaluate("() => { const g = LF.App.game; delete g.countOn; delete g.incoming; g.energy = 5; LF.R.rig.zoom(...LF.R.rig.mid(), 2); LF.UI.toast('Shaft: anything that gets here drops to layer 2', null, 9000); LF.UI.tick(1); }")
        whole_button(pg, f"{tag}, with a message")
        fits(pg, f"{tag} zoomed in")
        if tag in ("tiny", "se-land", "tablet", "desktop"):
            shot(pg, f"size-{tag}-zoomed")
        pg.evaluate("document.querySelector('#bPause').click()")
        whole_button(pg, f"{tag}, paused")
        pg.evaluate("document.querySelector('.pausebar [data-a=resumeplay]').click(); document.querySelector('.ab[data-n=strike]').click()")
        whole_button(pg, f"{tag}, aiming", must=False)
        pg.evaluate("document.querySelector('[data-a=aimcancel]').click(); document.querySelector('#toast').classList.add('off'); LF.R.rig.reset()")
        settle(pg)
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
        for name in ("pulseDmg", "drill", "sniperFork", "blastRadius", "shield"):
            r = node(pg, name, 60)
            fits(pg, f"{tag} research, {name}")
            check(f"{tag} research, {name}: needs no scrolling", r["spare"] < 3, str(r["spare"]))
            check(f"{tag} research, {name}: the piece's name stays clear of the level", r["clash"] <= 2, str(r["clash"]))
            shot(pg, f"size-{tag}-{name}")
        late(pg, tag)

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
        late(pg, tag, inset)
    notch(pg, 0, 0, 0, 0)

    # ---- stages 3 to 5 ----
    pg.set_viewport_size({"width": 390, "height": 844})
    stages(pg)

    # ---- research: a piece for every level ----
    research(browser, phone)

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
    tap_sel(q, "[data-a=close]")
    q.evaluate("LF.App.paused = true")
    camera(q, "plain board")
    stages(q, plain=True)
    q.evaluate("LF.App.game = null; LF.ResearchView.open()")
    q.wait_for_timeout(300)
    q.evaluate("LF.ResearchView.onClick('rtip', { dataset: { id: 'drill' } })")
    fits(q, "no WebGL2, research")
    q.evaluate("LF.Save.data.res.jade = 9999")
    r = node(q, "pulseDmg")
    check("no WebGL2: a sign instead of the thing itself", r["next"] is None and not r["live"] and q.evaluate("document.querySelector('#rsheet .glyph').width > 0"), str(r))
    tap_sel(q, "[data-a=rmax]", 300)
    r = q.evaluate(PANEL)
    check("no WebGL2: research works the same", r["num"] == r["lit"] == r["level"] == 15 and r["gold"] and r["full"], str(r))
    shot(q, "26-no-3d-research")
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
        q.evaluate("LF.App.game.lives = 77; LF.R.rig.zoom(...LF.R.rig.mid(), 2)")
        settle(q)
        a = under(q, 195, 420)
        q.evaluate("window.__x.loseContext()")
        q.wait_for_function("LF.Renderer2D && LF.R instanceof LF.Renderer2D")  # 4 s of the game's own time: longer when the computer is busy
        q.wait_for_timeout(400)
        check("chip gone for good: the plain board takes over, same level", q.evaluate("LF.R instanceof LF.Renderer2D && LF.R.game === LF.App.game && LF.App.game.lives > 20"))
        b = under(q, 195, 420)
        check("and you are still looking at the same place", same_place(a, b, 0.6) and q.evaluate("LF.R.rig.at[0].k") == 2, f"{a} -> {b}")
        tap_tile(q, 0, 6, 6, 500)
        check("and taps still work", q.evaluate("LF.App.sel && LF.App.sel.tower && LF.App.sel.tower.type") == "frost")
        shot(q, "27-chip-gone")
    else:
        print("  (this browser can't fake losing the graphics chip)")
    c2.close()
    c2 = browser.new_context(**phone)
    q = c2.new_page()
    watch(q)
    q.goto(URL)
    q.wait_for_timeout(1500)
    q.evaluate(UNLOCK)
    q.evaluate(FILL)
    if q.evaluate("!!LF.R.S"):
        REFUSE = "() => { const S = LF.R.S, gl = S.gl; gl.checkFramebufferStatus = () => gl.FRAMEBUFFER_UNSUPPORTED; S.dropTargets(); }"
        q.evaluate(REFUSE)
        q.wait_for_timeout(300)
        q.evaluate("() => { delete LF.R.S.gl.checkFramebufferStatus; }")
        q.wait_for_function("LF.R.S.targets && LF.R.S.targets.mips.length > 1")
        check("the chip stumbles for a moment: the picture comes back", q.evaluate("LF.R instanceof LF.Renderer && !LF.R.S.lost && LF.R.S.fails === 0"))
        q.evaluate(REFUSE)
        q.wait_for_function("LF.Renderer2D && LF.R instanceof LF.Renderer2D")
        check("the chip can't draw it at all: the plain board takes over", q.evaluate("LF.R.game === LF.App.game"))
    c2.close()

    # ---- a style file is lost twice, and the browser only says so once the page is ready (iPhones do that) ----
    c2 = browser.new_context(**phone, service_workers="block")
    q = c2.new_page()
    q.add_init_script("addEventListener('error', (e) => { const t = e.target; if (t.tagName === 'LINK' && !t.late) { t.late = true; e.stopImmediatePropagation(); setTimeout(() => t.dispatchEvent(new Event('error')), 700); } }, true)")
    q.route("**/css/game.css*", lambda r: r.abort())
    q.goto(URL)
    q.wait_for_selector(".boot.failed")
    check("a style file never comes: it asks, and doesn't start without it", q.locator(".boot button").count() == 1 and not q.evaluate("!!LF.App.demo"))
    q.unroute("**/css/game.css*")
    q.evaluate("document.querySelector('.boot button').click()")
    q.wait_for_function("window.LF && LF.App && LF.App.demo")
    check("and Try again works", q.evaluate("!document.getElementById('boot') && !!document.querySelector('.menu')"))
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

    # say so first: a busy computer can take minutes to close the browser
    print(f"{args.browser}: {passed} checks passed, {len(fails)} failed")
    for f in fails:
        print(" -", f)
    print("console errors:", json.dumps(errors, indent=1) if errors else "none", flush=True)
    browser.close()
sys.exit(1 if fails or errors else 0)
