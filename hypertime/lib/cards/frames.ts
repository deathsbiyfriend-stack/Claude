import type { FrameKey } from "./catalog";

/**
 * The frames, drawn on a grid 100 wide and as tall as the picture. `outline` is both the edge that is
 * stroked and the shape the picture is cut to. `marks` go on top, and may reach outside it.
 */
type Tone = "accent" | "second" | "glow" | "paper" | "black" | "white" | "bronze" | "gold" | "pale";
export type Mark = { d: string; fill?: Tone; stroke?: Tone; width?: number; opacity?: number; at?: string; under?: boolean };
export type Frame = {
  /** Height on that grid. Left out by frames that take whatever shape the player picked. */
  tall?: number;
  outline: (h: number) => string;
  marks?: (h: number) => Mark[];
  /** How much of the space the picture itself may use, for frames that reach outside it. */
  scale?: number;
  /** How far it reaches above and below, so that nothing else ends up under it. */
  reach?: [above: number, below: number];
  /** Frames that are all marks have no line of their own. */
  bare?: boolean;
  /** Has a light travelling around it, over this much of the grid on every side. */
  lit?: number;
};

const n = (v: number) => Math.round(v * 100) / 100;
const times = <T>(count: number, make: (i: number) => T) => Array.from({ length: count }, (_, i) => make(i));
const rect = (x: number, y: number, w: number, h: number) => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;
const circle = (cx: number, cy: number, r: number) => `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;
const bevel = (x: number, y: number, w: number, h: number, c: number) => `M${n(x + c)} ${n(y)}h${n(w - 2 * c)}l${c} ${c}v${n(h - 2 * c)}l${-c} ${c}h${n(-(w - 2 * c))}l${-c} ${-c}v${n(-(h - 2 * c))}Z`;
const rounded = (h: number, r: number) => `M${r} 0H${100 - r}Q100 0 100 ${r}V${n(h - r)}Q100 ${h} ${100 - r} ${h}H${r}Q0 ${h} 0 ${n(h - r)}V${r}Q0 0 ${r} 0Z`;
const star = (points: number, far: number, near: number) =>
  `M${times(points * 2, (i) => {
    const reach = i % 2 === 0 ? far : near;
    const angle = (i / points) * Math.PI;
    return `${n(50 + reach * Math.sin(angle))} ${n(50 - reach * Math.cos(angle))}`;
  }).join("L")}Z`;
/** The same marks again on the other side. */
const mirrored = (marks: Mark[]): Mark[] => [...marks, ...marks.map((m) => ({ ...m, at: `translate(100 0) scale(-1 1) ${m.at ?? ""}`.trim() }))];

/** Always the same tear, because a random one would differ between the server and the browser. */
function tear(h: number) {
  let seed = 7;
  const jitter = (most: number) => (seed = (seed * 16807) % 2147483647) % 1000 / 1000 * most;
  const side = (from: [number, number], to: [number, number], inwards: [number, number]) =>
    times(14, (i) => {
      const depth = i === 0 ? 1 : 0.6 + jitter(3.6);
      return `${n(from[0] + ((to[0] - from[0]) * i) / 14 + inwards[0] * depth)} ${n(from[1] + ((to[1] - from[1]) * i) / 14 + inwards[1] * depth)}`;
    });
  return `M${[...side([0, 0], [100, 0], [0, 1]), ...side([100, 0], [100, h], [-1, 0]), ...side([100, h], [0, h], [0, -1]), ...side([0, h], [0, 0], [1, 0])].join("L")}Z`;
}

const LEAF = "M0 0Q5.5-4.4 14 0Q5.5 4.4 0 0Z";
const leaves: Mark[] = mirrored(times(9, (i) => {
  const angle = 98 + i * 15;
  const [x, y] = [50 + 53 * Math.cos((angle * Math.PI) / 180), 50 + 53 * Math.sin((angle * Math.PI) / 180)];
  return { d: LEAF, fill: i % 2 ? "second" : "accent", at: `translate(${n(x)} ${n(y)}) rotate(${angle + 62}) scale(${n(1.05 - i * 0.035)})` };
}));

const feathers: Mark[] = mirrored(times(7, (i) => ({ d: "M0 0C-9-5-26-8-40-3C-28 3-10 6 0 4Z", fill: i % 2 ? "second" : "accent", under: true, at: `translate(${n(8 + i * 1.4)} ${n(30 + i * 7.5)}) rotate(${n(38 - i * 13)}) scale(${n(1.02 - i * 0.075)})` })));

const key = (y: number, flip: boolean): Mark[] => [
  { d: rect(-3, y, 106, 11), fill: "second" },
  { d: times(10, (i) => `M${n(-1 + i * 10.4)} ${flip ? y + 2.4 : y + 8.6}v${flip ? 6.2 : -6.2}h7.6v${flip ? -4 : 4}h-4.2v${flip ? 1.6 : -1.6}`).join(""), stroke: "accent", width: 1.5 },
];

const CORNER = "M-3 30C-4 12 4-4 30-3M2 24C2 13 9 5 22 2M-3 30c5 1 9-2 8-7s-7-4-6 0M30-3c1 5-2 9-7 8s-4-7 0-6M8 8c5-1 9 3 7 8M8 8c-1 5 3 9 8 7";
const corners = (h: number, d: string, mark: Omit<Mark, "d">): Mark[] => ["", "translate(100 0) scale(-1 1)", `translate(0 ${h}) scale(1 -1)`, `translate(100 ${h}) scale(-1 -1)`].map((at) => ({ ...mark, d, at }));

/** A rim of real gold: dark at the edges, bright in the middle. */
const goldRim = (d: string, width: number): Mark[] => [
  { d, stroke: "bronze", width },
  { d, stroke: "gold", width: n(width * 0.72) },
  { d, stroke: "pale", width: n(width * 0.2), opacity: 0.85 },
];

/** Confetti, always thrown the same way. It stays near the edge, so that nobody has any in their face. */
function confetti(h: number): Mark[] {
  let seed = 23;
  const next = (most: number) => ((seed = (seed * 16807) % 2147483647) % 1000) / 1000 * most;
  const tones: Tone[] = ["gold", "accent", "pale", "second", "white"];
  return times(44, (i) => {
    const along = (i / 44) * (200 + 2 * h) + next(5);
    const depth = next(15) - 7;
    const [x, y] = along < 100 ? [along, depth] : along < 100 + h ? [100 - depth, along - 100] : along < 200 + h ? [200 + h - along, h - depth] : [depth, 200 + 2 * h - along];
    return { d: i % 3 === 0 ? circle(0, 0, 1.5) : i % 3 === 1 ? rect(-2.1, -0.9, 4.2, 1.8) : "M-2 1.4L0-1.9L2 1.4Z", fill: tones[i % tones.length], at: `translate(${n(x)} ${n(y)}) rotate(${Math.round(next(180))})` };
  });
}

export const FRAMES: Record<FrameKey, Frame> = {
  patron: {
    reach: [4, 4],
    scale: 0.93,
    bare: true,
    outline: (h) => rounded(h, 5),
    marks: (h) => [
      ...goldRim(bevel(-2.4, -2.4, 104.8, h + 4.8, 7), 7.4),
      { d: bevel(-2.4, -2.4, 104.8, h + 4.8, 7), stroke: "accent", width: 1.7 },
      ...["", "translate(100 0) scale(-1 1)", `translate(0 ${h}) scale(1 -1)`, `translate(100 ${h}) scale(-1 -1)`].flatMap((at): Mark[] => [
        { d: "M-5 6L6-5L10-1L-1 10Z", fill: "bronze", at },
        { d: "M-3.2 6L6-3.2L8.2-1L-1 8.2Z", fill: "pale", at },
      ]),
    ],
  },
  guardian: {
    reach: [17, 5],
    scale: 0.9,
    bare: true,
    lit: 7,
    outline: (h) => rounded(h, 14),
    marks: (h) => [
      { d: "M50-15C71-15 83-11.5 83-7.5S71 0 50 0S17-3.5 17-7.5S29-15 50-15Z", stroke: "gold", width: 7, opacity: 0.28, under: true },
      ...goldRim("M50-15C71-15 83-11.5 83-7.5S71 0 50 0S17-3.5 17-7.5S29-15 50-15Z", 3.4).map((m) => ({ ...m, under: true })),
      ...goldRim(`M16-2H84Q102-2 102 16V${h - 16}Q102 ${h + 2} 84 ${h + 2}H16Q-2 ${h + 2} -2 ${h - 16}V16Q-2-2 16-2Z`, 5.6),
      { d: `M16 4H84Q96 4 96 16V${h - 16}Q96 ${h - 4} 84 ${h - 4}H16Q4 ${h - 4} 4 ${h - 16}V16Q4 4 16 4Z`, stroke: "pale", width: 0.8, opacity: 0.7 },
    ],
  },
  bash: { reach: [7, 7], scale: 0.9, bare: true, outline: (h) => rounded(h, 7), marks: (h) => [...goldRim(rounded(h, 7), 4.2), ...confetti(h)] },
  // The three that come out of a boss fight: claw marks, a blade over the top, and a crown of spikes.
  slayer: {
    reach: [6, 6],
    scale: 0.9,
    bare: true,
    outline: (h) => bevel(0, 0, 100, h, 9),
    marks: (h) => [
      { d: bevel(-1.6, -1.6, 103.2, h + 3.2, 10), stroke: "black", width: 5.4 },
      { d: bevel(-1.6, -1.6, 103.2, h + 3.2, 10), stroke: "bronze", width: 3.4 },
      { d: bevel(1.6, 1.6, 96.8, h - 3.2, 8), stroke: "accent", width: 1.1, opacity: 0.85 },
      // Three claws across two corners. Whatever did this is not doing it any more.
      ...["", `translate(100 ${h}) rotate(180)`].flatMap((at): Mark[] => [0, 8, 16].flatMap((x): Mark[] => [{ d: `M${70 + x} -6Q${83 + x * 0.7} ${4 + x * 0.3} ${106} ${30 - x * 1.4}Q${86 + x * 0.6} ${1 + x * 0.3} ${70 + x} -6Z`, fill: "black", at }, { d: `M${73 + x} -4.6Q${84 + x * 0.7} ${3.6 + x * 0.3} ${104} ${26 - x * 1.4}`, stroke: "accent", width: 1, at }])),
    ],
  },
  champion: {
    reach: [8, 6],
    scale: 0.88,
    bare: true,
    lit: 6,
    outline: (h) => rounded(h, 6),
    marks: (h) => [
      ...goldRim(rounded(h, 6), 5),
      { d: `M7 5H93V${h - 5}H7Z`, stroke: "accent", width: 0.9, opacity: 0.8 },
      // Two blades crossed behind the top edge, and a star where they meet.
      ...["", "translate(100 0) scale(-1 1)"].flatMap((at): Mark[] => [
        { d: "M17-3L76-9.4L83-8.2L77-6L18 1.4Z", fill: "bronze", at },
        { d: "M18-1.6L76-7.9L80-7.6L76-7L18.5 0Z", fill: "pale", at },
        { d: "M12.5-4.6L16.5-5.2L19 3.4L15 4Z", fill: "gold", at },
        { d: "M4 0.6L14-1.4L14.6 1.6L4.8 3.6Z", fill: "bronze", at },
      ]),
      { d: star(5, 8.4, 3.6), fill: "bronze", at: "translate(50 -4) translate(-50 -50)" },
      { d: star(5, 6.6, 2.8), fill: "gold", at: "translate(50 -4) translate(-50 -50)" },
    ],
  },
  lord: {
    reach: [15, 6],
    scale: 0.88,
    bare: true,
    lit: 7,
    outline: (h) => `M0 7L7 0H93L100 7V${h - 16}L86 ${h}H14L0 ${h - 16}Z`,
    marks: (h) => [
      // A crown nobody gave them.
      { d: "M14 0L10-9L22-4L29-13L37-5L50-16L63-5L71-13L78-4L90-9L86 0Z", fill: "black", under: true },
      { d: "M14 0L10-9L22-4L29-13L37-5L50-16L63-5L71-13L78-4L90-9L86 0", stroke: "gold", width: 1.5, under: true },
      { d: "M50-11L53-6.5L50-2L47-6.5Z", fill: "accent" },
      { d: `M0 7L7 0H93L100 7V${h - 16}L86 ${h}H14L0 ${h - 16}Z`, stroke: "black", width: 6 },
      { d: `M0 7L7 0H93L100 7V${h - 16}L86 ${h}H14L0 ${h - 16}Z`, stroke: "bronze", width: 4.2 },
      { d: `M0 7L7 0H93L100 7V${h - 16}L86 ${h}H14L0 ${h - 16}Z`, stroke: "gold", width: 1.4 },
      { d: `M4.4 9L9 4.4H91L95.6 9V${h - 18}L84 ${n(h - 4.6)}H16L4.4 ${h - 18}Z`, stroke: "accent", width: 0.9, opacity: 0.85 },
      ...["", "translate(100 0) scale(-1 1)"].map((at): Mark => ({ d: `M-1 ${h * 0.36}L-6 ${h * 0.4}L-1 ${h * 0.44}ZM-1 ${h * 0.5}L-7 ${h * 0.55}L-1 ${h * 0.6}ZM-1 ${h * 0.66}L-6 ${h * 0.7}L-1 ${h * 0.74}Z`, fill: "bronze", at })),
    ],
  },
  square: { outline: (h) => rect(0, 0, 100, h) },
  rounded: { outline: (h) => rounded(h, 11) },
  arch: { tall: 133, outline: (h) => `M0 ${h}V52C0 26 26 8 50 0C74 8 100 26 100 52V${h}Z`, marks: () => [{ d: "M6 54C7 32 29 14 50 7C71 14 93 32 94 54", stroke: "second", width: 1 }] },
  circle: { tall: 100, outline: () => circle(50, 50, 50) },
  diamond: { tall: 100, outline: () => "M50 0L100 50L50 100L0 50Z", marks: () => [{ d: "M50 7L93 50L50 93L7 50Z", stroke: "second", width: 1 }] },
  film: {
    outline: (h) => rect(0, 0, 100, h),
    marks: (h) => [
      { d: rect(-1, -1, 12, h + 2) + rect(89, -1, 12, h + 2), fill: "black" },
      { d: times(Math.floor(h / 11), (i) => rect(3, 4 + i * 11, 5, 6) + rect(92, 4 + i * 11, 5, 6)).join(""), fill: "accent" },
    ],
  },
  hex: { tall: 115.47, outline: () => "M50 0L100 28.87V86.6L50 115.47L0 86.6V28.87Z", marks: () => [{ d: "M50 6L95 32V83.5L50 109.5L5 83.5V32Z", stroke: "second", width: 1 }] },
  shield: { tall: 128, outline: () => "M0 10C20 11 38 7 50 0C62 7 80 11 100 10V66C100 96 74 116 50 128C26 116 0 96 0 66Z", marks: () => [{ d: "M6 16C24 16 40 13 50 7C60 13 76 16 94 16V66C94 91 72 109 50 120.5C28 109 6 91 6 66Z", stroke: "second", width: 1.4 }] },
  burst: { reach: [4, 4], tall: 100, bare: true, scale: 0.94, outline: () => star(16, 47, 38), marks: () => [{ d: star(16, 53, 43), fill: "accent", under: true }, { d: star(16, 47, 38), stroke: "black", width: 1.6 }] },
  hud: { reach: [4, 4],
    outline: (h) => bevel(5, 5, 90, h - 10, 6),
    marks: (h) => [
      ...corners(h, "M-2 20V-2H20", { stroke: "accent", width: 2.6 }),
      { d: `M50-4v8M50 ${h - 4}v8M-4 ${h / 2}h8M96 ${h / 2}h8`, stroke: "second", width: 1.6 },
      { d: times(5, (i) => `M${n(74 + i * 3)} ${n(h - 9)}v3`).join(""), stroke: "accent", width: 1.4 },
    ],
  },
  panel: {
    outline: (h) => bevel(0, 0, 100, h, 12),
    marks: (h) => [
      { d: bevel(4, 4, 92, h - 8, 10.5), stroke: "second", width: 2.4 },
      { d: circle(14, 11, 1.9) + circle(86, 11, 1.9) + circle(14, h - 11, 1.9) + circle(86, h - 11, 1.9), fill: "accent" },
    ],
  },
  ring: { reach: [8, 8],
    tall: 100,
    scale: 0.92,
    outline: () => circle(50, 50, 46),
    marks: () => [
      { d: circle(50, 50, 51), stroke: "accent", width: 3 },
      { d: circle(50, 50, 51), stroke: "white", width: 0.8, opacity: 0.7 },
      { d: "M24-7H76L70 4H30ZM24 107H76L70 96H30Z", fill: "accent" },
    ],
  },
  torn: { bare: true, outline: tear, marks: (h) => [{ d: tear(h), fill: "second", under: true, at: `rotate(-3 50 ${h / 2}) translate(1.5 2.5)` }, { d: tear(h), stroke: "white", width: 1.6, opacity: 0.85 }, { d: `M34-5l33 2-1 9-33-2Z`, fill: "accent", opacity: 0.9 }] },
  crystal: {
    tall: 128,
    outline: () => "M34 0L68 5L100 34L91 92L62 128L24 120L0 78L9 26Z",
    marks: () => [
      { d: "M34 0L48 26L9 26ZM68 5L48 26L100 34ZM91 92L70 100L62 128ZM0 78L22 94L24 120Z", fill: "white", opacity: 0.16 },
      { d: "M34 0L48 26L9 26M48 26L68 5M48 26L100 34M100 34L84 60L91 92L70 100L62 128M70 100L24 120L22 94L0 78L14 54L9 26", stroke: "white", width: 0.8, opacity: 0.55 },
    ],
  },
  ornate: { reach: [6, 6],
    outline: (h) => rect(0, 0, 100, h),
    scale: 0.95,
    marks: (h) => [...corners(h, CORNER, { stroke: "accent", width: 2 }), { d: rect(4, 4, 92, h - 8), stroke: "second", width: 0.9 }, { d: `M50-5l5 5-5 5-5-5ZM50 ${h - 5}l5 5-5 5-5-5Z`, fill: "accent" }],
  },
  laurel: { reach: [6, 10], tall: 100, scale: 0.86, outline: () => circle(50, 50, 47), marks: () => [...leaves, { d: "M50 101l3.5 3.5-3.5 3.5-3.5-3.5Z", fill: "accent" }] },
  temple: { reach: [18, 4], outline: (h) => rect(0, 0, 100, h), scale: 0.95, marks: (h) => [...key(-3, false), ...key(h - 8, true), { d: "M-6-4H106L50-17Z", fill: "accent", under: true }] },
  medal: { reach: [0, 14],
    outline: (h) => rounded(h, 6),
    marks: (h) => [
      { d: `M24 ${h - 12}H76V${h + 4}L50 ${h + 13}L24 ${h + 4}Z`, fill: "second" },
      { d: `M24 ${h - 12}H76V${h + 4}L50 ${h + 13}L24 ${h + 4}Z`, stroke: "accent", width: 1.6 },
      { d: times(3, (i) => `M34 ${n(h - 2.5 + i * 4.3 - 1)}L50 ${n(h - 8 + i * 4.3 - 1)}L66 ${n(h - 2.5 + i * 4.3 - 1)}`).join(""), stroke: "accent", width: 2 },
    ],
  },
  wings: { reach: [9, 0], tall: 128, scale: 0.7, outline: () => "M0 10C20 11 38 7 50 0C62 7 80 11 100 10V66C100 96 74 116 50 128C26 116 0 96 0 66Z", marks: () => [...feathers, { d: "M50-9l4.5 9L50 7l-4.5-7Z", fill: "accent" }] },
  halo: { reach: [19, 18],
    tall: 100,
    scale: 0.78,
    outline: () => circle(50, 50, 47),
    marks: () => [
      { d: times(36, (i) => { const a = (i * 10 * Math.PI) / 180, r = i % 3 === 0 ? 68 : 59, w = 0.028; const p = (t: number, d: number) => `${n(50 + d * Math.sin(t))} ${n(50 - d * Math.cos(t))}`; return `M${p(a - w, 51)}L${p(a, r)}L${p(a + w, 51)}Z`; }).join(""), fill: "accent", under: true },
      { d: circle(50, 50, 51), stroke: "second", width: 1 },
    ],
  },
  titan: { reach: [29, 11],
    tall: 118,
    scale: 0.8,
    outline: () => "M18 0H82L100 20V88L72 118H28L0 88V20Z",
    marks: () => [
      ...mirrored([{ d: "M20 2C6-3-4-14-6-28C2-18 12-14 28-13L34 2Z", fill: "accent", under: true }]),
      { d: "M21 5H79L95 23V86L70 113H30L5 86V23Z", stroke: "second", width: 1.8 },
      { d: "M42-1L50-15L58-1L50 6ZM41 117H59L50 129Z", fill: "accent" },
    ],
  },
  crest: { tall: 112, outline: () => "M20 0H80L100 26L50 112L0 26Z", marks: () => [{ d: "M23 6H77L92.5 26.5L50 100L7.5 26.5Z", stroke: "second", width: 2.2 }] },
  construct: { reach: [9, 9],
    tall: 100,
    scale: 0.88,
    outline: () => "M29 3H71L97 29V71L71 97H29L3 71V29Z",
    marks: () => [
      { d: "M27-3H73L103 27V73L73 103H27L-3 73V27Z", stroke: "glow", width: 1.6, opacity: 0.8 },
      { d: "M25-8H75L108 25V75L75 108H25L-8 75V25Z", stroke: "glow", width: 0.9, opacity: 0.45 },
      { d: "M29 3H71L97 29V71L71 97H29L3 71V29Z", stroke: "white", width: 0.8, opacity: 0.8 },
    ],
  },
  nightwatch: { tall: 122, outline: () => "M0 20L7 0L22 13H78L93 0L100 20V90Q88 87 81 99Q70 93 62 107Q54 104 50 122Q46 104 38 107Q30 93 19 99Q12 87 0 90Z", marks: () => [{ d: "M6 22L10 11L20 19H80L90 11L94 22V83", stroke: "second", width: 1.2 }, { d: "M6 22V83", stroke: "second", width: 1.2 }] },
};

export const SHAPES = { tall: { name: "Tall", h: 128 }, square: { name: "Square", h: 100 }, wide: { name: "Wide", h: 78 } } as const;
export type Shape = keyof typeof SHAPES;
/** How tall this frame is on its grid, given the shape the player asked for. */
export const heightOf = (frame: FrameKey, shape: Shape) => FRAMES[frame].tall ?? SHAPES[shape].h;
