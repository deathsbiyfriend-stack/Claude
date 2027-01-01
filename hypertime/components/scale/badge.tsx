import { qualityOf, scaleName, SCALES, stepOf } from "@/lib/scale/rules";
import { cn } from "@/lib/utils";

/** Six rising bars, filled up to somebody's step. Next to a name that says it, so a screen reader can skip them. */
export const ScaleBars = ({ scale, className }: { scale: number; className?: string }) => (
  <span className={cn("sc sc-bars", className)} data-step={stepOf(scale)} data-q={qualityOf(scale)} aria-hidden>
    {SCALES.map((s, i) => (
      <i key={s.key} style={{ "--i": i } as React.CSSProperties} data-on={i <= stepOf(scale) || undefined} data-top={i === stepOf(scale) || undefined} />
    ))}
  </span>
);

/** How big somebody is: "Herald, high". */
export function ScaleBadge({ scale, size = "sm", className }: { scale: number; size?: "sm" | "lg"; className?: string }) {
  return (
    <span data-testid="scale-badge" data-step={stepOf(scale)} title={SCALES[stepOf(scale)].does} className={cn("sc sc-badge inline-flex", size === "sm" ? "h-6 gap-1.5 px-2 text-[0.8125rem]" : "h-14 gap-3 px-5 text-3xl", className)}>
      <ScaleBars scale={scale} className={size === "sm" ? "text-[0.95rem]" : "text-3xl"} />
      {scaleName(scale)}
    </span>
  );
}

/** Points of leverage as diamonds. `spending` are the ones a move is about to use. */
export const Pips = ({ left, of, spending = 0 }: { left: number; of: number; spending?: number }) => (
  <span className="inline-flex items-center gap-2 px-0.5" role="img" aria-label={`${left} of ${of} leverage left`}>
    {Array.from({ length: Math.max(of, left) }, (_, i) => (
      <span key={i} className="sc-pip" data-on={i < left - spending || undefined} data-out={(i < left && i >= left - spending) || undefined} />
    ))}
  </span>
);
