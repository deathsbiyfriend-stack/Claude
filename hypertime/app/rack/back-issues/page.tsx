import type { Metadata } from "next";
import { HeldBack } from "@/components/comics/adult-gate";
import { ComicCover, RatingMark } from "@/components/comics/cover";
import { RackFilters } from "@/components/comics/filters";
import { Shelves } from "@/components/comics/shelves";
import { Spines } from "@/components/comics/spines";
import { Pager } from "@/components/forum/thread-list";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { askedFor, toQuery } from "@/lib/comics/asked";
import { readTime, RUN_STATUS, RUN_TYPES } from "@/lib/comics/kinds";
import { listRuns, listTrades, SORTS } from "@/lib/comics/read";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Back issues", description: "Comics that have told their story." };

const day = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

export default async function BackIssues({ searchParams }: PageProps<"/rack/back-issues">) {
  const viewer = await getViewer();
  const f = { ...askedFor(await searchParams), status: undefined };
  const [list, trades, factions] = await Promise.all([listRuns(viewer, f, true), listTrades(viewer, { take: 24 }), db.faction.findMany({ orderBy: { name: "asc" }, select: { slug: true, name: true } })]);
  const asked = !!(f.q || f.series || f.faction || f.type || f.rating || f.genre);
  return (
    <div className="page pb-16">
      <PageHeader title="Back issues" className="pb-3">Every comic here has told its story, so you can read it from the first page to the last.</PageHeader>
      <Shelves here="/rack/back-issues" />
      <section id="rack" className="mt-8 scroll-mt-20">
        <RackFilters action="/rack/back-issues" asked={f} factions={factions} sorts={SORTS} back />
        <div className="mt-4">
          <HeldBack count={list.held} />
        </div>
        {list.runs.length === 0 ? (
          <div className="mt-6">
            <EmptyState title={asked ? "No back issues like that" : "No comic has ended yet"} action={<Button asChild variant="outline"><Link href="/rack">Back to the rack</Link></Button>}>
              {asked ? "Try fewer filters." : "When the last issue of a comic is out, it moves here with everything it was."}
            </EmptyState>
          </div>
        ) : (
          <ul className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {list.runs.map((r) => (
              <li key={r.id} className="relative flex gap-5 rounded-md bg-card p-4 transition-colors hover:bg-accent" data-testid="back-issue">
                <ComicCover cover={r.cover} title={r.title} line={r.subtitle} sizes="128px" className="w-24 shrink-0 self-start shadow-lg sm:w-32" />
                <div className="min-w-0">
                  <h2 className="text-2xl leading-tight [overflow-wrap:anywhere]">
                    <Link href={`/comics/runs/${r.id}`} className="outline-none after:absolute after:inset-0 after:z-10 after:rounded-md focus-visible:after:ring-4 focus-visible:after:ring-ring">
                      {r.title}
                    </Link>
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {RUN_TYPES[r.type].name} by {r.owner.username}. {r.issues} {r.issues === 1 ? "issue" : "issues"}, {day.format(r.startedAt ?? r.canonizedAt ?? new Date())}
                    {r.completedAt && ` to ${day.format(r.completedAt)}`}
                  </p>
                  <p className="mt-2 line-clamp-4 leading-relaxed">{r.blurb}</p>
                  <p className="mt-3 flex flex-wrap items-center gap-2 text-sm font-semibold">
                    <RatingMark rating={r.rating} />
                    {RUN_STATUS[r.status].name}. {readTime(r.words)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pager page={list.page} pages={list.pages} href={(n) => `/rack/back-issues${toQuery(f, n)}#rack`} />
      </section>
      <section className="mt-16" aria-labelledby="trades">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <h2 id="trades" className="text-4xl">Trade paperbacks</h2>
          <Link href="/comics/trades" className="inline-link">Every book</Link>
        </div>
        {trades.length === 0 ? <p className="rounded-md bg-card p-5 text-muted-foreground">Nobody has bound their issues into a book yet.</p> : <Spines trades={trades} />}
      </section>
    </div>
  );
}
