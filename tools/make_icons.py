"""Render Layerfall icons from tools/icon.html with Edge (Playwright) and resize with Pillow."""
import pathlib, io
from playwright.sync_api import sync_playwright
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "icons"
OUT.mkdir(exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    pg = b.new_page(viewport={"width": 1100, "height": 2100}, device_scale_factor=1)
    pg.goto((ROOT / "tools" / "icon.html").as_uri())
    pg.wait_for_function("document.title === 'ready'")
    full = Image.open(io.BytesIO(pg.locator("#a").screenshot())).convert("RGB")
    mask = Image.open(io.BytesIO(pg.locator("#m").screenshot())).convert("RGB")
    b.close()
full.resize((512, 512), Image.LANCZOS).save(OUT / "icon-512.png")
full.resize((192, 192), Image.LANCZOS).save(OUT / "icon-192.png")
full.resize((180, 180), Image.LANCZOS).save(OUT / "apple-touch-icon.png")
mask.resize((512, 512), Image.LANCZOS).save(OUT / "icon-maskable-512.png")
print("icons ok", [f.name for f in OUT.iterdir()])
