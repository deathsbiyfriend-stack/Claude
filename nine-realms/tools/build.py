#!/usr/bin/env python3
"""
Build THE NINE REALMS.

    python3 tools/extract_assets.py   # once, or whenever the source art changes
    python3 tools/build.py

Outputs
  dist/nine-realms.user.js    self-contained Tampermonkey script (modules concatenated,
                              theme + components + emblem + art embedded as WebP)
  dist/nine-realms.user.css   Stylus userstyle (standalone theme)
  dist/assets/                extracted art + emblem.svg + manifest, for self-hosting
"""
import base64, json, re, shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC, DIST, ART = ROOT / "src", ROOT / "dist", ROOT / "assets" / "extracted"
DIST.mkdir(exist_ok=True)

EMBED = [
    # chibi companion
    "chibi-cat", "chibi-point", "chibi-sad", "chibi-sad-body", "chibi-sad-dream", "chibi-snake",
    # cinematic figures + animation layers
    "mcu-carry", "mcu-carry-capelayer", "mcu-carry-metal",
    "mcu-raise", "mcu-raise-capelayer", "mcu-raise-metal",
    "mcu-fly", "mcu-fly-capelayer", "mcu-fly-metal",
    # editorial
    "comic-thor", "comic-panels",
    # weapons
    "mjolnir", "stormbreaker", "mjolnir-ink-body", "mjolnir-ink-cracks",
    # credits (rights lines and signature, preserved from the sources)
    "credit-comic", "credit-mjolnir", "credit-stormbreaker",
]

manifest = json.loads((ART / "manifest.json").read_text())
assets = {}
for name in EMBED:
    f = ART / f"{name}.webp"
    if not f.exists():
        print("  ! missing", f.name); continue
    m = manifest.get(name, {})
    assets[name] = {"t": "image/webp", "w": m.get("w"), "h": m.get("h"), "d": base64.b64encode(f.read_bytes()).decode()}

# Stylus theme → plain CSS for page injection (strip the @-moz-document wrapper and the sentinel)
theme_src = (SRC / "nine-realms.user.css").read_text()
imp = re.search(r'@import url\([^)]*\);', theme_src)
inner = theme_src[theme_src.index('@-moz-document'):]
inner = inner[inner.index('{') + 1: inner.rstrip().rindex('}')]
inner = "\n".join(l for l in inner.splitlines() if "__TN_SENTINEL__" not in l)
theme_css = (imp.group(0) + "\n" if imp else "") + inner
component_css = (SRC / "components.css").read_text()
emblem = {"viewBox": manifest["emblem"]["viewBox"], "d": manifest["emblem"]["d"]}

js = "".join((p.read_text() for p in sorted((SRC / "js").glob("*.js"))))
def put(marker, value, default_pattern):
    global js
    pat = re.compile(re.escape(marker) + r"\s*" + default_pattern, re.S)
    js, n = pat.subn(lambda _m: value, js, count=1)
    assert n == 1, marker
put("/*__ASSETS__*/", json.dumps(assets, separators=(",", ":")), r"\{\}")
put("/*__THEME_CSS__*/", json.dumps(theme_css), r"''")
put("/*__COMPONENT_CSS__*/", json.dumps(component_css), r"''")
put("/*__EMBLEM__*/", json.dumps(emblem), r"\{[^\n]*?\}")
(DIST / "nine-realms.user.js").write_text(js)
shutil.copy(SRC / "nine-realms.user.css", DIST / "nine-realms.user.css")

out = DIST / "assets"
if out.exists(): shutil.rmtree(out)
out.mkdir()
for f in ART.iterdir():
    if f.suffix in (".webp", ".svg", ".json"):
        shutil.copy(f, out / f.name)
kb = lambda p: f"{p.stat().st_size/1024:.0f} KB"
print("dist/nine-realms.user.js ", kb(DIST / "nine-realms.user.js"))
print("dist/nine-realms.user.css", kb(DIST / "nine-realms.user.css"))
print("embedded assets:", len(assets))
