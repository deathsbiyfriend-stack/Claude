import type { Split } from "@/lib/boosters/purse";
import { cn } from "@/lib/utils";

/** Gold for coins that were earned, pink for the ones that came with a boost. */
export function Coin({ boost, className }: { boost?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={cn("size-4.5 shrink-0", className)} aria-hidden>
      <path d="M6 0h8l6 6v8l-6 6H6l-6-6V6Z" fill={boost ? "#a3399b" : "#c98f00"} />
      <path d="M6.6 1.6h6.8l5 5v6.8l-5 5H6.6l-5-5V6.6Z" fill={boost ? "#ff8df0" : "#ffc629"} />
      <path d="M11.6 3.6 5.6 11h3.6l-1 5.6L14.4 9h-3.7Z" fill="#0b1437" />
    </svg>
  );
}

/** The two kinds of coins in a balance. */
export function CoinSplit({ split, className }: { split: Split; className?: string }) {
  return (
    <span className={cn("flex flex-wrap items-center gap-x-3 gap-y-0.5", className)}>
      {[split.earned, split.boost].map((n, i) => (
        <span key={i} className="flex items-center gap-1.5 whitespace-nowrap">
          <Coin boost={i === 1} className="size-4" />
          <span>
            <b className="num">{n.toLocaleString("en-US")}</b> {i === 1 ? "from boosting" : "earned"}
          </span>
        </span>
      ))}
    </span>
  );
}
