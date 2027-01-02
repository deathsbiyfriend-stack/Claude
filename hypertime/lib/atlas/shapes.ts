import { z } from "zod";

/** A place on a map, in that map's own units. Every world has its own size: see MapWorld. */
export type Spot = [number, number];
export type ShapeType = "CIRCLE" | "POLYGON" | "RECT";
export type Geometry = { cx: number; cy: number; r: number } | { points: Spot[] } | { x: number; y: number; w: number; h: number };
export type Shape = { shapeType: ShapeType; geometry: Geometry };

const number = z.number().finite().min(-500).max(10_000);
export const geometrySchema = z.union([
  z.object({ cx: number, cy: number, r: z.number().min(4).max(2000) }).strict(),
  z.object({ points: z.array(z.tuple([number, number])).min(3, "A shape needs three corners or more.").max(400) }).strict(),
  z.object({ x: number, y: number, w: z.number().min(4).max(4000), h: z.number().min(4).max(4000) }).strict(),
]);

export const shapeTypeOf = (g: Geometry): ShapeType => ("r" in g ? "CIRCLE" : "points" in g ? "POLYGON" : "RECT");

/** The corners, going round. A circle gets enough of them to look like one. */
export function corners(g: Geometry, round = 40): Spot[] {
  if ("points" in g) return g.points;
  if ("r" in g) return Array.from({ length: round }, (_, i) => [g.cx + g.r * Math.cos((i / round) * 2 * Math.PI), g.cy + g.r * Math.sin((i / round) * 2 * Math.PI)]);
  return [[g.x, g.y], [g.x + g.w, g.y], [g.x + g.w, g.y + g.h], [g.x, g.y + g.h]];
}

export type Box = { x: number; y: number; w: number; h: number };
export function boxOf(points: Spot[]): Box {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

const inRing = (ring: Spot[], x: number, y: number) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[ax, ay], [bx, by]] = [ring[i], ring[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
};
export function holds(g: Geometry, [x, y]: Spot) {
  if ("r" in g) return Math.hypot(x - g.cx, y - g.cy) <= g.r;
  if ("points" in g) return inRing(g.points, x, y);
  return x >= g.x && x <= g.x + g.w && y >= g.y && y <= g.y + g.h;
}

export const areaOf = (ring: Spot[]) => Math.abs(ring.reduce((sum, [x, y], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * y, 0)) / 2;

const toEdge = (ring: Spot[], x: number, y: number) => {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[ax, ay], [bx, by]] = [ring[j], ring[i]];
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
};
/** Where a name or a face stands best: the spot inside that is farthest from every edge. The middle of a crescent can lie outside it. */
export function middle(g: Geometry): Spot {
  if ("r" in g) return [g.cx, g.cy];
  if (!("points" in g)) return [g.x + g.w / 2, g.y + g.h / 2];
  let { x, y, w, h } = boxOf(g.points);
  let best: Spot = [x + w / 2, y + h / 2];
  let room = -Infinity;
  for (let pass = 0; pass < 4; pass++) {
    const [fx, fy, fw, fh] = [x, y, w, h];
    for (let i = 0; i <= 10; i++)
      for (let j = 0; j <= 10; j++) {
        const spot: Spot = [fx + (fw * i) / 10, fy + (fh * j) / 10];
        const far = toEdge(g.points, ...spot) * (inRing(g.points, ...spot) ? 1 : -1);
        if (far > room) [room, best] = [far, spot];
      }
    [w, h] = [fw / 4, fh / 4];
    [x, y] = [best[0] - w / 2, best[1] - h / 2];
  }
  return [Math.round(best[0]), Math.round(best[1])];
}

/** The same shape somewhere else, by its middle. */
export function movedTo(g: Geometry, [x, y]: Spot): Geometry {
  const [mx, my] = middle(g);
  const [dx, dy] = [Math.round(x - mx), Math.round(y - my)];
  if ("r" in g) return { ...g, cx: g.cx + dx, cy: g.cy + dy };
  if ("points" in g) return { points: g.points.map(([a, b]) => [a + dx, b + dy]) };
  return { ...g, x: g.x + dx, y: g.y + dy };
}

export const pathOf = (g: Geometry) =>
  "r" in g
    ? `M${g.cx - g.r} ${g.cy}a${g.r} ${g.r} 0 1 0 ${2 * g.r} 0a${g.r} ${g.r} 0 1 0 ${-2 * g.r} 0Z`
    : `M${corners(g).map((p) => p.join(" ")).join("L")}Z`;

/**
 * Up to two people stand side by side around the middle of a place, each a little further along the spiral than the last.
 * From three on they become one group: see CROWD.
 */
export const CROWD = 3;
export function spiral(index: number, of: number, step: number): Spot {
  if (of < 2) return [0, 0];
  const angle = index * 2.4 + Math.PI;
  const far = step * Math.sqrt(index + 0.55);
  return [Math.round(Math.cos(angle) * far), Math.round(Math.sin(angle) * far * 0.45)];
}
