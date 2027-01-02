import { beyond, box, coast, divide, ellipse, lighter, soft, type Layer } from "../drawing";
import type { WorldPlan } from "../plan";
import type { Spot } from "../shapes";

// A long island between two rivers, its poor end upstream and its banks downstream, and boroughs on either shore: laid out after
// the plan of Greater Metropolis from 1999 and the plan of New Troy. Every line here is our own.
const at = ([x, y]: Spot): Spot => [x * 2, (y - 60) * 2];
const ring = (points: Spot[], seed: number, rough = 0.08) => coast(points.map(at), seed, rough);
const newTroy = ring([[180, 415], [210, 388], [245, 358], [290, 348], [335, 358], [362, 385], [371, 405], [384, 396], [380, 372], [374, 356], [402, 372], [432, 367], [462, 339], [502, 325], [560, 322], [610, 318], [650, 313], [690, 322], [717, 350], [750, 392], [725, 410], [690, 425], [650, 445], [600, 460], [550, 465], [510, 480], [480, 500], [440, 515], [400, 522], [360, 515], [320, 495], [290, 480], [262, 470], [225, 445], [195, 432]], 31, 0.05);
const bakerline = ring([[203, 234], [225, 211], [246, 226], [290, 235], [325, 245], [360, 228], [400, 232], [440, 212], [470, 208], [500, 195], [530, 210], [560, 220], [600, 212], [630, 222], [660, 210], [700, 212], [735, 181], [750, 184], [755, 240], [748, 262], [700, 262], [650, 265], [600, 270], [550, 278], [500, 276], [470, 280], [430, 290], [380, 300], [340, 296], [300, 300], [265, 300], [240, 275]], 32, 0.05);
const aTown = ring([[764, 188], [800, 196], [850, 200], [905, 212], [940, 213], [946, 245], [965, 264], [900, 268], [860, 275], [820, 268], [796, 240], [785, 206]], 33, 0.06);
const heights = ring([[14, 372], [20, 330], [60, 290], [110, 270], [160, 266], [190, 240], [214, 256], [230, 280], [224, 300], [195, 315], [170, 350], [130, 375], [105, 385], [90, 383], [89, 411], [36, 412]], 34, 0.05);
const north = ring([[-20, 20], [1010, 20], [1005, 120], [985, 200], [965, 264], [900, 268], [860, 275], [820, 268], [796, 240], [785, 206], [768, 176], [752, 164], [752, 184], [755, 240], [748, 262], [700, 262], [650, 265], [600, 270], [550, 278], [500, 276], [470, 280], [430, 290], [380, 300], [340, 296], [300, 300], [265, 300], [240, 275], [203, 232], [170, 200], [128, 166], [96, 120], [84, 124], [118, 176], [156, 212], [192, 242], [214, 256], [230, 280], [224, 300], [195, 315], [170, 350], [130, 375], [105, 385], [90, 383], [89, 411], [-20, 414]], 35, 0.04);
const south = ring([[-20, 470], [65, 478], [100, 480], [145, 485], [170, 510], [205, 545], [250, 550], [300, 565], [340, 580], [380, 575], [420, 582], [450, 594], [490, 592], [495, 560], [510, 525], [560, 515], [600, 500], [680, 497], [740, 500], [780, 510], [820, 535], [865, 565], [876, 600], [868, 660], [880, 780], [-20, 780]], 36, 0.05);
const martins = ring([[815, 355], [850, 335], [895, 330], [945, 335], [958, 350], [950, 380], [900, 392], [855, 385], [830, 370]], 37, 0.08);
const hells = ring([[842, 475], [890, 481], [950, 490], [985, 472], [980, 520], [960, 545], [905, 550], [885, 535], [860, 505]], 38, 0.08);
const stryker = ring([[438, 558], [460, 546], [476, 550], [475, 568], [450, 572]], 39, 0.14);

/** New Troy, cut the way the old plan cuts it: the slum upstream, the quays along Hob's River, the money downstream. */
const cut = (area: Spot[], a: Spot, b: Spot) => {
  const [[ax, ay], [bx, by]] = [at(a), at(b)];
  const side = ([x, y]: Spot) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
  return area.flatMap((p, i): Spot[] => {
    const q = area[(i + 1) % area.length];
    const [dp, dq] = [side(p), side(q)];
    const x: Spot = [Math.round(p[0] + ((q[0] - p[0]) * dp) / (dp - dq)), Math.round(p[1] + ((q[1] - p[1]) * dp) / (dp - dq))];
    return dp >= 0 ? (dq >= 0 ? [p] : [p, x]) : dq >= 0 ? [x] : [];
  });
};
const slum = cut(newTroy, [338, 356], [268, 472]);
const east = cut(newTroy, [268, 472], [338, 356]);
const finance = cut(east, [622, 470], [600, 316]);
const middle = cut(east, [600, 316], [622, 470]);
const docks = cut(middle, [610, 388], [300, 412]);
const heart = cut(middle, [300, 412], [610, 388]);

const centennial = soft([[930, 850], [1040, 838], [1050, 900], [940, 912]].map((p) => p as Spot), 1);
const metroPark = soft([[640, 802], [730, 806], [726, 866], [646, 860]] as Spot[], 1);
const hobsPark = ellipse(1462, 664, 34, 26);
const plaza = ellipse(1140, 800, 34, 26);
const campus = soft([[790, 372], [880, 356], [890, 420], [800, 436]] as Spot[], 1);
const bridge = (from: Spot, to: Spot, width = 10): Layer => ({ kind: "line", points: [at(from), at(to)], width, tone: "bridge", casing: "ink" });
const tunnel = (from: Spot, to: Spot): Layer => ({ kind: "line", points: [at(from), at(to)], width: 6, tone: "tunnel", dash: [14, 11] });
const name = (text: string, spot: Spot, size: number, turn = 0, from = 0): Layer => ({ kind: "name", text, at: at(spot), size, turn, from, tone: "faint", wide: 0.14 });
const avenue = (points: Spot[]): Layer => ({ kind: "line", points: soft(points.map(at), 2, true), width: 8, tone: "avenue" });
const [queenWest, queenMid, queenEast] = divide(beyond(south, 2000, 1400, 460, 70), [at([150, 580]), at([390, 640]), at([690, 590])]);

export const metropolis: WorldPlan = {
  key: "metropolis",
  name: "Metropolis",
  about: "An island between two rivers, and every window on it catches the sun. People here look up more than people do elsewhere.",
  parentKey: "earth",
  width: 2000,
  height: 1400,
  start: { at: [1000, 720], across: 1150 },
  loose: [1600, 640],
  regions: [
    { slug: "new-troy", name: "New Troy", color: "#5d9ce0", geometry: { points: lighter(heart) }, about: "The heart of the island. If it made the front page, it happened within ten blocks of here." },
    { slug: "bakerline", name: "Bakerline", color: "#7fb58a", geometry: { points: lighter(bakerline) }, about: "North over the river: brick houses, front steps, and students arguing outside the cafés." },
    { slug: "a-town", name: "A-Town", color: "#b58ad0", geometry: { points: lighter(aTown) }, about: "Where the newcomers live, the ones from very far away. Ask before you touch the food stalls." },
    { slug: "financial-district", name: "Financial District", color: "#d9b25a", geometry: { points: lighter(finance) }, about: "The eastern end, all glass. One tower makes sure that it is always the tallest." },
    { slug: "the-waterfront", name: "The Waterfront", color: "#4fb0b5", geometry: { points: lighter(docks) }, about: "The quays along Hob’s River, cranes and fish and night shifts." },
    { slug: "suicide-slum", name: "Suicide Slum", color: "#b3705c", geometry: { points: lighter(slum) }, about: "The end of the island that the postcards leave out. It looks after its own." },
    { slug: "the-heights", name: "The Heights", color: "#9fb36a", geometry: { points: lighter(heights) }, about: "Big gardens, high hedges, and the whole skyline for a view." },
  ],
  pins: [
    { slug: "the-daily-planet", name: "The Daily Planet", region: "new-troy", at: [1140, 800], icon: "globe", about: "A globe on the roof, and a newsroom that never quite empties." },
    { slug: "metropolis-city-hall", name: "Metropolis City Hall", region: "new-troy", at: [1050, 800], icon: "hall", about: "A copper dome and a very long queue." },
    { slug: "star-labs", name: "S.T.A.R. Labs", region: "new-troy", at: [800, 920], icon: "lab", about: "Please do not press anything." },
    { slug: "centennial-park", name: "Centennial Park", region: "new-troy", at: [990, 874], icon: "park", about: "There is a statue in the middle. Somebody always leaves flowers." },
    { slug: "lexcorp-tower", name: "LexCorp Tower", region: "financial-district", at: [1380, 640], icon: "tower", about: "The top floor has one office and no stairs marked on the plan." },
    { slug: "supercorp-tower", name: "Supercorp Tower", region: "financial-district", at: [1290, 716], icon: "tower", about: "New name over the door, same view from the top." },
    { slug: "metropolis-university", name: "Metropolis University", region: "bakerline", at: [840, 396], icon: "school", about: "Founded before the bridges were." },
    { slug: "the-waterfront-docks", name: "The Waterfront Docks", region: "the-waterfront", at: [1040, 560], icon: "docks", about: "Pier six is haunted or a front for something. Opinions differ." },
    { slug: "strykers-island", name: "Stryker’s Island", region: null, at: [916, 998], icon: "prison", about: "A prison built for people who can walk through walls." },
  ],
  art: {
    ground: "sea",
    haze: true,
    layers: [
      { kind: "fill", rings: [beyond(north, 2000, 1400), beyond(south, 2000, 1400, 900, 70)], tone: "mainland", shore: true, edge: "ink" },
      { kind: "scatter", area: beyond(north, 2000, 1400, 700), what: "tree", step: 40, seed: 3, size: 10, gaps: [bakerline, aTown, heights] },
      { kind: "city", area: queenWest, angle: 8, block: [64, 40], seed: 51, tall: 0.1, tone: "mainland" },
      { kind: "city", area: queenMid, angle: -6, block: [60, 38], seed: 52, tall: 0.15, tone: "mainland" },
      { kind: "city", area: queenEast, angle: 3, block: [58, 36], seed: 53, tall: 0.2, tone: "mainland" },
      { kind: "fill", rings: [bakerline, aTown, heights], tone: "urban", edge: "ink", edgeWidth: 2 },
      { kind: "city", area: bakerline, angle: -4, block: [56, 32], seed: 41, tall: 0.2, gaps: [campus] },
      { kind: "fill", rings: [campus], tone: "park" },
      { kind: "scatter", area: campus, what: "tree", step: 20, seed: 4, size: 8, gaps: [ellipse(840, 396, 26, 18)] },
      { kind: "city", area: aTown, angle: 32, block: [30, 22], seed: 42, tall: 0.3 },
      { kind: "city", area: heights, angle: 18, block: [84, 56], seed: 43, tall: 0.05 },
      { kind: "scatter", area: heights, what: "tree", step: 27, seed: 7, size: 9 },
      { kind: "fill", rings: [newTroy], tone: "urban", shore: true, edge: "ink", edgeWidth: 3 },
      { kind: "fill", rings: [martins, hells, stryker], tone: "urban", shore: true, edge: "ink", edgeWidth: 2 },
      { kind: "city", area: slum, angle: 34, block: [34, 22], seed: 44, tall: 0.2 },
      { kind: "city", area: heart, angle: -7, block: [52, 30], seed: 45, tall: 0.7, gaps: [centennial, metroPark, plaza] },
      { kind: "city", area: docks, angle: -7, block: [66, 34], seed: 46, tall: 0.25 },
      { kind: "city", area: finance, angle: 12, block: [50, 32], seed: 47, tall: 1, gaps: [hobsPark] },
      { kind: "city", area: martins, angle: 10, block: [44, 28], seed: 48, tall: 0.3 },
      { kind: "city", area: hells, angle: -14, block: [60, 36], seed: 49, tall: 0.1 },
      { kind: "fill", rings: [centennial, metroPark, hobsPark], tone: "park" },
      { kind: "scatter", area: centennial, what: "tree", step: 18, seed: 10, size: 8, gaps: [ellipse(990, 874, 20, 15)] },
      { kind: "scatter", area: metroPark, what: "tree", step: 18, seed: 12, size: 8 },
      { kind: "circle", at: [1140, 800], r: 26, tone: "gold", width: 3 },
      { kind: "fill", rings: [box(916, 998, 46, 26, -8)], tone: "building", edge: "ink", edgeWidth: 2 },
      // Piers on Hob's River, and the long one out to sea.
      ...([[960, 556], [1008, 532], [1060, 520], [1112, 520], [1164, 518]] as Spot[]).map(([x, y]): Layer => ({ kind: "fill", rings: [box(x, y - 14, 15, 52, -4)], tone: "deck", edge: "ink", edgeWidth: 1.5 })),
      avenue([[196, 424], [300, 440], [420, 470], [560, 425], [740, 392]]),
      avenue([[470, 340], [500, 410], [505, 480]]),
      avenue([[606, 318], [612, 392], [618, 454]]),
      bridge([150, 372], [200, 404]),
      bridge([184, 330], [238, 366]),
      bridge([222, 298], [264, 352], 8),
      bridge([300, 300], [302, 350]),
      bridge([322, 298], [326, 354], 8),
      bridge([675, 262], [664, 314]),
      bridge([215, 450], [180, 514]),
      bridge([352, 514], [344, 580]),
      bridge([484, 498], [510, 524], 8),
      bridge([682, 430], [702, 498]),
      bridge([720, 412], [758, 506]),
      bridge([820, 530], [858, 508]),
      bridge([876, 390], [882, 480]),
      tunnel([471, 280], [470, 336]),
      tunnel([866, 275], [870, 334]),
      tunnel([926, 390], [938, 488]),
      { kind: "line", points: [at([96, 118]), at([60, 60])], width: 12, tone: "water" },
      name("Hob’s River", [520, 300], 26, -1),
      name("West River", [420, 548], 24, 0, 0.3),
      name("Delaware Bay", [905, 430], 30),
      name("Park Ridge", [96, 322], 18, -18, 0.6),
      name("Queensland Park", [560, 590], 32),
      name("Newtown", [130, 535], 19, 8, 0.5),
      name("The Old City", [740, 570], 19, 3, 0.6),
      name("Hampstead", [620, 240], 18, 0, 0.6),
      name("Lafayette", [300, 268], 18, 0, 0.6),
      name("St. Martin’s Island", [888, 362], 15, 0, 0.5),
      name("Hell’s Gate", [915, 518], 17, 0, 0.5),
      name("Hob’s Bay", [404, 345], 15, 0, 0.9),
      name("Midtown", [460, 470], 20, -7, 0.7),
      name("Oaktown", [880, 232], 15, 0, 0.9),
    ],
  },
};
