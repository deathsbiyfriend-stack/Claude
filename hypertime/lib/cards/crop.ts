/** Which part of a picture shows: the point that matters most, from 0 to 1 each way, and how far in to go. */
export type Shot = { picture: string | null; x: number; y: number; zoom: number };
export type Size = { width: number; height: number };

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

/**
 * Lays a picture over a box of any shape so that the chosen point sits as near the middle as the picture's
 * edges allow. Everything is a percentage of the box, so one stored point works in every frame at every size.
 * `sharp` is how wide the box can be, in pixels, before the picture has to be stretched.
 */
export function place(size: Size, ratio: number, shot: Pick<Shot, "x" | "y" | "zoom">) {
  const scale = Math.max(ratio / size.width, 1 / size.height) * Math.max(1, shot.zoom);
  const [width, height] = [size.width * scale, size.height * scale];
  const left = clamp(ratio / 2 - shot.x * width, ratio - width, 0);
  const top = clamp(0.5 - shot.y * height, 1 - height, 0);
  return { width: (width / ratio) * 100, height: height * 100, left: (left / ratio) * 100, top: top * 100, sharp: ratio / scale };
}

/** Never so far in that fewer than this many of the picture's own pixels fill the frame. */
const LEAST = 96;
export function mostZoom(size: Size, ratio: number) {
  return Math.round(clamp(place(size, ratio, { x: 0.5, y: 0.5, zoom: 1 }).sharp / LEAST, 1, 4) * 10) / 10;
}
