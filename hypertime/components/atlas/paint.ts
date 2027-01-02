/* eslint-disable @typescript-eslint/no-unused-expressions -- one path is often a move and a line, and they belong on one line */
import { dice, type Art, type Ground, type Layer, type Tone } from "@/lib/atlas/drawing";
import { boxOf, holds, type Spot } from "@/lib/atlas/shapes";
import { mix, paletteOf, type Palette, type Skin } from "@/lib/atlas/skins";

/** The part of a world that is being looked at: the spot in the middle, and how many pixels one unit takes up. */
export type View = { x: number; y: number; k: number };

/** The photographs that have arrived, by their address. */
export type Pictures = ReadonlyMap<string, HTMLImageElement>;
type Ready = { pictures: Pictures; world: string; skin: Skin; palette: Palette; unit: number; art: Art; width: number; height: number; made: WeakMap<Layer, unknown>; grain: CanvasPattern | null };

const trace = (path: Path2D, ring: Spot[], open = false) => {
  ring.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  if (!open) path.closePath();
  return path;
};
const pathOf = (rings: Spot[][]) => rings.reduce((path, ring) => trace(path, ring), new Path2D());
const inRing = (ring: Spot[], x: number, y: number) => holds({ points: ring }, [x, y]);

/** Everything about a layer that does not depend on where somebody looks is worked out once. */
function once<T>(ready: Ready, layer: Layer, make: () => T): T {
  const have = ready.made.get(layer) as T | undefined;
  if (have) return have;
  const made = make();
  ready.made.set(layer, made);
  return made;
}

type Houses = { clip: Path2D; lanes: Path2D; rows: { walls: Path2D; roofs: [Path2D, Path2D, Path2D] }[] };
function buildCity(layer: Extract<Layer, { kind: "city" }>): Houses {
  const { area, angle, block, seed, tall, gaps = [] } = layer;
  const frame = boxOf(area);
  const [cx, cy] = [frame.x + frame.w / 2, frame.y + frame.h / 2];
  const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
  const turn = (u: number, v: number): Spot => [cx + u * cos - v * sin, cy + u * sin + v * cos];
  const reach = Math.hypot(frame.w, frame.h) / 2;
  const roll = dice(seed);
  const lanes = new Path2D();
  const [across, down] = [Math.ceil(reach / block[0]), Math.ceil(reach / block[1])];
  for (let i = -across; i <= across; i++) trace(lanes, [turn(i * block[0], -reach), turn(i * block[0], reach)], true);
  for (let j = -down; j <= down; j++) trace(lanes, [turn(-reach, j * block[1]), turn(reach, j * block[1])], true);
  const rows: Houses["rows"] = [];
  const free = (x: number, y: number) => inRing(area, x, y) && !gaps.some((gap) => inRing(gap, x, y));
  const lane = Math.min(5, block[1] * 0.16);
  // From the back to the front, so that what stands in front covers what stands behind.
  const order = Math.abs(cos) >= Math.abs(sin) ? { rows: down, cells: across, at: (r: number, c: number): Spot => [c * block[0], (cos < 0 ? -r : r) * block[1]] } : { rows: across, cells: down, at: (r: number, c: number): Spot => [(sin < 0 ? -r : r) * block[0], c * block[1]] };
  for (let r = -order.rows; r < order.rows; r++) {
    const row = { walls: new Path2D(), roofs: [new Path2D(), new Path2D(), new Path2D()] as [Path2D, Path2D, Path2D] };
    let any = false;
    for (let c = -order.cells; c < order.cells; c++) {
      const [u, v] = order.at(r, c);
      const lots = 1 + Math.floor(roll() * 3);
      let from = u + lane / 2;
      const room = block[0] - lane;
      for (let n = 0; n < lots; n++) {
        const w = room / lots;
        const [luck, high, shade] = [roll(), roll(), roll()];
        const [x0, x1, y0, y1] = [from + 1, from + w - 1, v + lane / 2, v + block[1] - lane / 2 - (luck < 0.3 ? block[1] * 0.25 : 0)];
        from += w;
        if (luck > 0.94) continue;
        const base = [turn(x0, y0), turn(x1, y0), turn(x1, y1), turn(x0, y1)];
        if (!base.every(([x, y]) => free(x, y))) continue;
        const up = tall * (3 + high * high * high * 44);
        const roof = base.map(([x, y]): Spot => [x - up * 0.1, y - up * 0.62]);
        if (up > 1) base.forEach((p, i) => trace(row.walls, [p, base[(i + 1) % 4], roof[(i + 1) % 4], roof[i]]));
        trace(row.roofs[Math.floor(shade * 3)], roof);
        any = true;
      }
    }
    if (any) rows.push(row);
  }
  const clip = pathOf([area, ...gaps]);
  return { clip, lanes, rows };
}

/** Spots spread over an area as if by hand: a grid that nobody can see any more. */
function spread(layer: Extract<Layer, { kind: "scatter" }>): { x: number; y: number; s: number; r: number }[] {
  const frame = boxOf(layer.area);
  const roll = dice(layer.seed * 31 + 7);
  const out: { x: number; y: number; s: number; r: number }[] = [];
  let odd = false;
  for (let y = frame.y; y <= frame.y + frame.h; y += layer.step * 0.86, odd = !odd)
    for (let x = frame.x + (odd ? layer.step / 2 : 0); x <= frame.x + frame.w; x += layer.step) {
      const [px, py, s, r] = [x + (roll() - 0.5) * layer.step * 0.8, y + (roll() - 0.5) * layer.step * 0.7, layer.size * (0.7 + roll() * 0.6), roll()];
      if (inRing(layer.area, px, py) && !layer.gaps?.some((gap) => inRing(gap, px, py))) out.push({ x: px, y: py, s, r });
    }
  return out.sort((a, b) => a.y - b.y);
}

type Glyph = { path: Path2D; tone: Tone; toward?: Tone; by?: number; stroke?: number };
function glyphs(layer: Extract<Layer, { kind: "scatter" }>): Glyph[] {
  const spots = spread(layer);
  const [a, b, c] = [new Path2D(), new Path2D(), new Path2D()];
  const dot = (p: Path2D, x: number, y: number, r: number) => (p.moveTo(x + r, y), p.arc(x, y, r, 0, Math.PI * 2));
  switch (layer.what) {
    case "tree":
      for (const { x, y, s } of spots) (dot(a, x + s * 0.18, y + s * 0.2, s * 0.5), dot(b, x, y, s * 0.5), dot(c, x - s * 0.12, y - s * 0.14, s * 0.26));
      return [{ path: a, tone: "ink", toward: "wood", by: 0.5 }, { path: b, tone: "wood" }, { path: c, tone: "wood", toward: "white", by: 0.16 }];
    case "pine":
      for (const { x, y, s } of spots) (trace(a, [[x - s * 0.34, y], [x, y - s], [x + s * 0.34, y]]), trace(b, [[x, y - s], [x + s * 0.34, y], [x, y]]));
      return [{ path: a, tone: "wood" }, { path: b, tone: "wood", toward: "ink", by: 0.35 }];
    case "peak":
      // Each on its own, because mountains stand in front of each other.
      return spots.flatMap(({ x, y, s, r }): Glyph[] => {
        const [body, shade, cap] = [new Path2D(), new Path2D(), new Path2D()];
        const [top, lean] = [y - s, (r - 0.5) * s * 0.3];
        trace(body, [[x - s * 0.8, y], [x + lean - s * 0.28, y - s * 0.55], [x + lean, top], [x + s * 0.36, y - s * 0.46], [x + s * 0.85, y]]);
        trace(shade, [[x + lean, top], [x + s * 0.36, y - s * 0.46], [x + s * 0.85, y], [x + s * 0.2, y], [x + lean + s * 0.06, y - s * 0.5]]);
        trace(cap, [[x + lean - s * 0.19, y - s * 0.68], [x + lean, top], [x + lean + s * 0.24, y - s * 0.66], [x + lean + s * 0.08, y - s * 0.6], [x + lean - s * 0.02, y - s * 0.72]]);
        return [{ path: body, tone: "high" }, { path: shade, tone: "high", toward: "ink", by: 0.38 }, { path: cap, tone: "snow" }];
      });
    case "dune":
      for (const { x, y, s } of spots) (a.moveTo(x - s * 0.6, y), a.quadraticCurveTo(x - s * 0.1, y - s * 0.5, x + s * 0.2, y - s * 0.12), a.quadraticCurveTo(x + s * 0.35, y - s * 0.3, x + s * 0.7, y));
      return [{ path: a, tone: "rock", stroke: layer.size * 0.1 }];
    case "crystal":
      for (const { x, y, s, r } of spots) (trace(a, [[x - s * 0.2, y], [x + (r - 0.5) * s * 0.6, y - s], [x + s * 0.24, y]]), trace(b, [[x + (r - 0.5) * s * 0.6, y - s], [x + s * 0.24, y], [x + s * 0.02, y]]));
      return [{ path: a, tone: "crystal" }, { path: b, tone: "crystal", toward: "white", by: 0.45 }];
    case "house":
      for (const { x, y, s } of spots) (trace(a, [[x - s * 0.4, y], [x - s * 0.4, y - s * 0.4], [x + s * 0.4, y - s * 0.4], [x + s * 0.4, y]]), trace(b, [[x - s * 0.5, y - s * 0.38], [x, y - s * 0.8], [x + s * 0.5, y - s * 0.38]]));
      return [{ path: a, tone: "building" }, { path: b, tone: "red", toward: "building", by: 0.45 }];
    case "coral":
      for (const { x, y, s, r } of spots) for (const lean of [-0.5, 0, 0.5]) (a.moveTo(x, y), a.quadraticCurveTo(x + lean * s * 0.3, y - s * 0.5, x + lean * s, y - s * (0.7 + r * 0.3)));
      return [{ path: a, tone: "coral", stroke: layer.size * 0.18 }];
    case "kelp":
      for (const { x, y, s, r } of spots) for (const lean of [-0.3, 0.1, 0.4]) (a.moveTo(x + lean * s, y), a.bezierCurveTo(x + lean * s + s * 0.3, y - s * 0.3, x + lean * s - s * 0.3, y - s * 0.7, x + lean * s + (r - 0.5) * s * 0.4, y - s * (0.8 + r * 0.4)));
      return [{ path: a, tone: "wood", stroke: layer.size * 0.12 }];
    case "bubble":
      for (const { x, y, s } of spots) dot(a, x, y, s * 0.5);
      return [{ path: a, tone: "dome", stroke: layer.size * 0.14 }];
  }
}

/** A small tile of noise, dots or nothing, which is laid over the whole drawing. */
function grainOf(skin: Skin): HTMLCanvasElement | null {
  if (skin !== "vintage" && skin !== "satellite" && skin !== "comic") return null;
  const size = skin === "comic" ? 10 : 180;
  const tile = document.createElement("canvas");
  tile.width = tile.height = size;
  const ctx = tile.getContext("2d")!;
  if (skin === "comic") {
    ctx.fillStyle = "rgba(20,16,40,0.17)";
    for (const [x, y] of [[2.5, 2.5], [7.5, 7.5]]) (ctx.beginPath(), ctx.arc(x, y, 1.5, 0, 7), ctx.fill());
    return tile;
  }
  const roll = dice(77);
  const spots = skin === "vintage" ? 900 : 1500;
  for (let i = 0; i < spots; i++) {
    const dark = roll() < 0.5;
    const r = skin === "vintage" ? roll() * 1.3 : roll() * roll() * 7;
    ctx.fillStyle = `rgba(${dark ? "30,18,6" : "255,250,230"},${(skin === "vintage" ? 0.1 : 0.045) * (0.4 + roll())})`;
    const [x, y] = [roll() * size, roll() * size];
    // Once more on the other side, so that no seam shows.
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) (ctx.beginPath(), ctx.ellipse(x + dx, y + dy, r, r * (0.5 + roll() * 0.5), roll() * 3, 0, 7), ctx.fill());
  }
  return tile;
}

/** How much of a photograph each look lets through, and what it takes from it: everything, or only light and shade for its own colours. */
const PHOTO: Record<Skin, { land: number; sea: number; as: GlobalCompositeOperation } | null> = {
  modern: { land: 0.9, sea: 0.86, as: "source-over" },
  satellite: { land: 1, sea: 1, as: "source-over" },
  vintage: { land: 0.3, sea: 0, as: "luminosity" },
  noir: { land: 0.5, sea: 0.12, as: "luminosity" },
  holographic: { land: 0.34, sea: 0.1, as: "luminosity" },
  comic: null,
};

export function prepare(world: { key: string; width: number; height: number }, art: Art, skin: Skin, pictures: Pictures): Ready {
  return { pictures, world: world.key, skin, palette: paletteOf(world.key, skin), unit: world.key === "earth" ? 0.42 : 1, art, width: world.width, height: world.height, made: new WeakMap(), grain: null };
}
/** The same world in another skin keeps everything that was worked out for it. */
export const restyle = (ready: Ready, skin: Skin, pictures: Pictures): Ready => ({ ...ready, pictures, skin, palette: paletteOf(ready.world, skin), grain: null });
export type { Ready };

const GROUNDS: Record<Ground, [Tone, Tone]> = { sea: ["deep", "water"], space: ["void", "void"], void: ["void", "void"], abyss: ["water", "water"], icefield: ["snow", "ice"] };

export function paint(ctx: CanvasRenderingContext2D, ready: Ready, view: View, width: number, height: number, ratio: number) {
  const { palette, skin, art, unit } = ready;
  const { k } = view;
  const heavy = skin === "comic" ? 1.7 : skin === "vintage" ? 0.8 : 1;
  const glass = skin === "holographic";
  const [ox, oy] = [width / 2 - view.x * k, height / 2 - view.y * k];
  const seen = { x: view.x - width / 2 / k, y: view.y - height / 2 / k, w: width / k, h: height / k };
  const world = () => ctx.setTransform(ratio * k, 0, 0, ratio * k, ratio * ox, ratio * oy);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const [top, bottom] = GROUNDS[art.ground];
  const sky = ctx.createLinearGradient(0, oy, 0, oy + ready.height * k);
  sky.addColorStop(0, palette[top]);
  sky.addColorStop(1, palette[bottom]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  world();
  ctx.lineJoin = ctx.lineCap = "round";
  // Nothing thinner than most of a pixel, or it flickers while the map moves.
  const wide = (w: number, least = 0.7) => Math.max(w, least / k);
  const hidden = (ring: Spot[], more = 0) => {
    const b = boxOf(ring);
    return b.x - more > seen.x + seen.w || b.x + b.w + more < seen.x || b.y - more > seen.y + seen.h || b.y + b.h + more < seen.y;
  };

  const photo = PHOTO[skin];
  const real = !!photo && ready.pictures.size > 0;
  for (const layer of art.layers) {
    if (layer.bare && real) continue;
    ctx.globalAlpha = "alpha" in layer && layer.alpha !== undefined ? layer.alpha : 1;
    const base = ctx.globalAlpha;
    switch (layer.kind) {
      case "fill": {
        const path = once(ready, layer, () => pathOf(layer.rings));
        if (layer.rings.length < 9 && layer.rings.every((ring) => hidden(ring, 60))) break;
        if (layer.shore && !(real && photo.sea > 0.5)) {
          ctx.strokeStyle = palette.shelf;
          for (const [w, a] of [[62, 0.16], [38, 0.22], [18, 0.34]]) {
            ctx.globalAlpha = base * a;
            ctx.lineWidth = w * unit;
            ctx.stroke(path);
          }
          if (skin === "vintage") {
            ctx.globalAlpha = 0.34;
            ctx.strokeStyle = palette.ink;
            for (const w of [64, 44, 26]) (ctx.lineWidth = w * unit + wide(0.9), ctx.stroke(path), (ctx.globalAlpha = 1), (ctx.strokeStyle = mix(palette.water, palette.deep, 0.4)), (ctx.lineWidth = w * unit), ctx.stroke(path), (ctx.globalAlpha = 0.34), (ctx.strokeStyle = palette.ink));
          }
          ctx.globalAlpha = base;
        }
        if (layer.soft) {
          ctx.strokeStyle = palette[layer.tone];
          for (const [w, a] of [[2, 0.14], [1.3, 0.2], [0.7, 0.28]]) {
            ctx.globalAlpha = base * a;
            ctx.lineWidth = layer.soft * w;
            ctx.stroke(path);
          }
          ctx.globalAlpha = base;
        }
        ctx.fillStyle = palette[layer.tone];
        if (glass && layer.tone !== "void" && layer.tone !== "night") ctx.globalAlpha = base * 0.72;
        ctx.fill(path);
        ctx.globalAlpha = base;
        if (layer.edge || glass) {
          ctx.strokeStyle = palette[layer.edge ?? "ink"];
          ctx.lineWidth = wide((layer.edgeWidth ?? 2) * unit ** 0.4 * heavy);
          if (!layer.edge) ctx.globalAlpha = base * 0.3;
          ctx.stroke(path);
        }
        break;
      }
      case "line": {
        const path = once(ready, layer, () => trace(new Path2D(), layer.points, !layer.closed));
        if (hidden(layer.points, layer.width)) break;
        ctx.setLineDash(layer.dash ?? []);
        if (layer.casing) {
          ctx.strokeStyle = palette[layer.casing];
          ctx.lineWidth = wide(layer.width + 5 * heavy, 2);
          ctx.stroke(path);
        }
        ctx.strokeStyle = palette[layer.tone];
        ctx.lineWidth = wide(layer.width);
        ctx.stroke(path);
        ctx.setLineDash([]);
        break;
      }
      case "circle":
        ctx.beginPath();
        ctx.arc(layer.at[0], layer.at[1], layer.r, 0, Math.PI * 2);
        if (layer.width) {
          ctx.setLineDash(layer.dash ?? []);
          ctx.strokeStyle = palette[layer.tone];
          ctx.lineWidth = wide(layer.width);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.fillStyle = palette[layer.tone];
          ctx.fill();
        }
        break;
      case "light": {
        const [x, y] = layer.at;
        if (hidden([[x - layer.r, y - layer.r], [x + layer.r, y + layer.r]])) break;
        const glow = ctx.createRadialGradient(x, y, 0, x, y, layer.r);
        const tone = palette[layer.tone];
        for (const [stop, a] of [[0, "b0"], [0.4, "62"], [0.75, "1c"], [1, "00"]] as const) glow.addColorStop(stop, tone + a);
        ctx.fillStyle = glow;
        ctx.fillRect(x - layer.r, y - layer.r, layer.r * 2, layer.r * 2);
        break;
      }
      case "city": {
        if (hidden(layer.area)) break;
        const city = once(ready, layer, () => buildCity(layer));
        const close = k * layer.block[1];
        ctx.save();
        ctx.clip(city.clip, "evenodd");
        ctx.strokeStyle = palette.street;
        ctx.globalAlpha = base * Math.min(1, 0.25 + close / 26);
        ctx.lineWidth = wide(Math.min(5, layer.block[1] * 0.16), 0.5);
        ctx.stroke(city.lanes);
        ctx.restore();
        ctx.globalAlpha = base;
        if (close < 9 || layer.tall === 0) break;
        // Houses come up out of the streets as one comes closer.
        ctx.globalAlpha = base * Math.min(1, (close - 9) / 7);
        const building = layer.tone ? mix(palette.building, palette[layer.tone], 0.6) : palette.building;
        const walls = mix(building, skin === "noir" ? "#000000" : palette.ink, skin === "noir" ? 0.6 : 0.5);
        const roofs = [building, mix(building, palette.white, 0.13), mix(building, palette.urban, 0.45)];
        for (const row of city.rows) {
          ctx.fillStyle = walls;
          ctx.fill(row.walls);
          row.roofs.forEach((roof, i) => ((ctx.fillStyle = roofs[i]), ctx.fill(roof)));
          if (skin === "comic" || glass || skin === "vintage") {
            ctx.strokeStyle = palette.ink;
            ctx.lineWidth = wide(skin === "comic" ? 1.1 : 0.6, 0.5);
            row.roofs.forEach((roof) => ctx.stroke(roof));
          }
        }
        ctx.globalAlpha = base;
        break;
      }
      case "scatter": {
        if (layer.size * k < 2.2 || hidden(layer.area)) break;
        ctx.globalAlpha = base * Math.min(1, (layer.size * k - 1.6) / 2.6);
        for (const glyph of once(ready, layer, () => glyphs(layer))) {
          const colour = glyph.toward ? mix(palette[glyph.tone], palette[glyph.toward], glyph.by ?? 0.3) : palette[glyph.tone];
          if (glyph.stroke) ((ctx.strokeStyle = colour), (ctx.lineWidth = wide(glyph.stroke)), ctx.stroke(glyph.path));
          else ((ctx.fillStyle = colour), ctx.fill(glyph.path));
        }
        ctx.globalAlpha = base;
        break;
      }
      case "stars": {
        const stars = once(ready, layer, () => {
          const roll = dice(layer.seed);
          const sizes = [new Path2D(), new Path2D(), new Path2D()];
          // The sky is far wider than the map, for screens that are as well.
          for (let i = 0; i < layer.count * 4; i++) {
            const [x, y, s] = [(roll() * 3.2 - 1.1) * ready.width, (roll() * 2.1 - 0.55) * ready.height, roll()];
            if (layer.gaps?.some((gap) => Math.hypot((x - gap.at[0]) / gap.r, (y - gap.at[1]) / (gap.ry ?? gap.r)) < 1)) continue;
            const r = s < 0.72 ? 1.1 : s < 0.94 ? 1.9 : 3;
            const path = sizes[s < 0.72 ? 0 : s < 0.94 ? 1 : 2];
            path.moveTo(x + r, y);
            path.arc(x, y, r, 0, 7);
          }
          return sizes;
        });
        ctx.fillStyle = skin === "vintage" ? palette.ink : palette.white;
        stars.forEach((path, i) => ((ctx.globalAlpha = [0.45, 0.7, 0.95][i]), ctx.fill(path)));
        ctx.globalAlpha = base;
        break;
      }
      case "picture": {
        const picture = photo && ready.pictures.get(layer.src);
        const much = !photo ? 0 : layer.src.includes("sea") ? photo.sea : photo.land;
        if (!picture || !much) break;
        ctx.save();
        ctx.clip(once(ready, layer, () => pathOf(layer.inside)));
        ctx.globalAlpha = much;
        ctx.globalCompositeOperation = photo.as;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(picture, layer.at.x, layer.at.y, layer.at.w, layer.at.h);
        ctx.restore();
        break;
      }
      case "globe": {
        const { at: [x, y], r, ry = r, tone, air } = layer;
        const [lit, dark] = [palette[tone], palette[skin === "vintage" || skin === "comic" ? "ink" : "void"]];
        const deep = skin === "comic" ? 0.35 : skin === "vintage" ? 0.55 : 1;
        const disc = (from: number, to: number, cx: number, cy: number, stops: [number, string][], outer: number) => {
          const shade = ctx.createRadialGradient(cx, cy, from, cx, cy, to);
          for (const [stop, colour] of stops) shade.addColorStop(stop, colour);
          ctx.fillStyle = shade;
          ctx.beginPath();
          ctx.arc(0, 0, outer, 0, Math.PI * 2);
          if (outer > r) ctx.arc(0, 0, r, 0, Math.PI * 2, true);
          ctx.fill();
        };
        const hex = (a: number) => Math.round(a * 255).toString(16).padStart(2, "0");
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, ry / r);
        // The light comes from the upper left, and the edge is always a little darker than the middle.
        disc(r * 0.3, r * 1.34, -r * 0.3, -r * 0.34, [[0, dark + "00"], [0.5, dark + hex(0.1 * deep)], [0.8, dark + hex(0.42 * deep)], [1, dark + hex(0.78 * deep)]], r);
        const thin = Math.min(0.93, 1 - air);
        disc(r * thin, r, 0, 0, [[0, lit + "00"], [1, lit + hex(0.3)]], r);
        disc(r, r * (1 + air), 0, 0, [[0, lit + hex(0.62)], [0.25, lit + hex(0.28)], [1, lit + "00"]], r * (1 + air));
        ctx.restore();
        break;
      }
      case "name":
        break;
    }
  }
  if (art.haze) {
    world();
    const [w, h, from, to] = [ready.width, ready.height, 160, 1500];
    const far = palette[top];
    for (const [ax, ay, bx, by, box] of [
      [-from, 0, -to, 0, [-9000, -9000, 9000 - from, 20000]], [w + from, 0, w + to, 0, [w + from, -9000, 9000, 20000]],
      [0, -from, 0, -to, [-9000, -9000, 20000, 9000 - from]], [0, h + from, 0, h + to, [-9000, h + from, 20000, 9000]],
    ] as [number, number, number, number, [number, number, number, number]][]) {
      const mist = ctx.createLinearGradient(ax, ay, bx, by);
      mist.addColorStop(0, `${far}00`);
      mist.addColorStop(1, far);
      ctx.fillStyle = mist;
      ctx.fillRect(...box);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  // Names last, so that nothing runs through them.
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const layer of art.layers) {
    if (layer.kind !== "name" || (layer.from ?? 0) > k) continue;
    const size = Math.min(layer.size * k, Math.max(15, layer.size * 0.9));
    if (size < 7.5) continue;
    const [x, y] = [ox + layer.at[0] * k, oy + layer.at[1] * k];
    if (x < -200 || y < -60 || x > width + 200 || y > height + 60) continue;
    ctx.setTransform(ratio, 0, 0, ratio, ratio * x, ratio * y);
    ctx.rotate(((layer.turn ?? 0) * Math.PI) / 180);
    ctx.font = `${skin === "vintage" ? "italic " : ""}600 ${size}px ${skin === "holographic" ? "ui-monospace, Menlo, monospace" : layer.serif || skin === "vintage" ? "Georgia, 'Times New Roman', serif" : "system-ui, sans-serif"}`;
    if ("letterSpacing" in ctx) ctx.letterSpacing = `${(layer.wide ?? 0.1) * size}px`;
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = palette[layer.tone];
    ctx.fillText(layer.text, 0, 0);
  }
  ctx.globalAlpha = 1;

  if (glass) {
    world();
    ctx.strokeStyle = palette.glow;
    ctx.globalAlpha = 0.1;
    ctx.lineWidth = 1 / k;
    ctx.beginPath();
    const gap = 100;
    for (let x = Math.floor(seen.x / gap) * gap; x < seen.x + seen.w; x += gap) (ctx.moveTo(x, seen.y), ctx.lineTo(x, seen.y + seen.h));
    for (let y = Math.floor(seen.y / gap) * gap; y < seen.y + seen.h; y += gap) (ctx.moveTo(seen.x, y), ctx.lineTo(seen.x + seen.w, y));
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  const tile = ready.grain ?? (grainOf(skin) && ctx.createPattern(grainOf(skin)!, "repeat"));
  if (tile) {
    ready.grain = tile;
    ctx.setTransform(ratio, 0, 0, ratio, ratio * (ox % 180), ratio * (oy % 180));
    ctx.fillStyle = tile;
    ctx.fillRect(-180, -180, width + 360, height + 360);
  }
}
