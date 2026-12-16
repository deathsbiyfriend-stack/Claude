#!/usr/bin/env python3
"""
BOOSTERVISION asset pipeline
============================

Reproducible extraction of the supplied illustrations into transparent,
tightly-cropped, web-optimised layers.

    python3 tools/extract_assets.py          # from the boostervision/ folder

Requirements: Python 3.9+, Pillow (with WebP), NumPy, SciPy.

Method (no ML models, fully deterministic):
  1. "Background" = near-white, low-saturation pixels that are 4-connected to
     the image border (flood fill). Interior whites (sparkles, highlights,
     teeth, specular glints) are never touched because they are enclosed by
     the comic ink line.
  2. A 2px band around the cut is "colour-to-alpha"'d against white, which
     un-blends anti-aliased ink from the paper so the edges sit cleanly on
     dark navy without a white halo.
  3. Connected components are used to split the model sheet into its three
     poses and to separate artist signatures (kept as credit assets – they
     are shown in the control panel's credits, never discarded).
  4. For each character layer we also derive:
       *-gold.webp  a greyscale luminance mask of the metallic gold/yellow
                    pixels (armor + visor). The userscript sweeps light ONLY
                    through these masks, so reflections travel across the
                    armor rather than across the whole picture.
       *-head.webp  (hero poses) a feathered head/shoulder layer, cut at the
                    neck, which is animated independently on top of the full
                    figure (head-tilt / weight shift without stretching art).
  5. The insignia is vectorised from the supplied banner by measuring the
     chevron's corner points and the star's centre/radius/rotation from the
     pixel mask, then written as an even-odd SVG path.
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "assets" / "source"
OUT = ROOT / "assets" / "extracted"
OUT.mkdir(parents=True, exist_ok=True)

MANIFEST: dict = {}


# ----------------------------------------------------------------- helpers
def load(name: str) -> np.ndarray:
    return np.asarray(Image.open(SRC / name).convert("RGB")).astype(np.float32)


def background_mask(rgb: np.ndarray, thresh: float = 232, sat: float = 22) -> np.ndarray:
    """Near-white pixels connected to the border."""
    mn = rgb.min(axis=2)
    mx = rgb.max(axis=2)
    whiteish = (mn >= thresh) & ((mx - mn) <= sat)
    lab, _ = ndi.label(whiteish)
    border = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    border = border[border > 0]
    return np.isin(lab, border)


def cutout(rgb: np.ndarray, bg: np.ndarray, band: int = 2) -> np.ndarray:
    """Return RGBA float array with a de-haloed, softened edge."""
    fg = ~bg
    # close pinholes, drop specks
    fg = ndi.binary_opening(fg, iterations=1)
    alpha = fg.astype(np.float32)

    # colour-to-alpha against white in the edge band
    edge = fg & ~ndi.binary_erosion(fg, iterations=band)
    darkness = (255.0 - rgb).max(axis=2) / 255.0  # 0 on white paper, 1 on ink
    a_edge = np.clip(darkness * 1.6, 0, 1)
    alpha = np.where(edge, a_edge, alpha)
    # un-premultiply white out of the edge colour
    a3 = np.clip(alpha, 1e-3, 1)[..., None]
    col = np.where(edge[..., None], (rgb - 255.0 * (1 - a3)) / a3, rgb)
    col = np.clip(col, 0, 255)
    # 0.6px feather to kill stair-stepping
    a_img = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
    interior = ndi.binary_erosion(fg, iterations=band + 1)
    alpha = np.where(interior, 1.0, np.minimum(np.asarray(a_img).astype(np.float32) / 255.0, alpha))
    return np.dstack([col, np.clip(alpha, 0, 1) * 255])


def bbox(mask: np.ndarray, pad: int = 6):
    ys, xs = np.where(mask)
    h, w = mask.shape
    return (max(xs.min() - pad, 0), max(ys.min() - pad, 0),
            min(xs.max() + pad + 1, w), min(ys.max() + pad + 1, h))


def gold_mask(rgba: np.ndarray) -> np.ndarray:
    """Luminance-weighted mask of metallic gold / yellow pixels."""
    rgb = rgba[..., :3] / 255.0
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(axis=2), rgb.min(axis=2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    # hue in degrees
    hue = np.zeros_like(mx)
    d = np.maximum(mx - mn, 1e-6)
    hue = np.where(mx == r, 60 * (((g - b) / d) % 6), hue)
    hue = np.where(mx == g, 60 * (((b - r) / d) + 2), hue)
    hue = np.where(mx == b, 60 * (((r - g) / d) + 4), hue)
    is_gold = (hue >= 22) & (hue <= 58) & (sat > 0.28) & (mx > 0.42)
    lum = 0.3 * r + 0.59 * g + 0.11 * b
    m = np.where(is_gold, np.clip((lum - 0.25) * 1.6, 0, 1), 0)
    m = m * (rgba[..., 3] / 255.0)
    img = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
    return np.asarray(img)


def save_rgba(arr: np.ndarray, name: str, max_w: int | None = None, q: int = 86, meta: dict | None = None):
    im = Image.fromarray(arr.astype(np.uint8), "RGBA")
    if max_w and im.width > max_w:
        im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)
    im.save(OUT / f"{name}.webp", "WEBP", quality=q, method=6, exact=False)
    im.save(OUT / f"{name}.png", optimize=True)
    MANIFEST[name] = {"w": im.width, "h": im.height, **(meta or {})}
    return im


def save_mask(m: np.ndarray, name: str, size: tuple[int, int]):
    # masks are soft by nature: store at half resolution, CSS scales them up
    half = (max(size[0] // 2, 1), max(size[1] // 2, 1))
    im = Image.fromarray(m.astype(np.uint8), "L").resize(half, Image.LANCZOS)
    # white RGB with mask as alpha -> usable directly as CSS mask-image
    rgba = Image.merge("RGBA", (Image.new("L", half, 255),) * 3 + (im,))
    rgba.save(OUT / f"{name}.webp", "WEBP", quality=55, method=6)
    MANIFEST[name] = {"w": size[0], "h": size[1]}


def head_layer(rgba: np.ndarray, box: tuple[int, int, int, int], feather: float) -> np.ndarray:
    """Copy of the figure restricted to an ellipse-ish region with feathered edge."""
    h, w = rgba.shape[:2]
    x0, y0, x1, y1 = box
    yy, xx = np.mgrid[0:h, 0:w]
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    rx, ry = (x1 - x0) / 2, (y1 - y0) / 2
    dist = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
    m = np.clip((1.0 + feather - dist) / feather, 0, 1)
    out = rgba.copy()
    out[..., 3] = out[..., 3] * m
    return out


# ------------------------------------------------------------- pipelines
def hero(src: str, name: str, max_w: int, head_box_frac, anchors: dict):
    rgb = load(src)
    bg = background_mask(rgb)
    rgba = cutout(rgb, bg)
    x0, y0, x1, y1 = bbox(rgba[..., 3] > 8)
    rgba = rgba[y0:y1, x0:x1]
    im = save_rgba(rgba, name, max_w, meta={"anchors": anchors, "crop": [int(x0), int(y0), int(x1), int(y1)]})
    gm = gold_mask(rgba)
    save_mask(gm, f"{name}-gold", im.size)
    if head_box_frac:
        hh, ww = rgba.shape[:2]
        fx0, fy0, fx1, fy1 = head_box_frac
        hl = head_layer(rgba, (fx0 * ww, fy0 * hh, fx1 * ww, fy1 * hh), feather=0.18)
        save_rgba(hl, f"{name}-head", max_w, meta={"pivot": [(fx0 + fx1) / 2, fy1]})
    return rgba


def model_sheet():
    rgb = load("model-sheet.jpg")
    bg = background_mask(rgb)
    rgba = cutout(rgb, bg)
    fg = rgba[..., 3] > 20
    lab, n = ndi.label(ndi.binary_dilation(fg, iterations=3))
    sizes = ndi.sum(fg, lab, range(1, n + 1))
    comps = sorted([(s, i + 1) for i, s in enumerate(sizes)], reverse=True)
    poses = []
    for s, idx in comps:
        m = lab == idx
        x0, y0, x1, y1 = bbox(m & fg, pad=4)
        poses.append(dict(size=float(s), idx=idx, box=(x0, y0, x1, y1)))
    print("model sheet components:", [(p["size"], p["box"]) for p in poses[:6]])
    big = [p for p in poses if p["size"] > 20000]
    small = [p for p in poses if 1500 < p["size"] <= 20000]
    names = {}
    for p in big:
        x0, y0, x1, y1 = p["box"]
        if (y1 - y0) > 1000:
            names["stand"] = p
        elif y0 < 300:
            names["arms"] = p
        else:
            names["back"] = p
    for key, p in names.items():
        x0, y0, x1, y1 = p["box"]
        layer = rgba.copy()
        layer[..., 3] *= (lab == p["idx"])
        layer = layer[y0:y1, x0:x1]
        nm = f"pose-{key}"
        im = save_rgba(layer, nm, 760 if key == "stand" else 640)
        save_mask(gold_mask(layer), f"{nm}-gold", im.size)
    # signature stamp (bottom-right, red) -> credits asset
    for p in small:
        x0, y0, x1, y1 = p["box"]
        if x0 > 1000 and y0 > 1150:
            layer = rgba.copy()
            layer[..., 3] *= (lab == p["idx"])
            save_rgba(layer[y0:y1, x0:x1], "credit-modelsheet", 160)


def chibi():
    rgb = load("chibi.jpg")
    bg = background_mask(rgb, thresh=238, sat=14)
    rgba = cutout(rgb, bg)
    fg = rgba[..., 3] > 20
    lab, n = ndi.label(ndi.binary_dilation(fg, iterations=2))
    sizes = ndi.sum(fg, lab, range(1, n + 1))
    main = int(np.argmax(sizes)) + 1
    x0, y0, x1, y1 = bbox(lab == main, pad=4)
    layer = rgba.copy()
    layer[..., 3] *= (lab == main)
    save_rgba(layer[y0:y1, x0:x1], "chibi", 320, q=92)
    # artist credit text at the bottom is kept as its own asset
    cred = (lab != main) & (lab > 0) & (np.arange(rgb.shape[0])[:, None] > 1000)
    if cred.any():
        cx0, cy0, cx1, cy1 = bbox(cred, pad=6)
        layer = rgba.copy()
        layer[..., 3] *= cred
        save_rgba(layer[cy0:cy1, cx0:cx1], "credit-chibi", 200)


def insignia():
    rgb = load("insignia-banner.jpg")
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    yellow = (r > 180) & (g > 150) & (b < 140)
    ys, xs = np.where(yellow)
    # chevron outer points
    left = (xs.min(), ys[xs == xs.min()].min())
    right = (xs.max(), ys[xs == xs.max()].min())
    bottom = (xs[ys == ys.max()].mean(), ys.max())
    cx = (left[0] + right[0]) / 2
    col = yellow[:, int(round(cx))]
    notch = (cx, np.where(col)[0].min())
    # star: blue pixels enclosed by the yellow region
    filled = ndi.binary_fill_holes(yellow)
    hole = filled & ~yellow
    hole = ndi.binary_opening(hole, iterations=1)
    sy, sx = np.where(hole)
    scx, scy = sx.mean(), sy.mean()
    rr = np.sqrt((sx - scx) ** 2 + (sy - scy) ** 2)
    R = float(np.percentile(rr, 99.7))
    top_pt = (sx[sy.argmin()], sy.min())
    rot = math.degrees(math.atan2(top_pt[1] - scy, top_pt[0] - scx)) + 90
    # normalise into a 0..100 box
    W = right[0] - left[0]
    ox, oy = left[0], min(left[1], right[1])
    H = bottom[1] - oy
    s = 100 / W

    def P(x, y):
        return f"{(x - ox) * s:.2f} {(y - oy) * s:.2f}"

    # regular star, inner radius ratio of the classic 5-point star
    ri = R * 0.382
    pts = []
    for k in range(10):
        ang = math.radians(rot - 90 + k * 36)
        rad = R if k % 2 == 0 else ri
        pts.append(P(scx + rad * math.cos(ang), scy + rad * math.sin(ang)))
    chevron = f"M{P(*left)} L{P(*notch)} L{P(*right)} L{P(*bottom)} Z"
    star = "M" + " L".join(pts) + " Z"
    vb_h = H * s
    data = {"chevron": chevron, "star": star, "viewBox": f"0 0 100 {vb_h:.2f}"}
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{data["viewBox"]}">'
           f'<path fill="#FFD638" fill-rule="evenodd" d="{chevron} {star}"/></svg>\n')
    (OUT / "insignia.svg").write_text(svg)
    MANIFEST["insignia"] = data
    print("insignia", data)


if __name__ == "__main__":
    # head boxes are fractions of the cropped figure: (x0, y0, x1, y1)
    hero("thumbsup.jpg", "hero-thumbsup", 820, (0.12, 0.0, 0.66, 0.47),
         anchors={"gauntlet": [0.86, 0.74], "visor": [0.45, 0.25]})
    hero("dramatic.jpg", "hero-alarm", 520, None,
         anchors={"gauntlet": [0.30, 0.12], "visor": [0.33, 0.06]})
    model_sheet()
    chibi()
    insignia()
    (OUT / "manifest.json").write_text(json.dumps(MANIFEST, indent=2))
    print(json.dumps({k: (v.get("w"), v.get("h")) for k, v in MANIFEST.items()}, indent=1))
