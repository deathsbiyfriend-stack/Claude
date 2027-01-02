import { box, coast, divide, ellipse, lighter, slice, soft, type Layer } from "../drawing";
import type { WorldPlan } from "../plan";
import type { Spot } from "../shapes";

// Forest, water and mountains that nobody builds on, and the one city above them, so that it does not stand on anything.
const land = coast([[120, 260], [360, 130], [700, 170], [960, 110], [1280, 150], [1620, 120], [1870, 300], [1900, 620], [1790, 860], [1880, 1120], [1700, 1400], [1380, 1470], [1060, 1400], [760, 1500], [420, 1460], [170, 1280], [90, 960], [180, 640]], 111, 0.13);
const [forest, mountains, mound, lakes] = divide(land, [[420, 560], [1420, 360], [1500, 1180], [640, 1160]]);
const bigLake = coast([[420, 1060], [640, 980], [840, 1060], [900, 1210], [760, 1330], [540, 1330], [400, 1220]], 112, 0.14);
const smallLake = coast(ellipse(960, 1000, 80, 46, 9), 113, 0.18);
const tarn = coast(ellipse(1180, 300, 66, 38, 8), 114, 0.18);
const river = soft([[1180, 330], [1080, 480], [1120, 640], [1000, 800], [960, 1000], [860, 1100]], 2, true);
const river2 = soft([[640, 1330], [620, 1420], [660, 1540]], 2, true);
const river3 = soft([[300, 330], [420, 620], [380, 860], [500, 1060]], 2, true);
const [sx, sy] = [1120, 660];
const city = ellipse(sx, sy, 216, 168, 56);
const name = (text: string, at: Spot, size: number, turn = 0, from = 0): Layer => ({ kind: "name", text, at, size, turn, from, tone: "faint", wide: 0.2, serif: true });
const spire = (x: number, y: number, w: number, h: number): Layer[] => [
  { kind: "fill", rings: [[[x - w, y], [x - w * 0.5, y - h * 0.7], [x, y - h], [x + w * 0.5, y - h * 0.7], [x + w, y]]], tone: "gold", edge: "ink", edgeWidth: 2 },
  { kind: "line", points: [[x, y - h], [x, y - h - 20]], width: 3, tone: "gold" },
];

export const newGenesis: WorldPlan = {
  key: "new-genesis",
  name: "New Genesis",
  about: "Morning, most of the time. Nobody has ever felled a tree here to build a house, and it shows.",
  parentKey: "earth",
  width: 2000,
  height: 1600,
  start: { at: [1060, 760], across: 1250 },
  loose: [560, 920],
  regions: [
    { slug: "the-forests", name: "The Forests", color: "#5fae6a", geometry: { points: lighter(forest) }, about: "The Primitives live here and need nothing from anybody." },
    { slug: "the-mountains", name: "The Mountains", color: "#a59ad0", geometry: { points: lighter(mountains) }, about: "Lonar’s country. Under the snow there are cities from before this world was new." },
    { slug: "the-water-bodies", name: "The Water Bodies", color: "#5ab0dd", geometry: { points: lighter(lakes) }, about: "Lakes you can drink from and a coast without a single harbour." },
    { slug: "the-bug-mound", name: "The Bug Mound", color: "#d0a04f", geometry: { points: lighter(mound) }, about: "A million of them, and every one knows the way home." },
    { slug: "supertown", name: "Supertown", color: "#f0c84a", geometry: { points: lighter(city, 40) }, about: "It floats, so that its shadow is the only thing it puts on the ground." },
  ],
  pins: [
    { slug: "the-floating-city", name: "Supertown", region: "supertown", at: [1120, 650], icon: "floating", about: "Highfather keeps the door open." },
    { slug: "the-mound", name: "The Bug Mound", region: "the-bug-mound", at: [1520, 1180], icon: "hive", about: "Knock first. Then wait for all of them to answer." },
    { slug: "the-source", name: "The Source Wall", region: null, at: [1880, 1500], icon: "wall", about: "A hand of fire writes on it, now and then." },
  ],
  art: {
    ground: "sea",
    layers: [
      { kind: "fill", rings: [land], tone: "land", shore: true, edge: "ink" },
      { kind: "fill", rings: [soft([[1000, 190], [1400, 210], [1760, 300], [1800, 560], [1520, 620], [1300, 500], [1100, 380]])], tone: "high", soft: 46 },
      { kind: "fill", rings: [soft([[1260, 980], [1560, 880], [1780, 1020], [1740, 1280], [1480, 1400], [1260, 1260]])], tone: "sand", soft: 46 },
      { kind: "fill", rings: [soft([[190, 380], [480, 250], [800, 300], [860, 600], [640, 840], [300, 860]])], tone: "wood", soft: 46 },
      { kind: "scatter", area: forest, what: "tree", step: 31, seed: 3, size: 14, gaps: [ellipse(sx, sy + 130, 230, 120)] },
      { kind: "scatter", area: lakes, what: "tree", step: 74, seed: 4, size: 12, gaps: [bigLake, smallLake] },
      { kind: "scatter", area: mountains, what: "peak", step: 78, seed: 5, size: 34, gaps: [tarn, ellipse(sx, sy + 40, 260, 230)] },
      { kind: "scatter", area: mountains, what: "pine", step: 66, seed: 6, size: 12, gaps: [tarn, ellipse(sx, sy + 40, 250, 220)] },
      { kind: "scatter", area: mound, what: "dune", step: 74, seed: 7, size: 24, gaps: [ellipse(1520, 1180, 130, 100)] },
      { kind: "line", points: river, width: 12, tone: "water" },
      { kind: "line", points: river3, width: 9, tone: "water" },
      { kind: "line", points: river2, width: 13, tone: "water" },
      { kind: "fill", rings: [bigLake, smallLake, tarn], tone: "water", shore: false, edge: "sand", edgeWidth: 5 },
      // The mound, and its doors.
      { kind: "fill", rings: [coast(ellipse(1520, 1180, 108, 84, 12), 116, 0.1)], tone: "rock", edge: "ink", edgeWidth: 3 },
      { kind: "fill", rings: [coast(ellipse(1512, 1164, 70, 52, 10), 117, 0.1)], tone: "high", edge: "ink", edgeWidth: 1.5 },
      ...[[1480, 1180], [1540, 1150], [1560, 1210], [1500, 1224], [1508, 1140]].map(([x, y]): Layer => ({ kind: "fill", rings: [ellipse(x, y, 11, 8, 14)], tone: "night" })),
      { kind: "scatter", area: mountains, what: "crystal", step: 210, seed: 9, size: 13, gaps: [ellipse(sx, sy, 280, 280)] },
      { kind: "circle", at: [1690, 450], r: 26, tone: "marble", width: 7, dash: [14, 9] },
      { kind: "circle", at: [1240, 1290], r: 20, tone: "marble", width: 6, dash: [12, 9] },
      // The city's shadow on the country below it, and then the city.
      { kind: "fill", rings: [ellipse(sx + 46, sy + 176, 204, 92, 48)], tone: "night", alpha: 0.3, soft: 26 },
      { kind: "light", at: [sx, sy], r: 400, tone: "gold", alpha: 0.5 },
      { kind: "fill", rings: [[...ellipse(sx, sy, 216, 168, 28, 0, 180), [sx - 120, sy + 196], [sx, sy + 236], [sx + 120, sy + 196]].sort((a, b) => Math.atan2(a[1] - sy - 60, a[0] - sx) - Math.atan2(b[1] - sy - 60, b[0] - sx)) as Spot[]], tone: "high", edge: "ink", edgeWidth: 3 },
      { kind: "fill", rings: [city], tone: "marble", edge: "gold", edgeWidth: 8 },
      { kind: "city", area: ellipse(sx, sy, 196, 150, 48), angle: 0, block: [34, 22], seed: 91, tall: 0.5, gaps: [ellipse(sx, sy, 78, 58), slice(sx, sy, 110, 128, 0, 360, 30)] },
      { kind: "line", points: ellipse(sx, sy, 122, 92, 48), width: 9, tone: "avenue", closed: true },
      { kind: "fill", rings: [ellipse(sx, sy, 76, 56, 36)], tone: "park", edge: "gold", edgeWidth: 4 },
      ...spire(sx - 42, sy + 16, 15, 70), ...spire(sx + 42, sy + 16, 15, 70), ...spire(sx, sy + 24, 22, 116),
      ...spire(sx - 150, sy + 30, 12, 48), ...spire(sx + 150, sy + 30, 12, 48),
      { kind: "line", points: coast([[1700, 1620], [1800, 1520], [1900, 1480], [2020, 1380]], 118, 0.1, 3, true), width: 44, tone: "gold", alpha: 0.55 },
      { kind: "line", points: coast([[1700, 1620], [1800, 1520], [1900, 1480], [2020, 1380]], 118, 0.1, 3, true), width: 16, tone: "white", alpha: 0.7 },
      { kind: "fill", rings: [box(300, 1180, 46, 46, 45)], tone: "marble", edge: "ink", edgeWidth: 2 },
      name("Lonar’s Range", [1560, 250], 28, 8),
      name("Ruins of the old cities", [1650, 520], 17, 0, 0.5),
      name("The Singing Lake", [650, 1180], 22, 0, 0.3),
    ],
    alive: [{ kind: "orbit", at: [sx, sy], rx: 262, ry: 96, seconds: 34, r: 7, tone: "gold" }, { kind: "orbit", at: [sx, sy - 10], rx: 300, ry: 120, seconds: 51, r: 5, tone: "white" }],
  },
};
