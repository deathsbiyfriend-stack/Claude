import Image from "next/image";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

/**
 * HYPERTIME, drawn as block capitals with clipped corners after the lettering in the DC bullet.
 * Each letter is on a 100-unit-high grid; `w` is its width. Change the letters if you rename the site.
 */
const H = { w: 60, d: "M0 0H22V39H38V0H60V100H38V59H22V100H0Z" };
const Y = { w: 60, d: "M0 0H22V31L27 38H33L38 31V0H60V40L41 60V100H19V60L0 40Z" };
const P = { w: 60, d: "M0 0H46L60 14V50L46 64H22V100H0ZM22 20V44H35L38 41V23L35 20Z" };
const E = { w: 54, d: "M0 0H54V20H22V40H46V60H22V80H54V100H0Z" };
const R = { w: 60, d: "M0 0H46L60 14V46L52 55L60 64V100H38V70L32 64H22V100H0ZM22 20V44H35L38 41V23L35 20Z" };
const T = { w: 60, d: "M0 0H60V20H41V100H19V20H0Z" };
const I = { w: 22, d: "M0 0H22V100H0Z" };
const M = { w: 82, d: "M0 0H24L41 36L58 0H82V100H60V46L48 72H34L22 46V100H0Z" };
const LETTERS = [H, Y, P, E, R, T, I, M, E];
const GAP = 8;

const placed = LETTERS.map((letter, i) => ({ ...letter, x: LETTERS.slice(0, i).reduce((x, l) => x + l.w + GAP, 0) }));
const WIDTH = LETTERS.reduce((x, l) => x + l.w + GAP, -GAP);

export function Wordmark({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${WIDTH} 100`} className={cn("h-5 w-auto", className)} role="img" aria-label={SITE.name}>
      {placed.map((l, i) => (
        <path key={i} d={l.d} transform={`translate(${l.x})`} fill="currentColor" fillRule="evenodd" />
      ))}
    </svg>
  );
}

export function Bullet({ className, size = 36 }: { className?: string; size?: number }) {
  return <Image src="/art/bullet.webp" alt="" width={size} height={size} className={className} style={{ width: size, height: "auto" }} preload />;
}
