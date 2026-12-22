"""New-player test: a bot starts from nothing, plays the campaign in order and only buys research it has earned.

    python tools/career.py [seeds] [good|casual] [sensible|random] [--endless] [--hp 1.1]
"""
import argparse, collections, pathlib, statistics
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser()
ap.add_argument("seeds", nargs="?", type=int, default=3)
ap.add_argument("skill", nargs="?", default="casual")
ap.add_argument("shop", nargs="?", default="sensible")
ap.add_argument("--endless", action="store_true")
ap.add_argument("--hp", type=float, default=1.0, help="multiply every level's enemy health")
ap.add_argument("--set", default="", help="try other health values, e.g. 1.4=1.9,2.1=2.2")
ap.add_argument("-v", action="store_true")
a = ap.parse_args()

with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    pg = b.new_page()
    pg.goto((ROOT / "index.html").as_uri())
    pg.wait_for_timeout(600)
    pg.evaluate("LF.App.demo = null; LF.App.screen = 'levels'")
    pg.add_script_tag(path=str(ROOT / "tools" / "bot.js"))
    pg.evaluate("(k) => LF.MAPS.forEach((m) => { m.hp *= k; })", a.hp)
    for part in filter(None, a.set.split(",")):
        k, v = part.split("=")
        pg.evaluate("([k, v]) => { LF.mapById(k).hp = v; }", [k, float(v)])
    rows, spent = collections.defaultdict(list), []
    for s in range(1, a.seeds + 1):
        r = pg.evaluate("(o) => LFBot.career(o)", {"skill": a.skill, "shop": a.shop, "seed": s, "endless": a.endless})
        for q in r["log"]:
            rows[q["level"]].append(q)
        spent.append(r["research"])
        if a.v:
            print(s, {k: v for k, v in r["research"].items()})
            for q in r["log"]:
                print("   ", q["level"], "reached waves", q["waves"], "last board:", "  //  ".join(q["board"]))
    b.close()
print(f"{a.skill} player, {a.shop} shopping, {a.seeds} careers, health x{a.hp}")
for lid, qs in rows.items():
    tries = [q["tries"] for q in qs]
    lives = [q["lives"] for q in qs if q["won"]]
    got = {k: round(statistics.mean(q["got"][k] for q in qs)) for k in qs[0]["got"]}
    left = {k: round(statistics.mean(q["left"][k] for q in qs)) for k in qs[0]["left"]}
    print(f"  {lid:4} tries {tries}  lives {lives or [q['cleared'] for q in qs]}  {statistics.mean(q['minutes'] for q in qs):.1f} min  earned {got}  unspent {left}")
