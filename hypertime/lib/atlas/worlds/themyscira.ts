import { coast, divide, ellipse, lighter, soft, type Layer } from "../drawing";
import type { WorldPlan } from "../plan";
import type { Spot } from "../shapes";

// A crescent island with a harbour in its arms, and smaller islands around it that are not always where they were.
const main = coast([[700, 300], [860, 280], [1000, 330], [1110, 420], [1180, 540], [1190, 680], [1160, 800], [1180, 900], [1130, 1010], [1030, 1100], [940, 1130], [896, 1070], [902, 985], [860, 930], [790, 918], [728, 948], [700, 1020], [692, 1096], [610, 1120], [510, 1066], [430, 980], [380, 870], [360, 740], [390, 610], [430, 500], [500, 400], [600, 340]], 61, 0.14);
const mighdall = coast([[1240, 250], [1330, 210], [1430, 250], [1460, 340], [1410, 420], [1310, 430], [1236, 360]], 62, 0.18);
const healing = coast([[130, 560], [200, 520], [270, 550], [286, 630], [230, 690], [150, 670], [110, 610]], 63, 0.18);
const doorway = coast([[1320, 1080], [1390, 1060], [1440, 1120], [1420, 1200], [1340, 1210], [1290, 1150]], 64, 0.24);
const reformation = coast([[250, 1230], [330, 1190], [420, 1230], [430, 1310], [350, 1360], [260, 1320]], 65, 0.2);
const isles = [[1060, 1290, 44], [980, 1400, 26], [560, 1330, 30], [300, 260, 36], [380, 180, 20], [1470, 760, 30], [160, 940, 26], [860, 1260, 16], [1180, 1440, 22], [700, 150, 18]].map(([x, y, r], i) => coast(ellipse(x, y, r, r * 0.75, 8), 70 + i, 0.2));
const [temple, palace, training, forge, market, armory] = divide(main, [[960, 420], [770, 560], [520, 620], [1080, 680], [800, 790], [570, 900]]);
const harbor = ellipse(800, 1030, 96, 92, 28);
const river = soft([[930, 470], [900, 600], [960, 700], [930, 820], [880, 925]], 2, true);
const path = (points: Spot[]): Layer => ({ kind: "line", points: soft(points, 2, true), width: 7, tone: "path" });
const name = (text: string, at: Spot, size: number, turn = 0, from = 0): Layer => ({ kind: "name", text, at, size, turn, from, tone: "faint", wide: 0.16, serif: true });
const columns = (x: number, y: number, w: number, h: number): Layer[] => [
  { kind: "fill", rings: [ellipse(x, y, w * 0.95, h * 1.3, 24)], tone: "sand", edge: "ink", edgeWidth: 1.5 },
  { kind: "fill", rings: [[[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]]], tone: "marble", edge: "ink", edgeWidth: 2 },
  ...Array.from({ length: 6 }, (_, i): Layer => ({ kind: "line", points: [[x - w / 2 + ((i + 0.5) * w) / 6, y - h / 2 + 4], [x - w / 2 + ((i + 0.5) * w) / 6, y + h / 2 - 4]], width: 2.5, tone: "sand" })),
];

export const themyscira: WorldPlan = {
  key: "themyscira",
  name: "Themyscira",
  about: "An island that decides for itself who may find it. Sailors have put it in three different seas, and all of them were right at the time.",
  parentKey: "earth",
  width: 1600,
  height: 1600,
  start: { at: [780, 720], across: 1000 },
  loose: [1080, 1180],
  regions: [
    { slug: "the-palace", name: "The Palace", color: "#d9b25a", geometry: { points: lighter(palace) }, about: "White steps, blue sea on three sides, and a throne that is usually empty because its queen is outside." },
    { slug: "the-temple", name: "The Temple", color: "#c8b8e0", geometry: { points: lighter(temple) }, about: "On the northern heights, where the gods used to answer out loud." },
    { slug: "the-training-grounds", name: "The Training Grounds", color: "#d18a5b", geometry: { points: lighter(training) }, about: "Sand, shields, and lessons that start before sunrise." },
    { slug: "the-forge", name: "The Forge", color: "#c9604a", geometry: { points: lighter(forge) }, about: "Under the old mountain. The fire was a gift, and it has never gone out." },
    { slug: "the-market", name: "The Market", color: "#7fb58a", geometry: { points: lighter(market) }, about: "Olives, cloth, gossip. Three thousand years of it." },
    { slug: "the-armory", name: "The Armory", color: "#8fa3b8", geometry: { points: lighter(armory) }, about: "Everything in here has a name. Please use it." },
    { slug: "the-harbor", name: "The Harbor", color: "#4fa9c4", geometry: { points: lighter(harbor, 30) }, about: "Ships go out from here. Very few come in." },
  ],
  pins: [
    { slug: "the-royal-palace", name: "The Royal Palace", region: "the-palace", at: [770, 556], icon: "palace", about: "Doors open, guards polite, neither by accident." },
    { slug: "the-main-temple", name: "The Main Temple", region: "the-temple", at: [962, 416], icon: "temple", about: "Leave your sword outside. Leave your anger too, if you can." },
    { slug: "the-armory-hall", name: "The Armory", region: "the-armory", at: [560, 892], icon: "shield", about: "Racks to the ceiling, and one that stands empty." },
    { slug: "the-forge-of-hephaestus", name: "The Forge", region: "the-forge", at: [1078, 690], icon: "anvil", about: "Bring your own hammer." },
    { slug: "the-harbor-quay", name: "The Harbor", region: "the-harbor", at: [800, 950], icon: "docks", about: "One mooring is kept free for a plane that nobody can see." },
    { slug: "dooms-doorway", name: "Doom’s Doorway", region: null, at: [1368, 1136], icon: "gate", about: "Guarded day and night. Not to keep people out." },
  ],
  art: {
    ground: "sea",
    layers: [
      { kind: "fill", rings: [main, mighdall, healing, doorway, reformation, ...isles], tone: "sand", shore: true, edge: "ink" },
      { kind: "fill", rings: [main, mighdall, healing, reformation].map((ring) => inward(ring, 20)), tone: "land", soft: 6 },
      { kind: "fill", rings: [inward(doorway, 14)], tone: "rock" },
      { kind: "scatter", area: temple, what: "peak", step: 74, seed: 3, size: 24, gaps: [ellipse(962, 416, 90, 66)] },
      { kind: "fill", rings: [soft([[1130, 560], [1160, 660], [1110, 760], [1030, 740], [1010, 630], [1060, 560]])], tone: "high", soft: 10 },
      { kind: "fill", rings: [ellipse(1090, 622, 46, 32, 24)], tone: "rock", edge: "ink", edgeWidth: 2 },
      { kind: "light", at: [1090, 622], r: 70, tone: "fire", alpha: 0.8 },
      { kind: "fill", rings: [ellipse(1090, 622, 22, 14, 20)], tone: "fire" },
      { kind: "scatter", area: market, what: "tree", step: 34, seed: 4, size: 11, gaps: [ellipse(800, 800, 96, 66), ellipse(930, 760, 40, 200)] },
      { kind: "scatter", area: armory, what: "tree", step: 36, seed: 5, size: 11, gaps: [ellipse(560, 892, 76, 56)] },
      { kind: "scatter", area: training, what: "tree", step: 40, seed: 6, size: 11, gaps: [ellipse(520, 620, 118, 92)] },
      { kind: "scatter", area: palace, what: "pine", step: 38, seed: 7, size: 12, gaps: [ellipse(770, 556, 130, 84), ellipse(930, 600, 40, 200)] },
      { kind: "scatter", area: mighdall, what: "dune", step: 52, seed: 8, size: 20 },
      { kind: "scatter", area: healing, what: "pine", step: 30, seed: 9, size: 11 },
      { kind: "scatter", area: reformation, what: "pine", step: 34, seed: 10, size: 10 },
      { kind: "line", points: river, width: 11, tone: "water" },
      path([[770, 590], [800, 700], [800, 800], [800, 925]]),
      path([[800, 700], [660, 650], [520, 650]]),
      path([[800, 800], [690, 850], [560, 892]]),
      path([[770, 540], [860, 470], [962, 440]]),
      path([[800, 800], [940, 770], [1070, 700]]),
      // The arena, ring in ring.
      { kind: "fill", rings: [ellipse(520, 620, 92, 68)], tone: "marble", edge: "ink", edgeWidth: 2 },
      { kind: "circle", at: [520, 620], r: 52, tone: "sand", width: 10 },
      { kind: "fill", rings: [ellipse(520, 620, 46, 32)], tone: "sand", edge: "ink", edgeWidth: 1.5 },
      ...columns(770, 556, 118, 58),
      ...columns(962, 416, 78, 40),
      ...columns(560, 892, 66, 36),
      { kind: "scatter", area: ellipse(800, 800, 86, 54), what: "house", step: 22, seed: 11, size: 10 },
      { kind: "scatter", area: ellipse(800, 872, 70, 26), what: "house", step: 20, seed: 12, size: 9 },
      { kind: "line", points: [[764, 934], [760, 1000]], width: 9, tone: "deck" },
      { kind: "line", points: [[834, 934], [838, 1000]], width: 9, tone: "deck" },
      { kind: "circle", at: [1368, 1136], r: 17, tone: "night" },
      { kind: "circle", at: [1368, 1136], r: 22, tone: "fire", width: 3 },
      name("Bana-Mighdall", [1346, 326], 24, 0, 0.3),
      name("Isle of Healing", [200, 608], 18, 0, 0.5),
      name("Reformation Island", [342, 1276], 17, 0, 0.5),
      name("The sea, this week", [470, 1470], 34),
    ],
    alive: [{ kind: "pulse", at: [1090, 622], r: 40, tone: "fire" }],
  },
};

/** The same outline, a little smaller. Good enough for an inland edge. */
function inward(ring: Spot[], by: number): Spot[] {
  return ring.map(([x, y], i) => {
    const [[ax, ay], [bx, by2]] = [ring[(i + ring.length - 1) % ring.length], ring[(i + 1) % ring.length]];
    const [dx, dy] = [bx - ax, by2 - ay];
    const l = Math.hypot(dx, dy) || 1;
    return [Math.round(x - (dy / l) * by), Math.round(y + (dx / l) * by)];
  });
}
