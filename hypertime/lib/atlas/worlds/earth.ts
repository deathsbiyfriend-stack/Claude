import { coast, ellipse, soft, type Layer, type Tone } from "../drawing";
import type { WorldPlan } from "../plan";
import { project } from "../projection";
import type { Box, Geometry, Spot } from "../shapes";
import { coastlines } from "./coastlines";

// The real world, with the cities that are not on other maps put where the books put them: Gotham and Metropolis facing each
// other over Delaware Bay, Central City and Keystone with a river between them. Above it, everything that is further away than that.
const by = (lon: number, lat: number): Spot => project(lon, lat).map(Math.round) as Spot;
const around = (lon: number, lat: number, r: number): Geometry => ({ cx: by(lon, lat)[0], cy: by(lon, lat)[1], r });
const name = (text: string, at: Spot, size: number, turn = 0, from = 0): Layer => ({ kind: "name", text, at, size, turn, from, tone: "faint", wide: 0.3, serif: true });
const line = (spots: Spot[], tone: "water" | "street", width: number): Layer => ({ bare: true, kind: "line", points: soft(spots.map(([a, b]) => by(a, b)), 2, true), width, tone });
const peaks = (spots: Spot[], half: number, seed: number, step = 30, size = 13): Layer => {
  const way = spots.map(([a, b]) => by(a, b));
  return { bare: true, kind: "scatter", what: "peak", area: [...way.map(([x, y]): Spot => [x - half, y - half]), ...[...way].reverse().map(([x, y]): Spot => [x + half, y + half])], step, seed, size };
};
const corto = coast(ellipse(...by(-72, 16.5), 15, 10, 8), 141, 0.24);
const isles = [[0, 0, 15], [30, 16, 8], [-26, 14, 9], [12, 30, 6], [-14, -22, 5]].map(([x, y, r], i) => coast(ellipse(by(-60, 27)[0] + x, by(-60, 27)[1] + y, r, r * 0.8, 7), 142 + i, 0.24));
// Seen from here they are lights with a ring or a fire around them.
const sky = { newGenesis: [300, 108], apokolips: [560, 118], watchtower: [1130, 104], oa: [1700, 112] } satisfies Record<string, Spot>;
// The far south goes on behind the edge of the world, which is why it has no coast down there.
const south = (ring: Spot[]) => Math.min(...ring.map((p) => p[1])) > 1200;
const land = coastlines().flatMap((ring): Spot[][] => (!south(ring) ? [ring] : ring.length > 100 ? [[...ring.filter((p) => p[1] <= 1341), [1720, 1500], [280, 1500]]] : []));
// All of it is an oval in the dark, the way old atlases have it and the way it looks from a long way up.
const world = { at: [1000, 855] as Spot, rx: 1050, ry: 575 };
const oval = ellipse(...world.at, world.rx, world.ry, 180);
const ground: Box = { x: -60, y: 265, w: 2120, h: 1170 };

export const earth: WorldPlan = {
  key: "earth",
  name: "Earth",
  about: "Everybody who carries a phone leaves a light on somewhere.",
  parentKey: null,
  width: 2000,
  height: 1400,
  start: { at: [625, 635], across: 690 },
  // The whole oval with its air, and what hangs above it.
  frame: { x: -70, y: 30, w: 2140, h: 1440 },
  regions: [
    { slug: "gotham-city", name: "Gotham City", opens: "gotham", color: "#7d8db0", geometry: around(-73.8, 40.5, 12), about: "New Jersey, technically. Bring a coat." },
    { slug: "metropolis", name: "Metropolis", opens: "metropolis", color: "#5d9ce0", geometry: around(-76.6, 38.1, 12), about: "On the other side of the bay, where the sun comes up." },
    { slug: "bludhaven", name: "Blüdhaven", color: "#6a7fb5", geometry: around(-73.4, 37.2, 8), about: "Down the coast from Gotham, and it took that personally." },
    { slug: "happy-harbor", name: "Happy Harbor", color: "#5fb5b0", geometry: around(-70.9, 41.4, 10), about: "A quiet town with a mountain that hums at night, and a hall with very large doors." },
    { slug: "ivy-town", name: "Ivy Town", color: "#7fb58a", geometry: around(-72.6, 43.3, 9), about: "A small college town. Some of it is smaller than it looks." },
    { slug: "detroit", name: "Detroit", color: "#98a3b3", geometry: around(-83, 42.3, 12), about: "A bunker, a football field, and a League that started over here once." },
    { slug: "central-city", name: "Central City", color: "#d0605a", geometry: around(-91.6, 40.2, 13), about: "If you blinked, you missed him." },
    { slug: "keystone-city", name: "Keystone City", color: "#e0a04a", geometry: around(-96.6, 39.4, 12), about: "Over the river from Central City. It builds things, and it was fast first." },
    { slug: "smallville", name: "Smallville", color: "#d9c25a", geometry: around(-100.5, 37.2, 11), about: "Corn, a water tower, and a farmhouse that leaves the porch light on." },
    { slug: "louisiana", name: "Louisiana", color: "#7f9a74", geometry: around(-91.6, 30.6, 14), about: "Swamp, music, and a prison that is not on the tourist map." },
    { slug: "star-city", name: "Star City", color: "#5fae6a", geometry: around(-122, 46, 14), about: "Rain, redwoods, and arrows in places where nobody could have shot them." },
    { slug: "san-francisco", name: "San Francisco", color: "#e07a5a", geometry: around(-121.5, 38.8, 12), about: "Fog, hills, and a T on an island in the bay." },
    { slug: "coast-city", name: "Coast City", color: "#3fb878", geometry: around(-120.4, 35.2, 12), about: "Jets overhead and green lights at night. It was gone once. It came back." },
    { slug: "national-city", name: "National City", color: "#e06a9a", geometry: around(-116.6, 32.2, 12), about: "Sunshine all year, with somebody in it." },
    { slug: "arctic", name: "The Arctic", opens: "fortress", color: "#9fd0ea", geometry: around(-95, 81, 36), about: "Ice, wind, and a door with a keyhole the size of a car." },
    { slug: "corto-maltese", name: "Corto Maltese", color: "#c98a4a", geometry: around(-72, 16.5, 20), about: "An island with a new president every other spring." },
    { slug: "themyscira", name: "Themyscira", opens: "themyscira", color: "#d9b25a", geometry: around(-60, 27, 34), about: "It was here this morning." },
    { slug: "atlantis", name: "Atlantis", opens: "atlantis", color: "#3fb8c9", geometry: around(-38, 36, 50), about: "Straight down, and keep going." },
    { slug: "markovia", name: "Markovia", color: "#a59ad0", geometry: around(20, 47.5, 20), about: "A small kingdom with a large castle and an even larger debt to a few heroes." },
    { slug: "bialya", name: "Bialya", color: "#b5705c", geometry: around(17, 26.5, 26), about: "The queen is charming. That is the problem." },
    { slug: "kahndaq", name: "Kahndaq", color: "#e0b040", geometry: around(34.5, 29.3, 22), about: "Five thousand years old, and under the same protection as in the beginning." },
    { slug: "gorilla-city", name: "Gorilla City", color: "#6f9a5a", geometry: around(23, 2, 24), about: "You can look for it all your life. They will have been watching you look." },
    { slug: "nanda-parbat", name: "Nanda Parbat", color: "#c0a0e0", geometry: around(84, 29.5, 24), about: "In the high mountains, where time has good manners and nobody grows old in a hurry." },
    { slug: "the-watchtower", name: "The Watchtower", opens: "watchtower", color: "#8fc8f0", geometry: { cx: sky.watchtower[0], cy: sky.watchtower[1], r: 46 }, about: "That star, there. The one that is moving." },
    { slug: "oa", name: "Oa", opens: "oa", color: "#3fe07a", geometry: { cx: sky.oa[0], cy: sky.oa[1], r: 54 }, about: "Sector 0. Not to scale." },
    { slug: "new-genesis", name: "New Genesis", opens: "new-genesis", color: "#f0c84a", geometry: { cx: sky.newGenesis[0], cy: sky.newGenesis[1], r: 52 }, about: "Not far, if somebody opens the door for you." },
    { slug: "apokolips", name: "Apokolips", opens: "apokolips", color: "#d0402f", geometry: { cx: sky.apokolips[0], cy: sky.apokolips[1], r: 54 }, about: "Next door to New Genesis. Try the other door." },
    { slug: "london", name: "London", color: "#a58a8f", geometry: around(-0.1, 51.5, 14), about: "Rain, cigarettes, and something under the streets that knows your name." },
    { slug: "salem", name: "Salem", color: "#d0b45a", geometry: around(-69.2, 43.6, 9), about: "There is a tower here without a door. Most days there is no tower either." },
  ],
  pins: [
    { slug: "wayne-manor-from-above", name: "Wayne Manor", region: "gotham-city", at: [by(-73.8, 40.5)[0] - 6, by(-73.8, 40.5)[1] - 9], icon: "manor", about: "The one with the long driveway." },
    { slug: "the-daily-planet-from-above", name: "The Daily Planet", region: "metropolis", at: [by(-76.6, 38.1)[0] + 4, by(-76.6, 38.1)[1] + 3], icon: "globe", about: "You can see the globe from the bay." },
    { slug: "the-hall-of-justice", name: "The Hall of Justice", region: "happy-harbor", at: by(-70.9, 41.4), icon: "hall", about: "Open to visitors, except when it is not." },
    { slug: "the-fortress-of-solitude", name: "The Fortress of Solitude", region: "arctic", at: [by(-95, 81)[0] + 8, by(-95, 81)[1] - 4], icon: "crystal", about: "Please use the key." },
    { slug: "titans-tower", name: "Titans Tower", region: "san-francisco", at: by(-121.5, 38.8), icon: "titans", about: "Somebody left the music on." },
    { slug: "belle-reve", name: "Belle Reve", region: "louisiana", at: by(-91.6, 30.6), icon: "prison", about: "Ten years off your sentence. Ask about the small print." },
    { slug: "iron-heights", name: "Iron Heights", region: "keystone-city", at: by(-96.6, 39.4), icon: "prison", about: "Built for people who do not stay put." },
    { slug: "the-bunker", name: "The Bunker", region: "detroit", at: by(-83, 42.3), icon: "warehouse", about: "Old League property. Somebody still pays the electricity." },
    { slug: "the-watchtower-in-orbit", name: "The Watchtower", region: "the-watchtower", at: sky.watchtower, icon: "satellite", about: "Twenty-two thousand miles, straight up." },
    { slug: "the-tower-of-fate", name: "The Tower of Fate", region: "salem", at: by(-69.2, 43.6), icon: "key", about: "If you can see the way in, you were expected." },
    { slug: "the-hall-of-doom", name: "The Hall of Doom", region: "louisiana", at: [by(-91.6, 30.6)[0] + 9, by(-91.6, 30.6)[1] + 8], icon: "fortress", about: "It rises out of the swamp when they have something to discuss." },
  ],
  art: {
    ground: "space",
    layers: [
      { kind: "fill", rings: [oval], tone: "water" },
      { kind: "picture", src: "/art/atlas/earth-sea.webp", at: ground, inside: [oval] },
      { kind: "fill", rings: land, tone: "land", shore: true, edge: "ink", edgeWidth: 1.5 },
      { kind: "picture", src: "/art/atlas/earth-land.webp", at: ground, inside: land },
      ...([
        ["sand", 0.5, [[-12, 29], [8, 32], [30, 30], [35, 20], [20, 16], [-12, 18]]],
        ["sand", 0.5, [[40, 31], [55, 25], [54, 18], [44, 16]]],
        ["sand", 0.45, [[120, -21], [140, -21], [141, -29], [122, -30]]],
        ["sand", 0.4, [[-116, 37], [-107, 36], [-104, 29], [-112, 31]]],
        ["sand", 0.35, [[60, 43], [78, 43], [105, 44], [104, 39], [80, 38], [60, 39]]],
        ["wood", 0.5, [[-75, 4], [-55, 4], [-47, -6], [-62, -14], [-75, -9]]],
        ["wood", 0.5, [[9, 6], [29, 5], [29, -7], [13, -7]]],
        ["wood", 0.35, [[-128, 60], [-95, 60], [-72, 53], [-85, 49], [-120, 52]]],
        ["wood", 0.35, [[30, 64], [130, 66], [135, 55], [60, 56], [30, 57]]],
        ["wood", 0.35, [[98, 24], [108, 22], [107, 12], [99, 14]]],
        ["snow", 0.55, [[-50, 80], [-30, 80], [-28, 70], [-45, 63], [-54, 70]]],
        ["snow", 0.5, [[-60, -76], [60, -74], [150, -74], [150, -84], [-60, -84]]],
      ] as [Tone, number, Spot[]][]).map(([tone, alpha, spots]): Layer => ({ kind: "fill", rings: [soft(spots.map(([a, b]) => by(a, b)), 2)], tone, alpha, soft: 16, bare: true })),
      peaks([[-122, 52], [-114, 47], [-108, 41], [-105, 36]], 13, 1),
      peaks([[-131, 60], [-122, 53]], 12, 2),
      peaks([[-77, 4], [-79, -5], [-72, -15], [-69, -25], [-71, -38], [-73, -48]], 7, 3, 24, 12),
      peaks([[6, 45], [14, 47]], 8, 4, 22, 10),
      peaks([[72, 35], [80, 31], [88, 28], [96, 29]], 12, 5, 27, 14),
      peaks([[80, 42], [92, 47], [104, 50]], 10, 6, 32, 12),
      peaks([[58, 66], [60, 56]], 7, 7, 26, 10),
      peaks([[36, 12], [38, 6], [35, -4], [30, -18]], 9, 8, 32, 11),
      { bare: true, kind: "scatter", what: "dune", area: [by(-10, 28), by(30, 29), by(32, 18), by(-14, 17)], step: 34, seed: 9, size: 11 },
      { bare: true, kind: "scatter", what: "dune", area: [by(42, 30), by(56, 23), by(50, 17), by(42, 20)], step: 32, seed: 10, size: 10 },
      { bare: true, kind: "scatter", what: "dune", area: [by(118, -20), by(140, -20), by(140, -30), by(120, -29)], step: 34, seed: 11, size: 11 },
      { bare: true, kind: "scatter", what: "tree", area: [by(-72, 2), by(-52, 2), by(-46, -10), by(-64, -14), by(-74, -6)], step: 19, seed: 12, size: 7 },
      { bare: true, kind: "scatter", what: "tree", area: [by(10, 5), by(30, 4), by(28, -8), by(14, -8)], step: 19, seed: 13, size: 7 },
      { bare: true, kind: "scatter", what: "pine", area: [by(-125, 62), by(-95, 58), by(-78, 52), by(-100, 52), by(-120, 55)], step: 26, seed: 14, size: 8 },
      { bare: true, kind: "scatter", what: "pine", area: [by(30, 63), by(130, 65), by(130, 56), by(60, 58), by(30, 57)], step: 30, seed: 15, size: 8 },
      { bare: true, kind: "scatter", what: "pine", area: [by(-84, 36), by(-78, 41), by(-74, 45), by(-80, 41), by(-86, 35)], step: 15, seed: 16, size: 6 },
      line([[-95.5, 47], [-91, 43], [-90, 38], [-90, 33], [-90, 29.5]], "water", 2.6),
      line([[-111, 47], [-101, 46], [-96.6, 42], [-94.3, 39.3], [-90.5, 38.7]], "water", 2.4),
      line([[31.5, 2], [32, 15], [31, 24], [31, 31]], "water", 2.2),
      line([[-73, -4], [-60, -3], [-50, 0]], "water", 2.6),
      { kind: "fill", rings: [ellipse(...by(-87, 44), 5, 12, 20), ellipse(...by(-82.3, 45), 10, 6, 20), ellipse(...by(-87.5, 47.7), 13, 5, 20), ellipse(...by(-81, 42.1), 10, 3, 18), ellipse(...by(-77.8, 43.6), 8, 3, 18)], tone: "water", edge: "ink", edgeWidth: 1, bare: true },
      { kind: "fill", rings: [corto, ...isles], tone: "sand", shore: true, edge: "ink", edgeWidth: 1.5 },
      // What lies under the Atlantic shows through a little.
      { kind: "light", at: by(-38, 36), r: 84, tone: "glow", alpha: 0.5 },
      { kind: "circle", at: by(-38, 36), r: 38, tone: "glow", width: 2, dash: [5, 7] },
      { kind: "circle", at: by(-38, 36), r: 22, tone: "glow", width: 2 },
      ...[-15, 0, 15].map((d): Layer => ({ kind: "circle", at: [by(-38, 36)[0] + d, by(-38, 36)[1] + Math.abs(d) * 0.3], r: 6, tone: "glow", width: 2 })),
      // What is behind the edge, and the air along it.
      { kind: "fill", rings: [[[-5000, -4000], [7000, -4000], [7000, 6000], [-5000, 6000]], [...oval].reverse()], tone: "void" },
      // A little colour far out in the dark, and the stars.
      { kind: "light", at: [1750, -420], r: 900, tone: "panel", alpha: 0.34 },
      { kind: "light", at: [-250, 60], r: 760, tone: "tunnel", alpha: 0.14 },
      { kind: "light", at: [250, 2050], r: 900, tone: "panel", alpha: 0.3 },
      { kind: "light", at: [2150, 1900], r: 700, tone: "coral", alpha: 0.1 },
      { kind: "stars", seed: 4, count: 420, gaps: [{ at: world.at, r: world.rx, ry: world.ry }] },
      { kind: "globe", at: world.at, r: world.rx, ry: world.ry, tone: "glow", air: 0.045 },
      { kind: "fill", rings: [ellipse(...sky.oa, 36, 36)], tone: "wood" },
      { kind: "globe", at: sky.oa, r: 36, tone: "glow", air: 0.9 },
      { kind: "circle", at: sky.oa, r: 12, tone: "glow", width: 4 },
      ...[-1, 1].map((s): Layer => ({ kind: "line", points: [[sky.oa[0] - 14, sky.oa[1] + s * 17], [sky.oa[0] + 14, sky.oa[1] + s * 17]], width: 4, tone: "glow" })),
      { kind: "fill", rings: [ellipse(...sky.newGenesis, 36, 36)], tone: "sand" },
      ...[[-10, -14, 20, 8], [9, 2, 17, 7], [-6, 17, 19, 7]].map(([x, y, rx, ry]): Layer => ({ kind: "fill", rings: [ellipse(sky.newGenesis[0] + x, sky.newGenesis[1] + y, rx, ry, 24)], tone: "wood", alpha: 0.75, soft: 4 })),
      { kind: "globe", at: sky.newGenesis, r: 36, tone: "gold", air: 0.8 },
      { kind: "line", points: ellipse(sky.newGenesis[0], sky.newGenesis[1], 58, 15, 40, -195, 15), width: 4, tone: "gold" },
      { kind: "fill", rings: [ellipse(...sky.apokolips, 38, 38)], tone: "night" },
      ...[[-12, -8, 9], [13, 4, 7], [-4, 17, 6], [10, -19, 4]].map(([x, y, r]): Layer => ({ kind: "fill", rings: [ellipse(sky.apokolips[0] + x, sky.apokolips[1] + y, r, r, 18)], tone: "fire", soft: 3 })),
      { kind: "globe", at: sky.apokolips, r: 38, tone: "fire", air: 0.9 },
      { kind: "light", at: sky.watchtower, r: 80, tone: "glow", alpha: 0.35 },
      { kind: "line", points: [[sky.watchtower[0] - 38, sky.watchtower[1]], [sky.watchtower[0] + 38, sky.watchtower[1]]], width: 3, tone: "white" },
      ...[-1, 1].map((s): Layer => ({ kind: "fill", rings: [[[sky.watchtower[0] + s * 20, 88], [sky.watchtower[0] + s * 40, 88], [sky.watchtower[0] + s * 40, 120], [sky.watchtower[0] + s * 20, 120]]], tone: "panel", edge: "white", edgeWidth: 1.5 })),
      { kind: "fill", rings: [ellipse(...sky.watchtower, 12, 12, 24)], tone: "hull", edge: "gold", edgeWidth: 3 },
      name("North Atlantic", [880, 806], 17, -12),
      name("South Atlantic", by(-12, -28), 21, -12),
      name("Pacific Ocean", by(-146, 4), 22),
      name("Indian Ocean", by(79, -22), 22),
      name("Arctic Ocean", [1230, 372], 17, 4),
      name("Delaware Bay", [by(-75.1, 39)[0] + 11, by(-75.1, 39)[1] - 4], 2.6, -50, 4),
    ],
    alive: [{ kind: "orbit", at: world.at, rx: world.rx + 75, ry: world.ry + 62, seconds: 200, r: 4, tone: "white" }, { kind: "pulse", at: by(-38, 36), r: 36, tone: "glow" }],
  },
};
