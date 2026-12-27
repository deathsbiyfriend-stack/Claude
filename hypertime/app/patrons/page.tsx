import type { Metadata } from "next";
import { UserAvatar } from "@/components/avatar";
import { BoosterMark } from "@/components/boosters/mark";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { monthsBetween, tierName } from "@/lib/boosters/perks";
import { patrons } from "@/lib/boosters/overview";

export const metadata: Metadata = { title: "Patrons", description: "Everybody who keeps our Discord server going by boosting it." };

const day = (d: Date) => d.toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default async function PatronsPage() {
  const { list, unlinked } = await patrons();
  const now = new Date();
  return (
    <div className="page pb-16">
      <PageHeader
        title="Patrons"
        actions={
          <Button asChild variant="gold">
            <Link href="/boost">What boosting brings</Link>
          </Button>
        }
      >
        These players boost our Discord server, and that is what pays for the nice things in it. Thank you, all of you.
      </PageHeader>
      {list.length === 0 ? (
        <EmptyState title="Nobody is on this list yet">The first name on it will be hard to beat.</EmptyState>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full border-separate border-spacing-y-1.5 text-left" data-testid="patrons">
            <thead>
              <tr className="text-sm text-muted-foreground [&_th]:px-3 [&_th]:font-semibold sm:[&_th]:px-5">
                <th>Player</th>
                <th className="max-sm:hidden">Tier</th>
                <th className="max-sm:hidden">Boosting since</th>
                <th className="text-right">Months</th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id} className="bg-card [&_td]:px-3 [&_td]:py-3 sm:[&_td]:px-5 [&_td:first-child]:rounded-l-md [&_td:last-child]:rounded-r-md">
                  <td>
                    <span className="flex items-center gap-3">
                      <UserAvatar user={p} size={44} />
                      <span className="min-w-0">
                        <Link href={`/u/${p.username}`} className="leading-tight font-bold [overflow-wrap:anywhere] hover:underline sm:text-lg">
                          {p.username}
                        </Link>
                        {/* Phones have no room for a column of its own. */}
                        <span className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold sm:hidden">
                          <BoosterMark tier={p.boosterTier} className="text-xs" /> {tierName(p.boosterTier)}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="max-sm:hidden">
                    <span className="flex items-center gap-2 font-semibold">
                      <BoosterMark tier={p.boosterTier} /> {tierName(p.boosterTier)}
                    </span>
                  </td>
                  <td className="text-muted-foreground max-sm:hidden">{p.boosterSince && day(p.boosterSince)}</td>
                  <td className="num text-right text-xl font-extrabold">{(p.boosterSince && monthsBetween(p.boosterSince, now)) || "New"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {unlinked > 0 && (
        <p className="mt-6 max-w-2xl text-muted-foreground">
          {unlinked === 1 ? "One more person boosts" : `${unlinked} more people boost`} the server without a connected forum account. If that is you, type <strong>/link</strong> on our Discord server and your name and your perks turn up here.
        </p>
      )}
    </div>
  );
}
