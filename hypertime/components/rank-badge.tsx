"use client";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { useRanks } from "./ranks-context";

const TIERS = ["#93a7dd", "#5aa2ff", "#b58cf7", "#45d17f", "#ff8562", "#ffc629", "#ffffff"];
export const rankColor = (order: number) => TIERS[Math.min(TIERS.length, Math.max(1, order)) - 1];

/** One chevron per rank, so the ladder can be read without knowing the names. */
/** One to three chevrons, then a diamond is added and the count starts again. Stays readable at badge size for any number of ranks. */
export function RankInsignia({ order, className }: { order: number; className?: string }) {
  const step = Math.max(1, order) - 1;
  const chevrons = (step % 3) + 1;
  const diamonds = Math.floor(step / 3);
  const top = diamonds > 0 ? 8 : 0;
  const height = top + 9 + (chevrons - 1) * 5;
  return (
    <svg viewBox={`0 ${(height - 19) / 2 < 0 ? (height - 19) / 2 : 0} 18 ${Math.max(19, height)}`} className={cn("h-3.5 w-auto", className)} aria-hidden>
      {Array.from({ length: diamonds }, (_, i) => {
        const x = 9 + (i - (diamonds - 1) / 2) * 8;
        return <path key={`d${i}`} d={`M${x} 0L${x + 4} 4L${x} 8L${x - 4} 4Z`} fill="currentColor" />;
      })}
      {Array.from({ length: chevrons }, (_, i) => (
        <path key={i} d={`M1 ${height - 1 - i * 5}V${height - 4 - i * 5}L9 ${height - 9 - i * 5}L17 ${height - 4 - i * 5}V${height - 1 - i * 5}L9 ${height - 6 - i * 5}Z`} fill="currentColor" />
      ))}
    </svg>
  );
}

export function RankBadge({ rank, layoutId, size = "sm", className }: { rank: string; layoutId?: string; size?: "sm" | "lg"; className?: string }) {
  const order = useRanks().find((r) => r.rankName === rank)?.order ?? 1;
  return (
    <motion.span
      layoutId={layoutId}
      className={cn(
        "inline-flex w-fit items-center rounded-sm font-extrabold whitespace-nowrap text-[#0b1437] [font-stretch:80%]",
        size === "sm" ? "h-6 gap-1.5 px-2 text-[0.8125rem]" : "h-14 gap-3 px-5 text-3xl",
        order >= 7 && "ring-2 ring-gold ring-inset",
        className,
      )}
      style={{ background: rankColor(order) }}
    >
      <RankInsignia order={order} className={size === "sm" ? "h-4" : "h-9"} />
      {rank}
    </motion.span>
  );
}
