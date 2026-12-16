#!/usr/bin/env python3
"""
Build the distributable files.

    python3 tools/build.py

Outputs
  dist/boostervision.user.js   self-contained Tampermonkey script (art embedded as WebP)
  dist/boostervision.user.css  Stylus userstyle (standalone theme)
  dist/assets/                 the extracted art, for optional self-hosting
"""
import base64, json, re, shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC, DIST, ART = ROOT / "src", ROOT / "dist", ROOT / "assets" / "extracted"
DIST.mkdir(exist_ok=True)

EMBED = [
    "hero-thumbsup", "hero-thumbsup-head", "hero-thumbsup-gold",
    "hero-alarm", "hero-alarm-gold",
    "pose-arms", "pose-arms-gold", "pose-stand", "pose-stand-gold", "pose-back", "pose-back-gold",
    "chibi", "credit-chibi", "credit-modelsheet",
]

manifest = json.loads((ART / "manifest.json").read_text())
assets = {}
for name in EMBED:
    f = ART / f"{name}.webp"
    if not f.exists():
        print("  ! missing", f.name); continue
    m = manifest.get(name, {})
    assets[name] = {"t": "image/webp", "w": m.get("w"), "h": m.get("h"), "d": base64.b64encode(f.read_bytes()).decode()}

theme_src = (SRC / "boostervision.user.css").read_text()
# Stylus-only wrapper → plain CSS for page injection
body = theme_src
imp = re.search(r'@import url\([^)]*\);', body)
inner = body[body.index('@-moz-document'):]
inner = inner[inner.index('{') + 1: inner.rstrip().rindex('}')]
inner = "\n".join(l for l in inner.splitlines() if "__BV_SENTINEL__" not in l)
theme_css = (imp.group(0) + "\n" if imp else "") + inner
component_css = (SRC / "components.css").read_text()
insig = manifest["insignia"]

js = (SRC / "boostervision.user.js").read_text()
def put(marker, value, default_pattern):
    global js
    pat = re.compile(re.escape(marker) + r"\s*" + default_pattern, re.S)
    js, n = pat.subn(lambda _m: value, js, count=1)
    assert n == 1, marker
put("/*__ASSETS__*/", json.dumps(assets, separators=(",", ":")), r"\{\}")
put("/*__THEME_CSS__*/", json.dumps(theme_css), r"''")
put("/*__COMPONENT_CSS__*/", json.dumps(component_css), r"''")
put("/*__INSIGNIA__*/", json.dumps(insig), r"\{.*?\n  \}")
(DIST / "boostervision.user.js").write_text(js)
shutil.copy(SRC / "boostervision.user.css", DIST / "boostervision.user.css")

out = DIST / "assets"
if out.exists(): shutil.rmtree(out)
out.mkdir()
for f in ART.iterdir():
    if f.suffix in (".webp", ".svg", ".json"):
        shutil.copy(f, out / f.name)
kb = lambda p: f"{p.stat().st_size/1024:.0f} KB"
print("dist/boostervision.user.js ", kb(DIST / "boostervision.user.js"))
print("dist/boostervision.user.css", kb(DIST / "boostervision.user.css"))
print("embedded assets:", len(assets))
