import { box, coast, ellipse, lighter, slice, type Layer } from "../drawing";
import type { WorldPlan } from "../plan";
import type { Spot } from "../shapes";

// A world that is one city, seen from above with its night side to the west. What looks like a sea is furnaces.
const [cx, cy, R] = [1000, 900, 840];
const ray = (angle: number, r: number): Spot => [Math.round(cx + Math.cos((angle * Math.PI) / 180) * r), Math.round(cy + Math.sin((angle * Math.PI) / 180) * r)];
const armagetto = coast([[760, 560], [1000, 500], [1210, 590], [1290, 790], [1230, 990], [1040, 1080], [850, 1030], [740, 880], [710, 700]], 101, 0.08);
const armagedda = coast([[470, 1090], [680, 1010], [840, 1100], [900, 1260], [800, 1440], [620, 1440], [450, 1300]], 102, 0.1);
const pits = coast([[1380, 620], [1560, 600], [1700, 760], [1710, 980], [1580, 1120], [1400, 1080], [1330, 880]], 103, 0.1);
const necropolis = coast([[1010, 1210], [1230, 1150], [1420, 1240], [1390, 1430], [1200, 1540], [1010, 1480], [950, 1340]], 104, 0.1);
const orphanage = coast([[330, 590], [520, 530], [640, 620], [640, 780], [500, 850], [330, 780]], 105, 0.1);
const xpit = coast([[240, 880], [420, 870], [500, 960], [420, 1070], [250, 1060]], 106, 0.12);
const pit = (x: number, y: number, r: number): Layer[] => [
  { kind: "light", at: [x, y], r: r * 2.1, tone: "fire", alpha: 0.75 },
  { kind: "fill", rings: [ellipse(x, y, r * 1.18, r * 1.18, 40)], tone: "rock", edge: "ink", edgeWidth: 3 },
  { kind: "fill", rings: [ellipse(x, y, r, r, 40)], tone: "fire" },
  { kind: "light", at: [x, y], r: r * 0.8, tone: "gold", alpha: 0.9 },
  { kind: "circle", at: [x, y], r: r * 1.18, tone: "street", width: 5, dash: [10, 8] },
];
const giants = [[1530, 840, 92], [1440, 990, 46], [1630, 1010, 52], [1460, 700, 40]] as const;
const others = [[760, 330, 46], [1260, 300, 58], [1010, 1630, 40], [560, 400, 26], [1480, 1310, 40], [1650, 560, 24], [700, 1560, 28], [300, 1180, 22]] as const;
const holes = [...giants, ...others].map(([x, y, r]) => ellipse(x, y, r * 1.3, r * 1.3, 24));
const sectors = [0, 45, 90, 135, 180, 225, 270, 315].map((a, i): Layer => ({ kind: "city", area: slice(cx, cy, 30, R - 14, a + 1, a + 44, 12), angle: a + 22, block: [62, 34], seed: 60 + i, tall: 0.5, gaps: [...holes, armagetto, armagedda, pits, orphanage, xpit] }));
const name = (text: string, at: Spot, size: number, turn = 0, from = 0): Layer => ({ kind: "name", text, at, size, turn, from, tone: "faint", wide: 0.2 });
// The seat of power: a spike with five sides, and a road up to it that nobody takes twice.
const star = (x: number, y: number, r: number, n = 5): Spot[] => Array.from({ length: n * 2 }, (_, i) => [Math.round(x + Math.sin((i * Math.PI) / n) * (i % 2 ? r * 0.46 : r)), Math.round(y - Math.cos((i * Math.PI) / n) * (i % 2 ? r * 0.46 : r))]);

export const apokolips: WorldPlan = {
  key: "apokolips",
  name: "Apokolips",
  about: "No sea, no forest, no sky worth the name. One city from pole to pole, and the fires that keep it awake.",
  parentKey: "earth",
  width: 2000,
  height: 1800,
  start: { at: [1000, 900], across: 1250 },
  loose: [1030, 1520],
  regions: [
    { slug: "armagetto", name: "Armagetto", color: "#c2543c", geometry: { points: lighter(armagetto) }, about: "The capital, and the slum at its feet. They are the same place." },
    { slug: "armagedda", name: "Armagedda", color: "#8a6a4a", geometry: { points: lighter(armagedda) }, about: "Where everything ends up that Armagetto throws away. People too." },
    { slug: "the-fire-pits", name: "The Fire Pits", color: "#ff7a2f", geometry: { points: lighter(pits) }, about: "Light, heat and power for a whole world. Stoked by hand." },
    { slug: "the-tower-of-darkseid", name: "The Tower of Darkseid", color: "#d01f2f", geometry: { cx: 1000, cy: 700, r: 104 }, about: "You can see it from everywhere. That is what it is for." },
    { slug: "the-necropolis", name: "The Necropolis", color: "#7a6f9a", geometry: { points: lighter(necropolis) }, about: "Under the streets: tunnels older than the city, and gods who did not finish dying." },
    { slug: "the-orphanage", name: "The Orphanage", color: "#a05a8a", geometry: { points: lighter(orphanage) }, about: "Granny loves you. Granny will love you until you are good." },
    { slug: "the-x-pit", name: "Granny Goodness’s X-Pit", color: "#c08a3a", geometry: { points: lighter(xpit) }, about: "Lessons, with an audience. One pupil ever got out." },
  ],
  pins: [
    { slug: "the-central-citadel", name: "The Central Citadel", region: "armagetto", at: [1000, 850], icon: "fortress", about: "Walls behind walls, and every one of them faces inwards." },
    { slug: "the-omega-gate", name: "The Omega Gate", region: "armagetto", at: [1000, 960], icon: "gate", about: "It opens once for most people." },
    { slug: "the-tower", name: "The Tower of Darkseid", region: "the-tower-of-darkseid", at: [1000, 690], icon: "omega", about: "He is standing at the window with his hands behind his back." },
    { slug: "the-great-pit", name: "The Fire Pits", region: "the-fire-pits", at: [1530, 840], icon: "flame", about: "The largest of them. Do not count the workers, it changes." },
    { slug: "the-source-wall", name: "The Source Wall", region: null, at: [1862, 176], icon: "wall", about: "The end of everything there is. There are faces in it." },
  ],
  art: {
    ground: "void",
    layers: [
      { kind: "stars", seed: 5, count: 260, gaps: [{ at: [cx, cy], r: R + 20 }] },
      { kind: "light", at: [cx, cy], r: R * 1.18, tone: "fire", alpha: 0.5 },
      { kind: "fill", rings: [ellipse(cx, cy, R, R, 110)], tone: "urban", edge: "fire", edgeWidth: 5 },
      ...sectors,
      ...[200, 350, 500, 650, 790].map((r): Layer => ({ kind: "circle", at: [cx, cy], r, tone: "fire", width: r === 500 ? 9 : 5, alpha: 0.55 })),
      ...[0, 45, 90, 135, 180, 225, 270, 315].map((a): Layer => ({ kind: "line", points: [ray(a, 210), ray(a, R - 10)], width: 9, tone: "fire", alpha: 0.5 })),
      { kind: "fill", rings: [armagetto], tone: "building", edge: "fire", edgeWidth: 4 },
      { kind: "city", area: armagetto, angle: 12, block: [30, 20], seed: 81, tall: 0.7, gaps: [ellipse(1000, 700, 120, 120), ellipse(1000, 880, 110, 110)] },
      { kind: "fill", rings: [armagedda], tone: "rock", edge: "ink", edgeWidth: 4 },
      { kind: "city", area: armagedda, angle: 38, block: [22, 16], seed: 82, tall: 0.15 },
      { kind: "fill", rings: [orphanage, xpit], tone: "night", edge: "red", edgeWidth: 4 },
      { kind: "city", area: orphanage, angle: 0, block: [56, 36], seed: 83, tall: 0.6 },
      { kind: "circle", at: [365, 968], r: 62, tone: "red", width: 12 },
      { kind: "circle", at: [365, 968], r: 36, tone: "red", width: 7 },
      { kind: "line", points: [[325, 928], [405, 1008]], width: 10, tone: "red" },
      { kind: "line", points: [[405, 928], [325, 1008]], width: 10, tone: "red" },
      { kind: "fill", rings: [pits], tone: "rock", edge: "fire", edgeWidth: 4 },
      ...[...giants, ...others].flatMap(([x, y, r]) => pit(x, y, r)),
      // Down below: drawn as what it is, a maze under the streets.
      { kind: "fill", rings: [necropolis], tone: "void", alpha: 0.72 },
      { kind: "line", points: necropolis, width: 5, tone: "tunnel", dash: [16, 12], closed: true },
      ...[0, 1, 2, 3].map((i): Layer => ({ kind: "line", points: ellipse(1190, 1340, 170 - i * 42, 128 - i * 32, 20, 30 + i * 70, 340 + i * 70), width: 6, tone: "tunnel" })),
      { kind: "fill", rings: [ellipse(1000, 880, 100, 100, 40)], tone: "night", edge: "fire", edgeWidth: 5 },
      { kind: "fill", rings: [box(1000, 860, 88, 88, 45)], tone: "building", edge: "ink", edgeWidth: 4 },
      { kind: "line", points: [[1000, 780], [1000, 850]], width: 16, tone: "red" },
      { kind: "circle", at: [1000, 960], r: 24, tone: "red", width: 8 },
      { kind: "light", at: [1000, 700], r: 190, tone: "red", alpha: 0.8 },
      { kind: "fill", rings: [star(1000, 700, 104)], tone: "night", edge: "red", edgeWidth: 5 },
      { kind: "fill", rings: [star(1000, 700, 52)], tone: "building", edge: "red", edgeWidth: 4 },
      // Night falls on one side only, and stays there.
      { kind: "fill", rings: [[...ellipse(cx, cy, R, R, 60, 92, 268), ...ellipse(cx - 110, cy, R * 0.56, R * 0.98, 60, 92, 268).reverse()]], tone: "void", alpha: 0.45 },
      { kind: "line", points: coast([[1790, -20], [1840, 120], [1900, 250], [2020, 330]], 107, 0.1, 3, true), width: 44, tone: "gold", alpha: 0.5 },
      { kind: "line", points: coast([[1790, -20], [1840, 120], [1900, 250], [2020, 330]], 107, 0.1, 3, true), width: 16, tone: "white", alpha: 0.5 },
      name("The Night-Time Zone", [300, 480], 24, -48),
      name("Longshadow", [1130, 420], 28, 8, 0.2),
      name("The Hunger Dogs’ Road", [820, 960], 15, 24, 0.8),
    ],
    alive: [...giants.slice(0, 3).map(([x, y, r]) => ({ kind: "pulse" as const, at: [x, y] as Spot, r, tone: "fire" as const })), { kind: "pulse", at: [1000, 700], r: 60, tone: "red" }],
  },
};
