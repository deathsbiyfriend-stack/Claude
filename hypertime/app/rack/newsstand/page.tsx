import type { Metadata } from "next";
import { ComicCover, RatingMark } from "@/components/comics/cover";
import { PickDesk } from "@/components/comics/pick-desk";
import { Shelves } from "@/components/comics/shelves";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { monthBefore, monthName, monthOf, RUN_TYPES } from "@/lib/comics/kinds";
import { newsstand } from "@/lib/comics/read";
import { isMod } from "@/lib/roles";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Newsstand picks", description: "What the moderators would put in your hands this month." };

export default async function Newsstand({ searchParams }: PageProps<"/rack/newsstand">) {
  const { month: asked } = await searchParams;
  const viewer = await getViewer();
  const now = monthOf();
  const month = typeof asked === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(asked) && asked <= now ? asked : now;
  const { picks } = await newsstand(viewer, month);
  const before = monthBefore(month);
  const [y, m] = month.split("-").map(Number);
  const after = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return (
    <div className="page pb-16">
      <PageHeader title="Newsstand picks" className="pb-3">Up to five comics a month that the moderators would put straight into your hands.</PageHeader>
      <Shelves here="/rack/newsstand" />
      <div className="mt-8 mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-4xl">{monthName(month)}</h2>
        <nav aria-label="Months" className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/rack/newsstand?month=${before}`}>{monthName(before)}</Link>
          </Button>
          {month < now && (
            <Button asChild variant="outline" size="sm">
              <Link href={after === now ? "/rack/newsstand" : `/rack/newsstand?month=${after}`}>{monthName(after)}</Link>
            </Button>
          )}
        </nav>
      </div>
      {isMod(viewer) && month === now && <PickDesk picks={picks.map((p) => ({ id: p.id, title: p.run.title }))} />}
      {picks.length === 0 ? (
        <EmptyState title="No picks for this month">{month === now ? "The moderators have not picked anything yet." : "Nobody picked anything that month."}</EmptyState>
      ) : (
        <ol className="space-y-4">
          {picks.map((p) => (
            <li key={p.id} className="relative flex flex-col gap-5 rounded-md bg-card p-5 transition-colors hover:bg-accent sm:flex-row sm:gap-7 sm:p-6" data-testid="pick">
              <ComicCover cover={p.run.cover} title={p.run.title} line={p.run.subtitle} sizes="(min-width: 640px) 176px, 50vw" className="w-1/2 shrink-0 self-start shadow-xl sm:w-44" />
              <div className="flex min-w-0 flex-col items-start">
                <h3 className="display text-3xl [overflow-wrap:anywhere] sm:text-4xl">
                  <Link href={`/comics/runs/${p.run.id}`} className="outline-none after:absolute after:inset-0 after:z-10 after:rounded-md focus-visible:after:ring-4 focus-visible:after:ring-ring">
                    {p.run.title}
                  </Link>
                </h3>
                <p className="mt-2 flex flex-wrap items-center gap-2 text-muted-foreground">
                  <RatingMark rating={p.run.rating} />
                  {RUN_TYPES[p.run.type].name} by {p.run.owner.username}
                </p>
                <p className="mt-4 max-w-prose text-lg leading-relaxed">{p.blurb}</p>
                {p.by && <p className="mt-auto pt-4 text-sm text-muted-foreground">Picked by {p.by}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
