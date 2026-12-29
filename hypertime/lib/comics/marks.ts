import { type Letters, ringPath, textPath } from "./letters";
import type { Dress } from "./interior";

/**
 * The publisher's own marks, drawn in a square of 100 by 100. The sign in them is a sigma, for skepseis: thoughts, or doubts.
 * `ink` is the dark colour and `paper` the light one, so that a mark works on any cover.
 */
const SIGMA = "M22 18H78V36H69L66 29H46L62 50L45 71H67L71 62H80L77 82H22V74L43 50L22 26Z";
const star = (cx: number, cy: number, r: number) =>
  `M${Array.from({ length: 10 }, (_, i) => {
    const [a, d] = [(i * Math.PI) / 5, i % 2 ? r * 0.42 : r];
    return `${(cx + d * Math.sin(a)).toFixed(1)} ${(cy - d * Math.cos(a)).toFixed(1)}`;
  }).join("L")}Z`;

export function imprintMark(kind: Dress["mark"], colors: { ink: string; paper: string; accent: string }, letters: Letters): string {
  const { ink, paper, accent } = colors;
  const small = letters.print;
  if (kind === "modern") {
    // A slab leaning forward, with the sigma cut out of it.
    const word = small ? textPath(small, "SKEPSEIS", { x: 50, y: 97, size: 9.5, align: "middle", tracking: 60, fit: 92 }).d : "";
    return `<path d="M16 2H98L84 82H2Z" fill="${accent}"/><path d="${SIGMA}" transform="translate(9 0) scale(.82)" fill="${paper}"/><path d="${word}" fill="${ink}"/>`;
  }
  if (kind === "retro") {
    // A bullet, with a star on each side.
    const [top, bottom] = small ? [textPath(small, "SKEPSEIS", { x: 50, y: 24, size: 10, align: "middle", tracking: 30, fit: 62 }).d, textPath(small, "COMICS", { x: 50, y: 85, size: 10, align: "middle", tracking: 60, fit: 52 }).d] : ["", ""];
    return `<circle cx="50" cy="50" r="49" fill="${ink}"/><circle cx="50" cy="50" r="45" fill="${paper}"/><path d="M5.6 32H94.4V68H5.6Z" fill="${accent}"/><path d="${SIGMA}" transform="translate(27 27) scale(.46)" fill="${paper}"/><path d="${star(18, 50, 8)}${star(82, 50, 8)}" fill="${paper}"/><path d="${top}${bottom}" fill="${ink}"/>`;
  }
  const ring = small ? ringPath(small, "SKEPSEIS", { cx: 50, cy: 50, radius: 34.5, size: 9.4, tracking: 90 }) + ringPath(small, "COMICS", { cx: 50, cy: 50, radius: 43.5, size: 9.4, angle: 180, tracking: 120, inside: true }) : "";
  return `<circle cx="50" cy="50" r="49" fill="${ink}"/><circle cx="50" cy="50" r="46.5" fill="${paper}"/><circle cx="50" cy="50" r="29" fill="${accent}" stroke="${ink}" stroke-width="2.4"/><path d="${SIGMA}" transform="translate(25 25) scale(.5)" fill="${paper}"/><path d="${ring}${star(9.5, 50, 4)}${star(90.5, 50, 4)}" fill="${ink}"/>`;
}
