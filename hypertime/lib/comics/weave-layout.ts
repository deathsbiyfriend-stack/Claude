/** Where the comics hang on the Weave. The same comics always hang in the same places. */
export type Spot = { x: number; y: number };
type Tie = { a: string; b: string; weight: number };

/** How far apart two covers are, at least: 60 wide and 90 high, with room for the title. */
export const GAP = 150;

/** Every comic pushes the others away, every thread pulls two of them together, and the middle pulls at all of them. */
export function hang(ids: string[], ties: Tie[], rounds = 320): Map<string, Spot> {
  const at = ids.map((_, i) => {
    // A sunflower: evenly spread, and nothing starts on top of anything else.
    const r = GAP * 0.75 * Math.sqrt(i);
    const turn = i * 2.399963;
    return { x: r * Math.cos(turn), y: r * Math.sin(turn), dx: 0, dy: 0 };
  });
  const index = new Map(ids.map((id, i) => [id, i]));
  const pulls = ties.flatMap((t) => (index.has(t.a) && index.has(t.b) ? [[index.get(t.a)!, index.get(t.b)!, Math.min(1, 0.35 + t.weight / 14)] as const] : []));
  for (let round = 0; round < rounds; round++) {
    const heat = 34 * (1 - round / rounds) ** 1.5 + 0.4;
    for (const p of at) {
      p.dx = -p.x * 0.014;
      p.dy = -p.y * 0.022;
    }
    for (let i = 0; i < at.length; i++)
      for (let j = i + 1; j < at.length; j++) {
        const x = at[i].x - at[j].x || 0.01 * (i - j);
        const y = at[i].y - at[j].y || 0.01;
        const far = Math.hypot(x, y);
        if (far > GAP * 2.6) continue;
        const push = (GAP * GAP * 0.035) / (far * far) + (far < GAP ? (GAP - far) / far / 2.2 : 0);
        at[i].dx += x * push;
        at[i].dy += y * push;
        at[j].dx -= x * push;
        at[j].dy -= y * push;
      }
    for (const [i, j, how] of pulls) {
      const x = at[j].x - at[i].x;
      const y = at[j].y - at[i].y;
      const far = Math.hypot(x, y) || 1;
      const pull = ((far - GAP * 1.2) / far) * 0.09 * how;
      at[i].dx += x * pull;
      at[i].dy += y * pull;
      at[j].dx -= x * pull;
      at[j].dy -= y * pull;
    }
    for (const p of at) {
      const step = Math.hypot(p.dx, p.dy) || 1;
      const go = Math.min(step, heat) / step;
      p.x += p.dx * go;
      p.y += p.dy * go;
    }
  }
  return new Map(ids.map((id, i) => [id, { x: Math.round(at[i].x * 10) / 10, y: Math.round(at[i].y * 10) / 10 }]));
}

/** The part of the board that has something on it. */
export function around(spots: Iterable<Spot>, room = 110) {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of spots) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  if (left === Infinity) return { x: -300, y: -200, w: 600, h: 400 };
  return { x: left - room, y: top - room, w: right - left + room * 2, h: bottom - top + room * 2 };
}

/** A thread that hangs a little, and the next one between the same two a little further down. */
export function strand(a: Spot, b: Spot, nth: number) {
  const far = Math.hypot(b.x - a.x, b.y - a.y);
  const sag = 14 + far * 0.07 + nth * 13;
  return `M${a.x} ${a.y}Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 + sag} ${b.x} ${b.y}`;
}
