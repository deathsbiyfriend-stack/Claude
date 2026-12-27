import type { PostLook } from "./post-look";

/** Boxes to start from. All of them are free, and every one can be read as it is. */
const plain = { texture: "none", textureStrength: "normal", picture: { picture: null, x: 0.5, y: 0.3, zoom: 1 }, ringWidth: "medium", font: "book", headFont: "clean", headColor: false, dropCap: false } as const satisfies Partial<PostLook>;
type Starter = { name: string; post: Partial<PostLook> };
export const POST_STARTERS: Starter[] = [
  { name: "Comic panel", post: { ...plain, paper: "#fffdf4", paper2: "#f3e9c6", ink: "#14131a", accent: "#14131a", accent2: "#d3222f", glow: "#f2b91d", fill: "solid", texture: "halftone", textureStrength: "soft", ring: "line", ringWidth: "thick", corners: "square", font: "bubble", headFont: "splash" } },
  { name: "Case file", post: { ...plain, paper: "#efe3c6", paper2: "#e3d2a8", ink: "#2b2118", accent: "#a3261c", accent2: "#5a4632", glow: "#c9a45c", fill: "solid", ring: "side", ringWidth: "thick", corners: "square", font: "typewriter", headFont: "typewriter", headColor: true } },
  { name: "Old book", post: { ...plain, paper: "#f1e3c2", paper2: "#dfc896", ink: "#38260f", accent: "#7a3e12", accent2: "#a8792c", glow: "#e2b04a", fill: "glow", ring: "double", corners: "square", headFont: "monument", headColor: true, dropCap: true } },
  { name: "Green screen", post: { ...plain, paper: "#04100a", paper2: "#020704", ink: "#7dffa6", accent: "#2fd06a", accent2: "#0f7a3a", glow: "#7dffb0", fill: "fade", texture: "grid", textureStrength: "soft", ring: "line", ringWidth: "thin", corners: "cut", font: "terminal", headFont: "terminal" } },
  { name: "Rooftop", post: { ...plain, paper: "#171b26", paper2: "#07090e", ink: "#e9edf5", accent: "#f2c21b", accent2: "#5d6b85", glow: "#8fa3c8", fill: "fade", ring: "brackets", corners: "square", headColor: true } },
  { name: "Red blur", post: { ...plain, paper: "#470b0b", paper2: "#1c0203", ink: "#fff4ee", accent: "#ff3b30", accent2: "#ffd60a", glow: "#ffe45c", fill: "diagonal", ring: "gradient", ringWidth: "thick", corners: "cut", headFont: "future" } },
  { name: "Hard light", post: { ...plain, paper: "#0b1a0f", paper2: "#123020", ink: "#e6f0e8", accent: "#3ba55d", accent2: "#b8f5cb", glow: "#7dffb0", fill: "glow", ring: "glow", corners: "round", headColor: true } },
  { name: "Ice", post: { ...plain, paper: "#eaf7ff", paper2: "#c4e4f7", ink: "#0b2236", accent: "#1377c9", accent2: "#7ed3ff", glow: "#7ed3ff", fill: "fade", ring: "glow", ringWidth: "thin", corners: "round", headFont: "monument" } },
];
