import { box, ellipse, lighter, slice, type Layer } from "../drawing";
import type { WorldPlan } from "../plan";
import type { Spot } from "../shapes";

// The station from above: one round hall, a ring around it, and everything else docked to the ring. Two wings catch the sun.
const [cx, cy] = [800, 760];
const ray = (angle: number, r: number): Spot => [Math.round(cx + Math.cos((angle * Math.PI) / 180) * r), Math.round(cy + Math.sin((angle * Math.PI) / 180) * r)];
const pod = (angle: number, from: number, to: number, half: number): Spot[] => slice(cx, cy, from, to, angle - half, angle + half, 9);
const observation = slice(cx, cy - 400, 0, 190, 180, 360, 20);
const monitor = pod(-90, 300, 400, 30);
const quarters = pod(-32, 300, 520, 20);
const garden = pod(32, 300, 520, 20);
const cells = pod(148, 300, 520, 20);
const solar = pod(212, 300, 520, 20);
const hangar: Spot[] = [[660, 1050], [940, 1050], [980, 1110], [980, 1330], [900, 1390], [700, 1390], [620, 1330], [620, 1110]];
const wing = (side: 1 | -1): Layer[] => [0, 1, 2].flatMap((i): Layer[] => {
  const x = cx + side * (604 + i * 62);
  return [{ kind: "fill", rings: [box(x, cy, 52, 470)], tone: "panel", edge: "hull", edgeWidth: 4 }, ...Array.from({ length: 9 }, (_, j): Layer => ({ kind: "line", points: [[x - 26, cy - 188 + j * 47], [x + 26, cy - 188 + j * 47]], width: 2, tone: "hull", alpha: 0.6 })), { kind: "line", points: [[x, cy - 235], [x, cy + 235]], width: 2, tone: "hull", alpha: 0.6 }];
});
const room = (ring: Spot[]): Layer => ({ kind: "fill", rings: [ring], tone: "deck", edge: "hull", edgeWidth: 9 });
const grid = (ring: Spot[], angle: number, seed: number): Layer => ({ kind: "city", area: ring, angle, block: [46, 34], seed, tall: 0, tone: "deck" });
const door = (angle: number, r = 290): Layer => ({ kind: "line", points: [ray(angle, r - 26), ray(angle, r + 26)], width: 34, tone: "gold" });
const name = (text: string, at: Spot, size: number, turn = 0, from = 0): Layer => ({ kind: "name", text, at, size, turn, from, tone: "faint", wide: 0.2 });
const table = ellipse(cx, cy, 62, 62, 40);

export const watchtower: WorldPlan = {
  key: "watchtower",
  name: "The Watchtower",
  about: "Twenty-two thousand miles up, with the lights on. Whoever has monitor duty tonight can see your house from here.",
  parentKey: "earth",
  width: 1600,
  height: 1600,
  start: { at: [800, 780], across: 1150 },
  loose: [1010, 640],
  regions: [
    { slug: "the-hall-of-justice", name: "The Hall of Justice", color: "#d9b94a", geometry: { cx, cy, r: 176 }, about: "A round table, so that nobody sits at the head of it." },
    { slug: "the-monitor-room", name: "The Monitor Room", color: "#4fa3e0", geometry: { points: lighter(monitor, 30) }, about: "Every channel on Earth at once, and a mug that says WORLD’S OKAYEST DETECTIVE." },
    { slug: "the-observation-deck", name: "The Observation Deck", color: "#8fc8f0", geometry: { points: lighter(observation, 30) }, about: "Glass, stars, and the best place on board to say something difficult." },
    { slug: "the-living-quarters", name: "The Living Quarters", color: "#c8a88a", geometry: { points: lighter(quarters, 30) }, about: "Twelve bedrooms and one kitchen. The notes on the fridge are all in the same handwriting." },
    { slug: "the-hydroponics-bay", name: "The Hydroponics Bay", color: "#5fbf7a", geometry: { points: lighter(garden, 30) }, about: "Air, salad, and the only patch of grass for a very long way." },
    { slug: "the-armory-hangar", name: "The Armory / Hangar", color: "#98a3b3", geometry: { points: hangar }, about: "Jets on the left, things that should not be touched on the right." },
    { slug: "the-containment-cells", name: "The Containment Cells", color: "#d0605a", geometry: { points: lighter(cells, 30) }, about: "Quiet, usually. When it is loud, everybody runs the same way." },
    { slug: "the-solar-tower", name: "The Solar Tower", color: "#f0a83a", geometry: { points: lighter(solar, 30) }, about: "Keeps the lights on, and a certain Kryptonian on his feet." },
  ],
  pins: [
    { slug: "the-round-table", name: "The Round Table", region: "the-hall-of-justice", at: [cx, cy], icon: "table", about: "Seven chairs to begin with. There are more now." },
    { slug: "the-monitors", name: "The Monitor Room", region: "the-monitor-room", at: [800, 412], icon: "screen", about: "Somebody is always watching. Check the rota." },
    { slug: "the-teleportation-tubes", name: "The Teleportation Tubes", region: "the-hall-of-justice", at: [800, 888], icon: "tube", about: "Down to Happy Harbor in four seconds. Keep your arms in." },
  ],
  art: {
    ground: "space",
    layers: [
      { kind: "stars", seed: 9, count: 480, gaps: [{ at: [800, 3310], r: 1890 }] },
      { kind: "light", at: [800, 3310], r: 2030, tone: "shelf", alpha: 0.9 },
      { kind: "fill", rings: [ellipse(800, 3310, 1870, 1870, 160)], tone: "water", edge: "white", edgeWidth: 4 },
      { kind: "fill", rings: [[[120, 1600], [200, 1566], [330, 1530], [420, 1548], [520, 1520], [560, 1560], [500, 1620]], [[930, 1480], [1060, 1476], [1180, 1510], [1260, 1560], [1210, 1620], [1010, 1620], [960, 1540]]], tone: "land", soft: 8 },
      { kind: "line", points: [[200, cy], [1400, cy]], width: 26, tone: "hull" },
      ...wing(1), ...wing(-1),
      ...[-32, 32, 148, 212, -90, 90].map((a): Layer => ({ kind: "line", points: [ray(a, 170), ray(a, 320)], width: 54, tone: "hull" })),
      { kind: "line", points: [[800, 400], [800, 350]], width: 60, tone: "hull" },
      room(quarters), room(garden), room(cells), room(solar), room(monitor), room(hangar), room(observation),
      grid(quarters, -32, 1), grid(cells, 148, 2), grid(hangar, 0, 4),
      { kind: "fill", rings: [pod(32, 318, 502, 17)], tone: "park" },
      { kind: "scatter", area: pod(32, 318, 502, 17), what: "tree", step: 23, seed: 3, size: 9 },
      { kind: "light", at: ray(212, 410), r: 120, tone: "gold", alpha: 0.9 },
      { kind: "circle", at: ray(212, 410), r: 50, tone: "gold", width: 12 },
      { kind: "fill", rings: [ellipse(...ray(212, 410), 24, 24, 24)], tone: "gold" },
      { kind: "fill", rings: [slice(cx, cy - 400, 20, 172, 184, 356, 20)], tone: "panel", alpha: 0.65 },
      ...[215, 245, 270, 295, 325].map((a): Layer => ({ kind: "line", points: [[800, 360], [800 + Math.cos((a * Math.PI) / 180) * 176, 360 + Math.sin((a * Math.PI) / 180) * 176]], width: 4, tone: "hull" })),
      ...[-116, -103, -90, -77, -64].map((a): Layer => ({ kind: "fill", rings: [slice(cx, cy, 366, 388, a - 5, a + 5, 5)], tone: "glow" })),
      ...[136, 148, 160].flatMap((a): Layer[] => [360, 430, 490].map((r): Layer => ({ kind: "fill", rings: [slice(cx, cy, r - 22, r + 22, a - 4, a + 4, 5)], tone: "red", alpha: 0.5, edge: "hull", edgeWidth: 3 }))),
      { kind: "fill", rings: [[[700, 1368], [900, 1368], [900, 1396], [700, 1396]]], tone: "gold" },
      ...[710, 800, 890].map((x): Layer => ({ kind: "fill", rings: [[[x, 1180], [x + 26, 1266], [x + 8, 1256], [x, 1276], [x - 8, 1256], [x - 26, 1266]]], tone: "panel", edge: "hull", edgeWidth: 3 })),
      { kind: "circle", at: [cx, cy], r: 268, tone: "hull", width: 62 },
      { kind: "circle", at: [cx, cy], r: 268, tone: "deck", width: 40 },
      { kind: "circle", at: [cx, cy], r: 268, tone: "glow", width: 3, dash: [20, 16] },
      { kind: "fill", rings: [ellipse(cx, cy, 176, 176, 70)], tone: "deck", edge: "hull", edgeWidth: 12 },
      { kind: "circle", at: [cx, cy], r: 126, tone: "gold", width: 4 },
      { kind: "fill", rings: [table], tone: "marble", edge: "gold", edgeWidth: 7 },
      ...Array.from({ length: 12 }, (_, i): Layer => ({ kind: "fill", rings: [ellipse(...ray(i * 30, 92), 11, 11, 14)], tone: "hull", edge: "ink", edgeWidth: 2 })),
      ...[772, 800, 828].map((x): Layer => ({ kind: "fill", rings: [ellipse(x, 888, 11, 11, 16)], tone: "glow", edge: "hull", edgeWidth: 3 })),
      door(-32), door(32), door(148), door(212), door(-90, 292), door(90, 292),
      name("Earth", [800, 1560], 34),
    ],
    alive: [{ kind: "pulse", at: ray(212, 410), r: 44, tone: "gold" }, { kind: "orbit", at: [cx, cy], rx: 268, ry: 268, seconds: 40, r: 6, tone: "glow" }],
  },
};
