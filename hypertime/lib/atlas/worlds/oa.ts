import { box, coast, ellipse, lighter, slice, soft, type Layer } from "../drawing";
import type { WorldPlan } from "../plan";
import type { Spot } from "../shapes";

// One old planet with one city on it, built in rings around a single light. Three continents and an island look on.
const [cx, cy] = [900, 900];
const ray = (angle: number, r: number): Spot => [Math.round(cx + Math.cos((angle * Math.PI) / 180) * r), Math.round(cy + Math.sin((angle * Math.PI) / 180) * r)];
const viridian = coast([ray(168, 440), ray(190, 420), ray(215, 410), ray(240, 400), ray(262, 430), ray(268, 560), ray(262, 690), ray(240, 745), ray(215, 750), ray(190, 740), ray(172, 680), ray(160, 560)], 91, 0.13);
const amaranth = coast([ray(286, 430), ray(310, 410), ray(335, 405), ray(358, 430), ray(368, 540), ray(360, 690), ray(338, 750), ray(315, 745), ray(292, 720), ray(280, 580)], 92, 0.13);
const gaffron = coast([ray(24, 440), ray(45, 410), ray(70, 405), ray(95, 420), ray(112, 470), ray(114, 620), ray(98, 730), ray(70, 750), ray(44, 745), ray(24, 690), ray(16, 560)], 93, 0.13);
const sandron = coast(ellipse(...ray(140, 590), 104, 82, 9), 94, 0.17);
const plateau = coast(ellipse(cx, cy, 352, 352, 22), 95, 0.05);
const ward = (from: number, to: number) => slice(cx, cy, 128, 330, from, to, 14);
const name = (text: string, at: Spot, size: number, turn = 0, from = 0): Layer => ({ kind: "name", text, at, size, turn, from, tone: "faint", wide: 0.2 });
const spire = (angle: number, r: number, size: number): Layer[] => {
  const [x, y] = ray(angle, r);
  return [{ kind: "fill", rings: [box(x, y, size, size, angle + 45)], tone: "crystal", edge: "glow", edgeWidth: 2 }, { kind: "circle", at: [x, y], r: size * 0.2, tone: "glow" }];
};

export const oa: WorldPlan = {
  key: "oa",
  name: "Oa",
  about: "The middle of everything, if you believe the people who measured. There is no night here to speak of.",
  parentKey: "earth",
  width: 1800,
  height: 1800,
  start: { at: [900, 900], across: 1000 },
  loose: [1480, 1040],
  regions: [
    { slug: "the-central-battery", name: "The Central Battery", color: "#3fe07a", geometry: { cx, cy, r: 118 }, about: "Every ring there is drinks from this one light." },
    { slug: "the-guardians-citadel", name: "The Guardians’ Citadel", color: "#d9b94a", geometry: { points: lighter(ward(-132, -48), 40) }, about: "Small chairs, long silences, and decisions that reach every star." },
    { slug: "the-hall-of-lanterns", name: "The Hall of Lanterns", color: "#6fd69a", geometry: { points: lighter(ward(-44, 36), 40) }, about: "Seven thousand two hundred seats. Look for the empty ones first." },
    { slug: "the-ring-foundry", name: "The Ring Foundry", color: "#e0a04a", geometry: { points: lighter(ward(40, 134), 40) }, about: "Willpower goes in, jewellery comes out." },
    { slug: "the-sciencells", name: "The Sciencells", color: "#8f9fb0", geometry: { points: lighter(ward(138, 224), 40) }, about: "Walls of light, one prisoner each. Do not stand too close to the yellow ones." },
    { slug: "viridian", name: "Viridian", color: "#3f9f6a", geometry: { points: lighter(viridian) }, about: "The greenest of the three, and the oldest." },
    { slug: "amaranth", name: "Amaranth", color: "#b0608f", geometry: { points: lighter(amaranth) }, about: "Red grass to the horizon, and ruins nobody has claimed." },
    { slug: "gaffron", name: "Gaffron", color: "#b59a4f", geometry: { points: lighter(gaffron) }, about: "Gold sand and glass canyons. Recruits learn to fly here, mostly downwards." },
    { slug: "sandron-island", name: "Sandron Island", color: "#5fb5b0", geometry: { points: lighter(sandron) }, about: "Where Lanterns go to be off duty." },
  ],
  pins: [
    { slug: "the-battery", name: "The Central Battery", region: "the-central-battery", at: [cx, cy], icon: "lantern", about: "Charge your ring here. Say the words or do not. It knows." },
    { slug: "the-citadel", name: "The Guardians’ Citadel", region: "the-guardians-citadel", at: ray(-90, 235), icon: "palace", about: "You will be asked to wait." },
    { slug: "the-sciencell-block", name: "The Sciencells", region: "the-sciencells", at: ray(181, 235), icon: "prison", about: "Visiting hours are never." },
    { slug: "the-hall", name: "The Hall of Lanterns", region: "the-hall-of-lanterns", at: ray(-4, 235), icon: "hall", about: "The names of the fallen are on the walls, and they are kept lit." },
    { slug: "the-foundry", name: "The Ring Foundry", region: "the-ring-foundry", at: ray(87, 235), icon: "anvil", about: "One ring at a time." },
  ],
  art: {
    ground: "space",
    layers: [
      { kind: "stars", seed: 7, count: 420, gaps: [{ at: [cx, cy], r: 830 }] },
      { kind: "light", at: [cx, cy], r: 980, tone: "glow", alpha: 0.35 },
      { kind: "fill", rings: [ellipse(cx, cy, 812, 812, 96)], tone: "deep", edge: "glow", edgeWidth: 4 },
      { kind: "circle", at: [cx, cy], r: 770, tone: "shelf", width: 2, dash: [3, 18] },
      { kind: "fill", rings: [viridian], tone: "wood", shore: true, edge: "ink" },
      { kind: "fill", rings: [amaranth], tone: "coral", shore: true, edge: "ink" },
      { kind: "fill", rings: [gaffron], tone: "sand", shore: true, edge: "ink" },
      { kind: "fill", rings: [sandron], tone: "land", shore: true, edge: "ink" },
      { kind: "scatter", area: viridian, what: "pine", step: 36, seed: 3, size: 13 },
      { kind: "scatter", area: amaranth, what: "peak", step: 72, seed: 4, size: 25 },
      { kind: "scatter", area: amaranth, what: "crystal", step: 58, seed: 5, size: 11 },
      { kind: "scatter", area: gaffron, what: "dune", step: 54, seed: 6, size: 21 },
      { kind: "scatter", area: gaffron, what: "crystal", step: 96, seed: 8, size: 15 },
      { kind: "scatter", area: sandron, what: "tree", step: 30, seed: 9, size: 11 },
      { kind: "fill", rings: [plateau], tone: "urban", shore: true, edge: "gold", edgeWidth: 4 },
      ...[[-132, -48], [-44, 36], [40, 134], [138, 224]].map(([a, b], i): Layer => ({ kind: "city", area: ward(a, b), angle: a + 20, block: [34, 24], seed: 20 + i, tall: 0.7, gaps: [ellipse(...ray((a + b) / 2, 235), 46, 46)] })),
      ...[0, 1, 2, 3].map((i): Layer => ({ kind: "circle", at: [cx, cy], r: [330, 262, 196, 128][i], tone: "avenue", width: 7 })),
      ...[-134, -90, -46, -4, 38, 87, 136, 181].map((a): Layer => ({ kind: "line", points: [ray(a, 128), ray(a, 340)], width: 7, tone: "avenue" })),
      ...spire(-90, 235, 52), ...spire(-4, 235, 46), ...spire(87, 235, 46), ...spire(181, 235, 46),
      ...[-112, -68, 16, -24, 64, 110, 160, 202].flatMap((a) => spire(a, 292, 18)),
      // The lamp itself, as plain as it is on every ring.
      { kind: "light", at: [cx, cy], r: 210, tone: "glow", alpha: 0.9 },
      { kind: "fill", rings: [ellipse(cx, cy, 100, 100)], tone: "building", edge: "glow", edgeWidth: 6 },
      { kind: "circle", at: [cx, cy], r: 54, tone: "glow", width: 13 },
      { kind: "line", points: [[cx - 56, cy - 72], [cx + 56, cy - 72]], width: 13, tone: "glow" },
      { kind: "line", points: [[cx - 56, cy + 72], [cx + 56, cy + 72]], width: 13, tone: "glow" },
      name("Sector 0", [330, 1690], 40),
      { kind: "line", points: soft([ray(140, 352), ray(141, 430), ray(140, 510)], 1, true), width: 6, tone: "bridge" },
    ],
    alive: [{ kind: "pulse", at: [cx, cy], r: 120, tone: "glow" }, { kind: "orbit", at: [cx, cy], rx: 860, ry: 860, seconds: 90, r: 9, tone: "glow" }],
  },
};
