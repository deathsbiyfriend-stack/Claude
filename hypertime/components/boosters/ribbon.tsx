import Link from "@/components/link";
import { asTier, tierName } from "@/lib/boosters/perks";
import { BoosterMark } from "./mark";

/** Under a booster's own words on their profile. */
export function PatronRibbon({ tier, since }: { tier: number; since: Date | null }) {
  if (tier < 1) return null;
  return (
    <Link href="/patrons" className="patron-ribbon group outline-none focus-visible:ring-3 focus-visible:ring-ring/60" data-tier={asTier(tier)} data-testid="patron-ribbon">
      <BoosterMark tier={tier} className="text-lg" />
      <span className="leading-tight">
        <span className="block text-lg font-extrabold group-hover:underline">Booster {tierName(tier)}</span>
        {since && <span className="block text-sm">Keeping the lights on since {since.toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" })}</span>}
      </span>
    </Link>
  );
}
