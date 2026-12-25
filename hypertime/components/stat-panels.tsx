"use client";
import { motion } from "framer-motion";
import Image from "next/image";
import { ATTRIBUTE_LIST, type StatBlock } from "@/lib/attributes";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "./animated-number";

const SLANT = 14;
const SHORT: Record<string, string> = { strength: "STR", speed: "SPD", intelligence: "INT", durability: "DUR", energy: "ENG", combat: "COM" };

/** Neighbouring panels share a parallel slanted gutter; the outer edges stay square. */
export const panelClip = (i: number, count: number) =>
  `polygon(0 0, ${i === count - 1 ? "100%" : `calc(100% - ${SLANT}px)`} 0, 100% 100%, ${i === 0 ? "0" : `${SLANT}px`} 100%)`;

/** Six hero panels that fill with colour from the bottom. `scale` is the value that fills one completely. */
export function StatPanels({ stats, scale, className, height = "h-64 sm:h-80" }: { stats: StatBlock; scale: number; className?: string; height?: string }) {
  return (
    <dl className={cn("flex w-full", className)}>
      {ATTRIBUTE_LIST.map(({ key, label, art, color }, i) => {
        const empty = 100 - Math.min(100, Math.max(4, (stats[key] / scale) * 100));
        return (
          <div key={key} className="min-w-0 flex-1" style={{ marginLeft: i === 0 ? 0 : -SLANT + 4 }}>
            <div className={cn("relative bg-well", height)} style={{ clipPath: panelClip(i, 6) }}>
              <Image src={art} alt="" fill sizes="(min-width: 640px) 200px, 17vw" className="object-cover object-[50%_18%] opacity-45 grayscale" />
              <motion.div className="absolute inset-0" initial={false} animate={{ clipPath: `inset(${empty}% 0% 0% 0%)` }} transition={{ type: "spring", stiffness: 170, damping: 24 }}>
                <Image src={art} alt="" fill sizes="(min-width: 640px) 200px, 17vw" className="object-cover object-[50%_18%]" />
              </motion.div>
              <motion.div className="absolute inset-x-0 h-[3px]" style={{ background: color }} initial={false} animate={{ top: `${empty}%` }} transition={{ type: "spring", stiffness: 170, damping: 24 }} />
            </div>
            <div className="pt-2 pl-4 first:pl-0" style={{ paddingLeft: i === 0 ? 2 : SLANT + 2 }}>
              <dt className="truncate text-sm font-semibold text-muted-foreground">
                <span className="hidden sm:inline">{label}</span>
                <abbr title={label} className="no-underline sm:hidden">
                  {SHORT[key]}
                </abbr>
              </dt>
              <dd className="num text-3xl leading-none font-extrabold sm:text-4xl">
                <AnimatedNumber value={stats[key]} />
              </dd>
            </div>
          </div>
        );
      })}
    </dl>
  );
}

/** The same six colours at thumbnail size, for lists. */
export function StatStrip({ stats, scale, className }: { stats: StatBlock; scale: number; className?: string }) {
  return (
    <span className={cn("flex h-9 items-end gap-[3px]", className)} role="img" aria-label={ATTRIBUTE_LIST.map((a) => `${a.label} ${stats[a.key]}`).join(", ")}>
      {ATTRIBUTE_LIST.map(({ key, color, label }) => (
        <span key={key} title={`${label} ${stats[key]}`} className="relative h-full w-2 overflow-hidden bg-foreground/12">
          <span className="absolute inset-x-0 bottom-0" style={{ height: `${Math.min(100, Math.max(6, (stats[key] / scale) * 100))}%`, background: color }} />
        </span>
      ))}
    </span>
  );
}
