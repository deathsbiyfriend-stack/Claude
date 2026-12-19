#!/usr/bin/env python3
"""
THOR: THE NINE REALMS — reproducible artwork pipeline
=====================================================

    pip install pillow numpy scipy opencv-python-headless rembg onnxruntime
    python3 tools/extract_assets.py

Every asset is produced from the user-supplied files in assets/source/.
Nothing is generated or substituted.

Methods
-------
* White-ground art (chibis, renders, reference sheets):
  border-connected flood fill of near-white paper -> colour-to-alpha edge
  de-haloing (removes the white fringe) -> 0.6px feather. Interior whites
  (eyes, highlights, wing feathers) survive because they are enclosed by ink.
* Comic Thor (busy background): ISNet segmentation (rembg, isnet-general-use)
  at a permissive threshold to keep the dark cape, then art-directed
  exclusion polygons for the background panel regions the model confuses
  (top-left panel art, the caption box between hammer and arm), largest
  component only, hole-filled, feathered. The leftover panels are inpainted
  into a separate optional backdrop layer (signature preserved).
* Layers for animation: connected components split the thought bubble from
  sad Thor, the impact cracks from the illustrated Mjolnir; hue masks isolate
  capes (sway layer) and polished metal (lightning-glint mask).
* Emblem: OpenCV contour tracing with hierarchy -> even-odd SVG path,
  simplified with Douglas-Peucker at 0.6px, normalised to a 100x100 box.
* Rights lines and artist signatures are never discarded: they are cut into
  credit-* assets that are displayed in the All-Father's Council > Credits.
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "assets" / "source"
OUT = ROOT / "assets" / "extracted"
OUT.mkdir(parents=True, exist_ok=True)
MANIFEST: dict = {}


# ------------------------------------------------------------------ helpers
def load(name):
    return np.asarray(Image.open(SRC / name).convert("RGB")).astype(np.float32)


def paper_mask(rgb, thresh=232, sat=24, holes=0):
    """Border-connected paper; with holes>0 also enclosed paper pockets larger
    than `holes` px (e.g. the inside of a wrist-strap loop)."""
    mn, mx = rgb.min(axis=2), rgb.max(axis=2)
    white = (mn >= thresh) & ((mx - mn) <= sat)
    lab, n = ndi.label(white)
    border = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    keep = set(border[border > 0].tolist())
    if holes and n:
        sz = ndi.sum(white, lab, range(1, n + 1))
        keep |= {i + 1 for i in np.where(sz > holes)[0]}
    return np.isin(lab, list(keep))


def cutout(rgb, fg, band=2):
    fg = ndi.binary_opening(fg, iterations=1)
    alpha = fg.astype(np.float32)
    edge = fg & ~ndi.binary_erosion(fg, iterations=band)
    dark = (255.0 - rgb).max(axis=2) / 255.0
    alpha = np.where(edge, np.clip(dark * 1.6, 0, 1), alpha)
    a3 = np.clip(alpha, 1e-3, 1)[..., None]
    col = np.where(edge[..., None], (rgb - 255.0 * (1 - a3)) / a3, rgb)
    soft = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))) / 255.0
    interior = ndi.binary_erosion(fg, iterations=band + 1)
    alpha = np.where(interior, 1.0, np.minimum(soft, alpha))
    return np.dstack([np.clip(col, 0, 255), alpha * 255])


def mask_cutout(rgb, mask, feather=1.1):
    al = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(feather))).astype(np.float32)
    return np.dstack([rgb, al])


def crop(rgba, pad=6):
    ys, xs = np.where(rgba[..., 3] > 8)
    h, w = rgba.shape[:2]
    x0, y0, x1, y1 = max(xs.min() - pad, 0), max(ys.min() - pad, 0), min(xs.max() + pad + 1, w), min(ys.max() + pad + 1, h)
    return rgba[y0:y1, x0:x1], (int(x0), int(y0), int(x1), int(y1))


def largest(mask, keep=1):
    lab, n = ndi.label(mask)
    if n == 0:
        return mask, lab, []
    sz = ndi.sum(mask, lab, range(1, n + 1))
    order = np.argsort(sz)[::-1]
    keepset = [int(i) + 1 for i in order[:keep]]
    return np.isin(lab, keepset), lab, [(int(i) + 1, float(sz[i])) for i in order]


def save(arr, name, max_w=None, q=86, meta=None):
    im = Image.fromarray(arr.astype(np.uint8), "RGBA")
    if max_w and im.width > max_w:
        im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)
    im.save(OUT / f"{name}.webp", "WEBP", quality=q, method=6)
    im.save(OUT / f"{name}.png", optimize=True)
    MANIFEST[name] = {"w": im.width, "h": im.height, **(meta or {})}
    return im


def save_mask(m, name, size):
    half = (max(size[0] // 2, 1), max(size[1] // 2, 1))
    im = Image.fromarray(np.clip(m, 0, 255).astype(np.uint8), "L").resize(half, Image.LANCZOS)
    rgba = Image.merge("RGBA", (Image.new("L", half, 255),) * 3 + (im,))
    rgba.save(OUT / f"{name}.webp", "WEBP", quality=55, method=6)
    MANIFEST[name] = {"w": size[0], "h": size[1]}


def ink_layer(rgb, colour=None):
    """Dark ink on paper -> ink as alpha. Keeps the original glyph colours
    (the red MARVEL box stays red) while the paper becomes transparent."""
    lum = rgb.mean(axis=2)
    alpha = np.clip((245 - lum) / 150, 0, 1)
    sat = rgb.max(axis=2) - rgb.min(axis=2)
    alpha = np.maximum(alpha, (sat > 60) * 1.0)
    rgba = np.dstack([rgb, alpha * 255])
    return crop(rgba, pad=3)[0]


def hsv(rgba):
    rgb = rgba[..., :3] / 255.0
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(axis=2), rgb.min(axis=2)
    d = np.maximum(mx - mn, 1e-6)
    hue = np.where(mx == r, 60 * (((g - b) / d) % 6), np.where(mx == g, 60 * (((b - r) / d) + 2), 60 * (((r - g) / d) + 4)))
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    return hue, sat, mx


def cape_mask(rgba):
    """Crimson cloth -> feathered layer used for a gentle sway."""
    hue, sat, val = hsv(rgba)
    m = (((hue < 18) | (hue > 340)) & (sat > 0.45) & (val > 0.18)).astype(np.float32)
    m = ndi.binary_closing(m > 0, iterations=3)
    m, _, _ = largest(m, keep=2)
    m = m * (rgba[..., 3] / 255.0)
    return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.5)))


def metal_mask(rgba):
    """Polished steel / Uru highlights -> where lightning glints may travel."""
    hue, sat, val = hsv(rgba)
    lum = rgba[..., :3].mean(axis=2) / 255.0
    m = np.where((sat < 0.22) & (lum > 0.42), np.clip((lum - 0.42) * 2.2, 0, 1), 0)
    m = m * (rgba[..., 3] / 255.0)
    return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)))


def white_ground(src, name, max_w, thresh=232, sat=24, layers=("metal",), meta=None, region=None, holes=0):
    rgb = load(src)
    if region:
        x0, y0, x1, y1 = region
        rgb = rgb[y0:y1, x0:x1]
    fg = ~paper_mask(rgb, thresh, sat, holes)
    rgba = cutout(rgb, fg)
    rgba, box = crop(rgba)
    im = save(rgba, name, max_w, meta={**(meta or {}), "crop": box})
    if "metal" in layers:
        save_mask(metal_mask(rgba), f"{name}-metal", im.size)
    if "cape" in layers:
        cm = cape_mask(rgba)
        save_mask(cm, f"{name}-cape", im.size)
        # cape copy layer (pixels of the cape only) for sway animation
        layer = rgba.copy()
        layer[..., 3] = layer[..., 3] * (cm / 255.0)
        save(layer, f"{name}-capelayer", max_w, q=80)
    return rgba


# ------------------------------------------------------------------ assets
def chibis():
    white_ground("chibi-cat.jpg", "chibi-cat", 300, thresh=236, layers=())
    white_ground("chibi-point.jpg", "chibi-point", 360, thresh=236, layers=())
    white_ground("chibi-snake.jpg", "chibi-snake", 300, thresh=236, layers=())
    # sad Thor: separate the thought bubble (and its trail of dots) from the body
    rgb = load("chibi-sad.jpg")
    fg = ~paper_mask(rgb, 236, 24)
    full = cutout(rgb, fg)
    solid = full[..., 3] > 40
    lab, n = ndi.label(ndi.binary_dilation(solid, iterations=2))
    sizes = ndi.sum(solid, lab, range(1, n + 1))
    body_id = int(np.argmax(sizes)) + 1
    body = lab == body_id
    # everything up-left of the body's head line is the dream (bubble + dots)
    ys, xs = np.mgrid[0:rgb.shape[0], 0:rgb.shape[1]]
    dream = (lab > 0) & ~body & (ys < 300) & (xs < 260)
    drops = (lab > 0) & ~body & ~dream                      # tears / sweat -> stay on body layer
    b = full.copy(); b[..., 3] *= (body | drops)
    d = full.copy(); d[..., 3] *= dream
    whole, box = crop(full)
    save(whole, "chibi-sad", 340)
    # body & bubble keep the SAME canvas as 'chibi-sad' so they stack pixel-perfectly
    x0, y0, x1, y1 = box
    save(b[y0:y1, x0:x1], "chibi-sad-body", 340)
    save(d[y0:y1, x0:x1], "chibi-sad-dream", 340)


def emblem():
    g = np.asarray(Image.open(SRC / "emblem.jpg").convert("L"))
    ink = (g < 128).astype(np.uint8) * 255
    contours, hier = cv2.findContours(ink, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    h, w = ink.shape
    ys, xs = np.where(ink > 0)
    x0, y0, x1, y1 = xs.min(), ys.min(), xs.max(), ys.max()
    s = 100.0 / max(x1 - x0, y1 - y0)
    parts = []
    for c in contours:
        if cv2.contourArea(c) < 40:
            continue
        a = cv2.approxPolyDP(c, 0.6, True)[:, 0, :]
        pts = " L".join(f"{(px - x0) * s:.2f} {(py - y0) * s:.2f}" for px, py in a)
        parts.append(f"M{pts}Z")
    d = " ".join(parts)
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="currentColor" fill-rule="evenodd" d="{d}"/></svg>\n'
    (OUT / "emblem.svg").write_text(svg)
    MANIFEST["emblem"] = {"viewBox": "0 0 100 100", "d": d, "paths": len(parts)}
    print("emblem: contours", len(parts), "bytes", len(d))


def weapons():
    # reference sheets: object above y=1040, rights line + logo below (kept as credit)
    white_ground("stormbreaker-sheet.jpg", "stormbreaker", 520, thresh=238, region=(0, 0, 1200, 1040),
                 meta={"grip": [0.80, 0.90], "head": [0.25, 0.20]}, holes=200)
    white_ground("mjolnir-sheet.jpg", "mjolnir", 300, thresh=238, region=(0, 0, 1200, 1040),
                 meta={"grip": [0.5, 0.78]}, holes=200)
    for nm, src in (("credit-stormbreaker", "stormbreaker-sheet.jpg"), ("credit-mjolnir", "mjolnir-sheet.jpg")):
        save(ink_layer(load(src)[1080:1200, 0:1200]), nm, 720, q=92)
    # illustrated Mjolnir: hammer + strap = largest component; cracks = the rest
    rgb = load("mjolnir-crack.jpg")
    fg = ~paper_mask(rgb, 246, 14, holes=60)
    full = cutout(rgb, fg)
    solid = full[..., 3] > 30
    core, _, _ = largest(ndi.binary_opening(solid, iterations=6), keep=1)   # hammer + strap mass
    body = ndi.binary_dilation(core, iterations=7) & solid
    body = ndi.binary_fill_holes(body)
    cracks = solid & ~body
    whole, box = crop(full)
    x0, y0, x1, y1 = box
    b = full.copy(); b[..., 3] *= body
    c = full.copy(); c[..., 3] *= ndi.binary_dilation(cracks, iterations=1)
    im = save(whole, "mjolnir-ink", 420)
    save(b[y0:y1, x0:x1], "mjolnir-ink-body", 420)
    save(c[y0:y1, x0:x1], "mjolnir-ink-cracks", 420)


def comic_thor():
    """ISNet mask + art-directed exclusions (see module docstring)."""
    rgb8 = np.asarray(Image.open(SRC / "comic-thor.jpg").convert("RGB"))
    cache = ROOT / "tools" / "comic_isnet.npy"
    if cache.exists():
        m = np.load(cache)
    else:
        from rembg import new_session, remove
        m = np.asarray(remove(Image.fromarray(rgb8), session=new_session("isnet-general-use"), only_mask=True)).astype(np.float32) / 255
        np.save(cache, m)
    ex = Image.new("L", (rgb8.shape[1], rgb8.shape[0]), 0)
    dr = ImageDraw.Draw(ex)
    S = 2  # polygons were authored on a 600px proof
    for poly in (
        [(0, 0), (298, 0), (298, 166), (212, 172), (200, 112), (115, 105), (110, 250), (0, 275)],   # top-left panel
        [(128, 98), (300, 98), (300, 170), (242, 174), (214, 192), (198, 168), (160, 124), (134, 110)],  # above helmet
        [(0, 250), (132, 236), (140, 262), (126, 292), (60, 286), (0, 284)],                         # left of hair
        [(98, 98), (126, 112), (138, 180), (150, 255), (134, 262), (98, 262)],                      # strip left of wing
        [(215, 165), (300, 165), (300, 176), (226, 183)],                                           # sliver above helmet
    ):
        dr.polygon([(x * S, y * S) for x, y in poly], fill=255)
    excl = np.asarray(ex) > 0
    a = (m > 0.12) & ~excl
    a, _, _ = largest(a)
    a = ndi.binary_fill_holes(a)
    # caption panel visible in the gap between helmet, hammer head and the raised arm
    gap = Image.new("L", ex.size, 0)
    ImageDraw.Draw(gap).polygon([(540 + x, 440 + y) for x, y in (
        (82, 110), (95, 62), (150, 52), (215, 66), (248, 36), (305, 40), (315, 180),
        (335, 285), (300, 298), (200, 300), (120, 295), (100, 250), (88, 170))], fill=255)
    a &= ~(np.asarray(gap) > 0)
    a = ndi.binary_opening(a, iterations=2)
    a, _, _ = largest(a)
    rgba = mask_cutout(rgb8.astype(np.float32), a)
    fig, box = crop(rgba)
    im = save(fig, "comic-thor", 760, meta={"crop": box})
    save_mask(cape_mask(fig), "comic-thor-cape", im.size)
    # backdrop: the original panels with the figure inpainted away (signature kept, top-right)
    hole = ndi.binary_dilation(a, iterations=6).astype(np.uint8) * 255
    small = cv2.resize(rgb8, (600, 600)); hs = cv2.resize(hole, (600, 600))
    inp = cv2.inpaint(cv2.cvtColor(small, cv2.COLOR_RGB2BGR), hs, 9, cv2.INPAINT_TELEA)
    inp = cv2.cvtColor(inp, cv2.COLOR_BGR2RGB)
    Image.fromarray(inp).save(OUT / "comic-panels.webp", "WEBP", quality=72)
    MANIFEST["comic-panels"] = {"w": 600, "h": 600}
    save(ink_layer(rgb8[0:40, 930:1200].astype(np.float32)), "credit-comic", 270, q=92)


def cinematic():
    white_ground("mcu-carry.jpg", "mcu-carry", 560, thresh=238, layers=("metal", "cape"),
                 meta={"weapon": [0.18, 0.62], "head": [0.55, 0.08]})
    white_ground("mcu-raise.jpg", "mcu-raise", 620, thresh=236, layers=("metal", "cape"),
                 meta={"weapon": [0.13, 0.22], "head": [0.63, 0.24]})
    white_ground("mcu-fly.jpg", "mcu-fly", 560, thresh=238, layers=("metal", "cape"),
                 meta={"weapon": [0.22, 0.48], "head": [0.72, 0.18]})


if __name__ == "__main__":
    chibis(); emblem(); weapons(); comic_thor(); cinematic()
    (OUT / "manifest.json").write_text(json.dumps(MANIFEST, indent=1))
    for k, v in MANIFEST.items():
        print(f"{k:28s} {v.get('w')}x{v.get('h')}")
