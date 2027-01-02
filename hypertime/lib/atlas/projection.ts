/**
 * From longitude and latitude to the chart of Earth. It is an Equal Earth projection with a weak lens over the east
 * coast of America, because a dozen of the cities that matter here stand within a few hours' drive of each other. Any stronger,
 * and it no longer looks like Earth.
 */
const [A1, A2, A3, A4] = [1.340264, -0.081106, 0.000893, 0.003796];
const ROOT = Math.sqrt(3) / 2;
export const EARTH = { width: 2000, height: 1400, cx: 1000, cy: 890, k: 348 } as const;
const LENS = { lon: -76, lat: 40, reach: 340, power: 0.7 };

function flat(lon: number, lat: number): [number, number] {
  const t = Math.asin(ROOT * Math.sin((lat * Math.PI) / 180));
  const t2 = t * t;
  const t6 = t2 * t2 * t2;
  const l = (lon * Math.PI) / 180;
  const x = (l * Math.cos(t)) / (ROOT * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2)));
  const y = t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2));
  return [EARTH.cx + x * EARTH.k, EARTH.cy - y * EARTH.k];
}
const eye = flat(LENS.lon, LENS.lat);
export function project(lon: number, lat: number): [number, number] {
  const [x, y] = flat(lon, lat);
  const [dx, dy] = [x - eye[0], y - eye[1]];
  const r = Math.hypot(dx, dy) / LENS.reach;
  const more = 1 + LENS.power * Math.exp(-r * r);
  return [eye[0] + dx * more, eye[1] + dy * more];
}
