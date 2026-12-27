import { asTier, tierName } from "@/lib/boosters/perks";
import { cn } from "@/lib/utils";

/** The gold mark next to somebody who boosts the Discord server. It is worked out from their tier wherever it is shown. */
export function BoosterMark({ tier, className }: { tier: number; className?: string }) {
  if (tier < 1) return null;
  const name = `Booster ${tierName(tier)}`;
  return (
    <span className={cn("boost-mark", className)} data-tier={asTier(tier)} role="img" aria-label={name} title={name}>
      §
    </span>
  );
}
