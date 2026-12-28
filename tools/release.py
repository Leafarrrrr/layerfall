"""Stamp a release: python tools/release.py 1.0.1
Writes the version into js/data.js, index.html and manifest.webmanifest (?v=) and sw.js, and checks the offline list is complete.
"""
import pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
if len(sys.argv) != 2 or not re.fullmatch(r"\d+\.\d+\.\d+", sys.argv[1]):
    sys.exit("Usage: python tools/release.py 1.0.1")
v = sys.argv[1]


def swap(name, pattern, repl, count):
    f = ROOT / name
    s = f.read_bytes().decode("utf-8")
    t, n = re.subn(pattern, repl, s)
    if n != count:
        sys.exit(f"{name}: expected {count} version stamps, found {n}")
    f.write_bytes(t.encode("utf-8"))


page = (ROOT / "index.html").read_bytes().decode("utf-8")
stamped = re.findall(r'(?:src|href)="([^"?]+)\?v=[\d.]+"', page)
swap("js/data.js", r"LF\.VERSION = '[\d.]+'", f"LF.VERSION = '{v}'", 1)
swap("index.html", r"\?v=[\d.]+", f"?v={v}", len(stamped))
swap("manifest.webmanifest", r"\?v=[\d.]+", f"?v={v}", 3)
swap("sw.js", r"const V = '[\d.]+'", f"const V = '{v}'", 1)

sw = (ROOT / "sw.js").read_bytes().decode("utf-8")
listed = set(re.findall(r"'((?:css|js|fonts|icons)/[^']+)'", sw))
later = set(re.findall(r"'((?:css|js)/[^'?]+)\?v='", "".join(p.read_bytes().decode("utf-8") for p in (ROOT / "js").glob("*.js"))))  # fetched by a script, only when needed
need = set(stamped) | later | {str(p.relative_to(ROOT)).replace("\\", "/") for d in ("fonts", "icons") for p in (ROOT / d).glob("*") if p.suffix in (".woff2", ".png")}
if need - listed:
    sys.exit(f"sw.js is missing: {sorted(need - listed)}")
gone = [f for f in listed if not (ROOT / f).exists()]
if gone:
    sys.exit(f"sw.js lists files that don't exist: {gone}")
print(f"Stamped {v}: {len(stamped)} files in index.html, {len(listed)} in the offline list")
