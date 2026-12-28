"""Layerfall pictures: python tools/make_art.py [sheet.png]
Photographs the 3D models (tools/booth.html) and packs the pictures the panels use into js/pics.js.
Run it again after changing anything in js/models.js, js/gl.js or the colours in js/data.js.
"""
import base64, functools, http.server, io, pathlib, socketserver, sys, threading
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def log_message(self, *a):
        pass


srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()

out, total = [], 0
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    pg = b.new_page(viewport={"width": 1200, "height": 900})
    pg.on("pageerror", lambda e: sys.exit(f"page error: {e}"))
    pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/tools/booth.html")
    names = pg.evaluate("Object.keys(PICS)")
    ims = {}
    for n in names:
        o = pg.evaluate("(n) => ({ url: PICS[n].draw(), w: PICS[n].w, h: PICS[n].h, q: PICS[n].q || 84, trim: PICS[n].trim !== false })", n)
        im = Image.open(io.BytesIO(base64.b64decode(o["url"].split(",")[1]))).convert("RGBA")
        if o["trim"]:  # cut the empty edges off, then sit it in the middle of its frame
            box = im.getchannel("A").point(lambda v: 255 if v > 26 else 0).getbbox()
            pad = round(max(box[2] - box[0], box[3] - box[1]) * 0.05)
            im = im.crop((max(0, box[0] - pad), max(0, box[1] - pad), min(im.width, box[2] + pad), min(im.height, box[3] + pad)))
            k = min(o["w"] / im.width, o["h"] / im.height)
            im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
            fr = Image.new("RGBA", (o["w"], o["h"]))
            fr.paste(im, ((o["w"] - im.width) // 2, (o["h"] - im.height) // 2))
            im = fr
        else:
            im = im.resize((o["w"], o["h"]), Image.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, "WEBP", quality=o["q"], method=6, alpha_quality=88)
        ims[n] = im
        total += len(buf.getvalue())
        out.append(f"  '{n}': 'data:image/webp;base64,{base64.b64encode(buf.getvalue()).decode()}',")
    b.close()

js = "/* Layerfall - pictures for the panels, photographed from the 3D models by tools/make_art.py. Don't edit by hand. */\nwindow.LF.PICS = {\n" + "\n".join(out) + "\n};\n"
(ROOT / "js" / "pics.js").write_bytes(js.encode("utf-8"))
print(f"{len(out)} pictures, {total // 1024} KB, js/pics.js is {len(js) // 1024} KB")
if len(sys.argv) > 1:
    c, cols = 200, 9
    sh = Image.new("RGB", (cols * c, ((len(ims) + cols - 1) // cols) * c), (29, 32, 39))
    for i, (n, im) in enumerate(ims.items()):
        k = min(c / im.width, c / im.height) * 0.94
        s = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        sh.paste(s, (i % cols * c + (c - s.width) // 2, i // cols * c + (c - s.height) // 2), s)
    sh.save(sys.argv[1])
