import { beyond, coast, ellipse, soft, type Layer } from "../drawing";
import type { WorldPlan } from "../plan";
import type { Spot } from "../shapes";

// A mountain of ice with somebody's home grown into it. Down the shaft, through the hangar, and up towards the light.
const mountain = coast([[310, 420], [520, 240], [800, 170], [1090, 230], [1300, 420], [1400, 700], [1370, 1000], [1230, 1240], [1010, 1390], [800, 1440], [580, 1400], [360, 1250], [230, 1010], [210, 700]], 121, 0.16);
/** A hall the way crystal grows: straight edges, sharp corners, none of them square. */
const hall = (x: number, y: number, r: number, sides: number, turn: number, squash = 1): Spot[] => Array.from({ length: sides }, (_, i) => {
  const a = ((turn + (i * 360) / sides) * Math.PI) / 180;
  const far = r * (i % 2 ? 1.08 : 0.94);
  return [Math.round(x + Math.cos(a) * far), Math.round(y + Math.sin(a) * far * squash)];
});
const spire = hall(800, 790, 168, 8, 22);
const trophies = hall(446, 800, 168, 7, 10, 1.15);
const healing = hall(1150, 690, 138, 7, -14);
const gym = hall(1070, 1040, 142, 6, 12);
const deck = hall(800, 400, 168, 7, 90, 0.72);
const hangar = hall(740, 1210, 160, 6, 0, 0.8);
const halls = [spire, trophies, healing, gym, deck, hangar];
const corridor = (a: Spot, b: Spot): Layer[] => [{ kind: "line", points: [a, b], width: 56, tone: "ice", casing: "crystal" }, { kind: "line", points: [a, b], width: 3, tone: "glow", dash: [12, 14] }];
const shard = (x: number, y: number, h: number, lean: number): Layer => ({ kind: "fill", rings: [[[x - h * 0.14, y], [x + lean - h * 0.06, y - h * 0.86], [x + lean, y - h], [x + lean + h * 0.08, y - h * 0.8], [x + h * 0.16, y]]], tone: "crystal", edge: "white", edgeWidth: 2, alpha: 0.9 });
const name = (text: string, at: Spot, size: number, turn = 0, from = 0): Layer => ({ kind: "name", text, at, size, turn, from, tone: "faint", wide: 0.2 });

export const fortress: WorldPlan = {
  key: "fortress",
  name: "The Fortress of Solitude",
  about: "The quietest place on the planet, and the warmest thing in it is the welcome.",
  parentKey: "earth",
  width: 1600,
  height: 1600,
  start: { at: [800, 820], across: 1050 },
  loose: [600, 560],
  regions: [
    { slug: "the-hall-of-trophies", name: "The Hall of Trophies", color: "#d9b25a", geometry: { points: trophies }, about: "A bottle with a city in it. A flag from a world that is gone. A very large penny, on loan." },
    { slug: "the-super-gym", name: "The Super-Gym", color: "#d0705a", geometry: { points: gym }, about: "The weights are labelled in kilotons." },
    { slug: "the-central-command-spire", name: "The Central Command Spire", color: "#5fa8e8", geometry: { points: spire }, about: "Ask it anything. It answers in his father’s voice." },
    { slug: "the-healing-chamber", name: "The Healing Chamber", color: "#f0b84a", geometry: { points: healing }, about: "It is always noon in here." },
    { slug: "the-observation-deck-north", name: "The Observation Deck", color: "#9fd0ea", geometry: { points: deck }, about: "Ice to the edge of the world, and every sound on it, if you know how to listen." },
    { slug: "the-hangar", name: "The Hangar", color: "#8f9fb5", geometry: { points: hangar }, about: "Down the shaft and mind the robots." },
  ],
  pins: [
    { slug: "the-great-key", name: "The Great Key", region: "the-hangar", at: [610, 1352], icon: "key", about: "It lies in the open. Anybody who can lift it may come in." },
    { slug: "the-bottle-city", name: "The Bottle City", region: "the-hall-of-trophies", at: [430, 770], icon: "bottle", about: "Be careful with the stopper." },
  ],
  art: {
    ground: "icefield",
    layers: [
      { kind: "fill", rings: [beyond([...coast([[-60, 1180], [240, 1260], [420, 1420], [700, 1500], [980, 1490], [1240, 1390], [1420, 1280], [1660, 1230]], 122, 0.1, 2, true), [1660, 1660], [-60, 1660]], 1600, 1600, 2600)], tone: "water", shore: true, edge: "ink" },
      { kind: "fill", rings: [[220, 1500, 50], [420, 1560, 36], [1380, 1450, 56], [1180, 1560, 40], [780, 1570, 28]].map(([x, y, r], i) => coast(ellipse(x, y, r, r * 0.6, 7), 130 + i, 0.24)), tone: "white", shore: true, edge: "ink", edgeWidth: 1.5 },
      { kind: "scatter", area: [[40, 60], [1560, 60], [1560, 1100], [1440, 1160], [1440, 420], [1090, 200], [800, 130], [500, 200], [200, 420], [170, 1100], [40, 1100]], what: "peak", step: 118, seed: 3, size: 42 },
      { kind: "fill", rings: [mountain], tone: "snow", edge: "ink", edgeWidth: 4 },
      { kind: "fill", rings: [soft(mountain.map(([x, y]): Spot => [800 + (x - 800) * 0.9, 820 + (y - 820) * 0.9]), 1)], tone: "ice", soft: 22 },
      { kind: "scatter", area: mountain, what: "crystal", step: 60, seed: 4, size: 20, gaps: halls.map((h) => soft(h, 1)) },
      ...corridor([800, 790], [446, 800]), ...corridor([800, 790], [1150, 690]), ...corridor([800, 790], [1070, 1040]), ...corridor([800, 790], [800, 400]), ...corridor([800, 790], [740, 1210]), ...corridor([740, 1210], [1070, 1040]),
      { kind: "line", points: [[740, 1210], [700, 1480]], width: 60, tone: "ice", casing: "crystal" },
      { kind: "line", points: [[740, 1210], [700, 1480]], width: 5, tone: "gold", dash: [22, 16] },
      { kind: "light", at: [800, 790], r: 330, tone: "glow", alpha: 0.6 },
      { kind: "fill", rings: halls, tone: "crystal", edge: "white", edgeWidth: 6 },
      { kind: "fill", rings: halls.map((h) => { const [mx, my] = [h.reduce((s, p) => s + p[0], 0) / h.length, h.reduce((s, p) => s + p[1], 0) / h.length]; return h.map(([x, y]): Spot => [Math.round(mx + (x - mx) * 0.84), Math.round(my + (y - my) * 0.84)]); }), tone: "deck", edge: "crystal", edgeWidth: 3 },
      { kind: "light", at: [1150, 690], r: 190, tone: "gold", alpha: 0.95 },
      { kind: "circle", at: [1150, 690], r: 44, tone: "gold", width: 10 },
      shard(752, 860, 150, -30), shard(846, 862, 160, 34), shard(776, 872, 210, -8), shard(824, 874, 240, 8), shard(800, 884, 130, 0),
      ...[[380, 840], [446, 872], [512, 840], [380, 730], [512, 730]].map(([x, y]): Layer => ({ kind: "circle", at: [x, y], r: 17, tone: "gold", width: 5 })),
      { kind: "fill", rings: [ellipse(430, 770, 15, 24, 20)], tone: "glow", edge: "white", edgeWidth: 3 },
      ...[[1030, 1040], [1110, 1040]].map(([x, y]): Layer => ({ kind: "circle", at: [x, y], r: 25, tone: "hull", width: 11 })),
      { kind: "line", points: [[1030, 1040], [1110, 1040]], width: 12, tone: "hull" },
      { kind: "circle", at: [740, 1210], r: 62, tone: "glow", width: 5, dash: [18, 12] },
      // The key, and how large it is.
      { kind: "line", points: [[560, 1362], [676, 1340]], width: 13, tone: "gold", casing: "ink" },
      { kind: "circle", at: [548, 1364], r: 17, tone: "gold", width: 9 },
      { kind: "fill", rings: [[[664, 1322], [700, 1335], [670, 1360]]], tone: "gold", edge: "ink", edgeWidth: 2 },
      name("The ice shelf", [1400, 180], 30),
      name("Arctic Ocean", [1060, 1550], 28),
      name("The shaft", [770, 1420], 16, 78, 0.5),
    ],
    alive: [{ kind: "pulse", at: [1150, 690], r: 60, tone: "gold" }, { kind: "pulse", at: [800, 790], r: 90, tone: "glow" }],
  },
};
