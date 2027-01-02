import { coast, ellipse, lighter, slice, soft, type Layer } from "../drawing";
import type { WorldPlan } from "../plan";
import type { Spot } from "../shapes";

// The sea floor of the North Atlantic. The long ridge runs from north to south the way it does on the old charts of the kingdom,
// with the city-states on the plains to either side and the abyss behind it.
const shelf = coast([[170, 330], [420, 190], [760, 150], [1080, 120], [1380, 190], [1500, 380], [1450, 640], [1500, 860], [1420, 1120], [1240, 1400], [900, 1490], [560, 1440], [260, 1300], [120, 1020], [90, 660]], 81, 0.12);
const plain = coast([[300, 420], [560, 290], [880, 250], [1180, 260], [1330, 420], [1300, 660], [1340, 880], [1230, 1120], [1020, 1310], [720, 1350], [430, 1250], [260, 1020], [220, 700]], 82, 0.12);
const trench = coast([[1560, 250], [1660, 210], [1720, 330], [1690, 520], [1740, 720], [1710, 930], [1760, 1130], [1690, 1330], [1580, 1380], [1550, 1210], [1590, 1010], [1530, 800], [1580, 600], [1530, 420]], 83, 0.14);
const ridge = soft([[1180, 130], [1260, 300], [1190, 470], [1120, 620], [1190, 800], [1290, 960], [1230, 1150], [1130, 1290], [1160, 1470]], 2, true);
const valley = coast([[880, 1130], [1000, 1090], [1110, 1150], [1120, 1250], [1010, 1320], [890, 1290], [840, 1210]], 84, 0.14);
const current = (points: Spot[]) => soft(points, 2, true);
const currents = [current([[820, 760], [900, 560], [1060, 430], [1240, 470]]), current([[820, 760], [640, 920], [500, 1000], [420, 1090]]), current([[820, 760], [900, 960], [960, 1100], [1000, 1200]]), current([[1240, 470], [1400, 540], [1520, 660], [1640, 760]])];
const dome = (x: number, y: number, r: number, seed: number, tall: number): Layer[] => [
  { kind: "light", at: [x, y], r: r * 1.5, tone: "dome", alpha: 0.5 },
  { kind: "fill", rings: [ellipse(x, y, r, r, 60)], tone: "urban", edge: "dome", edgeWidth: 5 },
  { kind: "city", area: ellipse(x, y, r - 8, r - 8, 40), angle: seed * 17, block: [r / 7, r / 11], seed, tall },
  { kind: "circle", at: [x, y], r: r * 0.66, tone: "avenue", width: 5 },
  { kind: "circle", at: [x, y], r: r * 0.34, tone: "avenue", width: 4 },
  ...[0, 60, 120, 180, 240, 300].map((a): Layer => ({ kind: "line", points: [[x + Math.cos((a * Math.PI) / 180) * r * 0.34, y + Math.sin((a * Math.PI) / 180) * r * 0.34], [x + Math.cos((a * Math.PI) / 180) * r, y + Math.sin((a * Math.PI) / 180) * r]], width: 4, tone: "avenue" })),
  // The light on the glass.
  { kind: "fill", rings: [slice(x, y, r * 0.84, r * 0.93, 200, 262)], tone: "white", alpha: 0.28 },
];
const name = (text: string, at: Spot, size: number, turn = 0, from = 0): Layer => ({ kind: "name", text, at, size, turn, from, tone: "faint", wide: 0.18, serif: true });

export const atlantis: WorldPlan = {
  key: "atlantis",
  name: "Atlantis",
  about: "It sank, and then it got on with things. Domes on the old plains, lanterns along the currents, and a dark line in the east that nobody swims over alone.",
  parentKey: "earth",
  width: 2000,
  height: 1600,
  start: { at: [860, 760], across: 1150 },
  loose: [760, 1120],
  regions: [
    { slug: "poseidonis", name: "Poseidonis", color: "#3fb8c9", geometry: { points: lighter(ellipse(820, 760, 222, 222, 40), 40) }, about: "The capital, under the first dome. The glass is older than most countries on the surface." },
    { slug: "tritonis", name: "Tritonis", color: "#5fc79a", geometry: { points: lighter(coast(ellipse(1240, 470, 128, 110, 12), 85, 0.12)) }, about: "No dome here, and no need of one. Its people traded their legs for the whole sea." },
    { slug: "venturia", name: "Venturia", color: "#c98ac0", geometry: { points: lighter(ellipse(420, 1090, 124, 124, 32), 30) }, about: "Proud, purple, and quick to remind you that it was here first." },
    { slug: "shayeris", name: "Shayeris", color: "#b5c76a", geometry: { points: lighter(valley) }, about: "The hidden valley. If you found it, somebody let you." },
    { slug: "the-trench", name: "The Trench", color: "#4a5a8f", geometry: { points: lighter(trench) }, about: "It goes down further than the charts do. Something down there is hungry." },
    { slug: "the-royal-palace", name: "The Royal Palace", color: "#e0c060", geometry: { cx: 820, cy: 760, r: 74 }, about: "In the middle of the capital. The throne is carved for somebody who would rather be elsewhere." },
    { slug: "the-conservatory-of-the-deep", name: "The Conservatory of the Deep", color: "#9a8ae0", geometry: { points: lighter(ellipse(520, 560, 100, 100, 32), 30) }, about: "Where the sea teaches those who will listen. Some of the pupils are not born yet." },
  ],
  pins: [
    { slug: "the-throne-of-atlantis", name: "The Royal Palace", region: "the-royal-palace", at: [820, 760], icon: "palace", about: "Seven gates, one trident." },
    { slug: "the-conservatory-of-sorcery", name: "The Conservatory of Sorcery", region: "poseidonis", at: [690, 656], icon: "star", about: "The water in here remembers being stars." },
    { slug: "the-royal-treasury", name: "The Royal Treasury", region: "poseidonis", at: [966, 690], icon: "vault", about: "Nobody has robbed it twice." },
    { slug: "the-library-of-antis", name: "The Library of Antis", region: "poseidonis", at: [900, 910], icon: "book", about: "Every book is dry. Do not ask how." },
    { slug: "the-leviathan-gate", name: "The Leviathan Gate", region: "the-trench", at: [1640, 1040], icon: "gate", about: "Shut. Count the locks, and tell somebody if there are fewer than nine." },
  ],
  art: {
    ground: "abyss",
    layers: [
      { kind: "fill", rings: [shelf], tone: "deep", shore: true },
      { kind: "fill", rings: [plain], tone: "shelf", soft: 30 },
      { kind: "line", points: ridge, width: 130, tone: "high", alpha: 0.5 },
      { kind: "line", points: ridge, width: 70, tone: "rock", alpha: 0.8 },
      { kind: "scatter", area: [...ridge.map(([x, y]): Spot => [x - 70, y]), ...[...ridge].reverse().map(([x, y]): Spot => [x + 70, y])], what: "peak", step: 52, seed: 2, size: 26, gaps: [ellipse(1240, 470, 130, 112), valley] },
      { kind: "scatter", area: plain, what: "kelp", step: 62, seed: 3, size: 17, gaps: [ellipse(820, 760, 250, 250), ellipse(1240, 470, 150, 130), ellipse(420, 1090, 150, 150), ellipse(520, 560, 120, 120), valley, [[1060, 200], [1340, 200], [1400, 1000], [1240, 1300], [1060, 1300]]] },
      { kind: "fill", rings: [trench], tone: "night", edge: "high", edgeWidth: 5, shore: true },
      { kind: "line", points: soft([[1630, 260], [1620, 480], [1650, 760], [1660, 1050], [1620, 1330]], 2, true), width: 40, tone: "void", alpha: 0.9 },
      ...currents.map((points): Layer => ({ kind: "line", points, width: 9, tone: "dome", alpha: 0.35 })),
      { kind: "fill", rings: [valley], tone: "park", soft: 10, edge: "rock", edgeWidth: 4 },
      { kind: "scatter", area: valley, what: "coral", step: 30, seed: 5, size: 13 },
      ...dome(820, 760, 222, 4, 0.6),
      { kind: "fill", rings: [ellipse(820, 760, 62, 62)], tone: "marble", edge: "gold", edgeWidth: 4 },
      { kind: "fill", rings: [soft([[820, 712], [846, 760], [820, 808], [794, 760]], 1)], tone: "gold" },
      ...dome(420, 1090, 124, 7, 0.4),
      ...dome(520, 560, 100, 9, 0.3),
      { kind: "light", at: [1240, 470], r: 190, tone: "coral", alpha: 0.45 },
      { kind: "fill", rings: [coast(ellipse(1240, 470, 128, 110, 12), 85, 0.12)], tone: "urban", edge: "coral", edgeWidth: 4 },
      { kind: "scatter", area: ellipse(1240, 470, 110, 92), what: "coral", step: 27, seed: 6, size: 15 },
      { kind: "circle", at: [1640, 1040], r: 20, tone: "glow", width: 4 },
      { kind: "circle", at: [150, 1480], r: 26, tone: "glow", width: 3, dash: [8, 7] },
      { kind: "scatter", area: shelf, what: "bubble", step: 120, seed: 8, size: 6 },
      name("The gate to Xebel", [290, 1524], 18, 0, 0.3),
      name("The Long Ridge", [1216, 720], 26, 62, 0.2),
      name("The old plains", [640, 1230], 24),
      name("North Atlantic", [1750, 130], 34),
    ],
    alive: [...currents.map((points): { kind: "flow"; points: Spot[]; width: number; tone: "glow" } => ({ kind: "flow", points, width: 4, tone: "glow" })), { kind: "pulse", at: [1640, 1040], r: 26, tone: "glow" }],
  },
};
