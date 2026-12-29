import type { Metadata } from "next";
import { HeldBack } from "@/components/comics/adult-gate";
import { ComicCover, RatingMark } from "@/components/comics/cover";
import { RackFilters } from "@/components/comics/filters";
import { Rack, RunSlot } from "@/components/comics/rack";
import { Shelves } from "@/components/comics/shelves";
import { Pager } from "@/components/forum/thread-list";
import Link from "@/components/link";
import { EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { askedFor, toQuery } from "@/lib/comics/asked";
import { monthName, RUN_TYPES } from "@/lib/comics/kinds";
import { frontOfRack, keepReading, listRuns, SORTS, type Pick, type Winner } from "@/lib/comics/read";
import { db } from "@/lib/db";
import { cn } from "@/lib/utils";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "The Comic Rack", description: "Every one of these comics was written here, by the people who play here." };

const whole = "outline-none after:absolute after:inset-0 after:z-10 after:rounded-md focus-visible:after:ring-4 focus-visible:after:ring-ring";

export default async function RackPage({ searchParams }: PageProps<"/rack">) {
  const viewer = await getViewer();
  const f = askedFor(await searchParams);
  const [list, front, reading, factions] = await Promise.all([listRuns(viewer, f), frontOfRack(viewer), viewer ? keepReading(viewer, 3) : [], db.faction.findMany({ orderBy: { name: "asc" }, select: { slug: true, name: true } })]);
  const asked = !!(f.q || f.series || f.faction || f.status || f.type || f.rating || f.genre);
  const [lead, ...picks] = front.picks;
  return (
    <div className="page pb-16">
      <header className="cx-sign mt-8 px-5 pt-7 pb-9 sm:px-10 sm:pt-10 sm:pb-12">
        <h1>
          <span className="cx-shoutline block text-[clamp(3.6rem,15vw,8.5rem)]">
            Hey, heroes! <em className="inline-block">Comics!</em>
          </span>
          <span className="sr-only">. The Comic Rack</span>
        </h1>
        <p className="mt-4 max-w-xl text-lg font-semibold">Every comic on this rack started as a thread. Read one, or turn yours into the next.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button asChild size="lg" variant="gold">
            <Link href={viewer ? "/comics/runs/new" : "/login?next=/comics/runs/new"}>Make a comic</Link>
          </Button>
          {viewer && (
            <Button asChild size="lg" className="border-white/70 bg-black/25 text-white hover:bg-black/40" variant="outline">
              <Link href="/me/shelf">Your Long Box</Link>
            </Button>
          )}
        </div>
      </header>
      <Shelves here="/rack" />

      {reading.length > 0 && !asked && (
        <section className="mt-10" aria-labelledby="reading">
          <h2 id="reading" className="mb-4 text-3xl">Where you left off</h2>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {reading.map((r) => (
              <li key={r.href} className="relative flex gap-4 rounded-md bg-card p-3 transition-colors hover:bg-accent" data-testid="reading">
                <ComicCover cover={r.issue.cover} title={r.issue.runTitle} number={r.issue.number} sizes="64px" className="w-16 shrink-0" />
                <div className="flex min-w-0 flex-1 flex-col py-0.5">
                  <Link href={r.href} className={cn("text-lg leading-tight font-bold [font-stretch:88%] [overflow-wrap:anywhere]", whole)}>
                    {r.title}
                  </Link>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {r.issue.runTitle !== r.title && `${r.issue.runTitle} `}#{r.issue.number}. {r.read} of {r.of} read
                  </p>
                  <span className="mt-auto block h-1.5 overflow-hidden rounded-full bg-accent" aria-hidden>
                    <span className="block h-full bg-gold" style={{ width: `${Math.round(((r.read + (r.place < 1 ? r.place : 0)) / r.of) * 100)}%` }} />
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!asked && f.page === 1 && (
        <>
          {lead && (
            <section className="mt-14" aria-labelledby="picks">
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <h2 id="picks" className="text-4xl">On the newsstand</h2>
                <Link href="/rack/newsstand" className="inline-link">Past months</Link>
              </div>
              <div className={cn("grid gap-4", picks.length > 0 && "lg:grid-cols-[1.35fr_1fr]")}>
                <Lead pick={lead} />
                {picks.length > 0 && (
                  <ul className="grid content-start gap-3">
                    {picks.map((p) => (
                      <li key={p.id} className="relative flex gap-4 rounded-md bg-card p-3 transition-colors hover:bg-accent" data-testid="pick">
                        <ComicCover cover={p.run.cover} title={p.run.title} sizes="80px" className="w-20 shrink-0 self-start" />
                        <div className="min-w-0 flex-1 py-0.5">
                          <h3 className="text-xl leading-tight [overflow-wrap:anywhere]">
                            <Link href={`/comics/runs/${p.run.id}`} className={whole}>
                              {p.run.title}
                            </Link>
                          </h3>
                          <p className="mt-1.5 text-muted-foreground">{p.blurb}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}
          {(front.cover || front.orders.length > 0) && (
            <div className={cn("mt-14 grid gap-x-8 gap-y-12", front.cover && front.orders.length > 0 && "lg:grid-cols-2")}>
              {front.cover && <CoverOfTheMonth winner={front.cover} />}
              {front.orders.length > 0 && (
                <section aria-labelledby="orders">
                  <h2 id="orders" className="mb-4 text-3xl">Where to start</h2>
                  <ul className="space-y-3">
                    {front.orders.map((o) => (
                      <li key={o.id} className="relative flex items-center gap-4 rounded-md bg-card p-4 transition-colors hover:bg-accent">
                        <span className="flex w-24 shrink-0" aria-hidden>
                          {o.covers.slice(0, 3).map((c, i) => (
                            <ComicCover key={c.id} cover={c.cover} title={c.runTitle} number={c.number} sizes="56px" className={cn("w-14 shadow-md", i > 0 && "-ml-9")} />
                          ))}
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-xl leading-tight [overflow-wrap:anywhere]">
                            <Link href={`/comics/reading-orders/${o.id}`} className={whole}>
                              {o.title}
                            </Link>
                          </h3>
                          <p className="mt-1 text-sm text-muted-foreground">
                            Official reading order. {o.issues} {o.issues === 1 ? "issue" : "issues"}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
          {front.annuals.length > 0 && (
            <section className="mt-14" aria-labelledby="annuals">
              <h2 id="annuals" className="mb-6 text-4xl">Giant-size annuals and events</h2>
              <Rack few>
                {front.annuals.map((r) => (
                  <RunSlot key={r.id} run={r} sizes="(min-width: 900px) 280px, 45vw" />
                ))}
              </Rack>
            </section>
          )}
        </>
      )}

      <section id="rack" className="mt-14 scroll-mt-20" aria-labelledby="all">
        <h2 id="all" className="mb-4 text-4xl">{asked ? (list.total === 1 ? "One comic" : `${list.total} comics`) : "On the rack"}</h2>
        <RackFilters action="/rack" asked={f} factions={factions} sorts={SORTS} />
        {f.series && (
          <p className="mt-3">
            The series <strong>{f.series}</strong>.{" "}
            <Link href="/rack#rack" className="inline-link">
              Show every comic
            </Link>
          </p>
        )}
        <div className="mt-4">
          <HeldBack count={list.held} />
        </div>
        <div className="mt-8">
          {list.runs.length === 0 ? (
            asked ? (
              <EmptyState title="Nothing like that on the rack" action={<Button asChild variant="outline"><Link href="/rack#rack">Show every comic</Link></Button>}>
                Try fewer filters, or look in the back issues.
              </EmptyState>
            ) : (
              <EmptyState title="The rack is empty" action={<Button asChild variant="gold"><Link href={viewer ? "/comics/runs/new" : "/login?next=/comics/runs/new"}>Make the first comic</Link></Button>}>
                Any thread you wrote in can become an issue. The posts turn into panels, and you design the cover.
              </EmptyState>
            )
          ) : (
            <Rack>
              {list.runs.map((r) => (
                <RunSlot key={r.id} run={r} />
              ))}
            </Rack>
          )}
          <Pager page={list.page} pages={list.pages} href={(n) => `/rack${toQuery(f, n)}#rack`} />
        </div>
      </section>
    </div>
  );
}

function Lead({ pick: p }: { pick: Pick }) {
  return (
    <article className="relative flex flex-col gap-6 overflow-hidden rounded-md bg-card p-5 transition-colors hover:bg-accent sm:flex-row sm:p-7" data-testid="pick">
      <ComicCover cover={p.run.cover} title={p.run.title} sizes="(min-width: 640px) 240px, 60vw" className="w-3/5 shrink-0 rotate-[-2deg] shadow-2xl sm:w-52 lg:w-60" />
      <div className="flex min-w-0 flex-col items-start">
        <p className="flex flex-wrap items-center gap-2">
          <RatingMark rating={p.run.rating} />
          <span className="font-semibold text-muted-foreground">{RUN_TYPES[p.run.type].name}</span>
        </p>
        <h3 className="display mt-3 text-4xl [overflow-wrap:anywhere] sm:text-5xl">
          <Link href={`/comics/runs/${p.run.id}`} className={whole}>
            {p.run.title}
          </Link>
        </h3>
        <p className="mt-3 max-w-prose text-lg leading-relaxed">{p.blurb}</p>
        <p className="mt-auto pt-5 text-sm text-muted-foreground">
          Written by {p.run.owner.username}
          {p.by && `. Picked by ${p.by}`}
        </p>
      </div>
    </article>
  );
}

function CoverOfTheMonth({ winner: w }: { winner: Winner }) {
  return (
    <section aria-labelledby="cotm">
      <h2 id="cotm" className="mb-4 text-3xl">Cover of the Month</h2>
      <div className="relative flex gap-5 rounded-md bg-card p-5 transition-colors hover:bg-accent">
        <ComicCover cover={w.cover} title={w.title} sizes="160px" className="w-32 shrink-0 shadow-xl sm:w-40" />
        <div className="flex min-w-0 flex-col items-start">
          <p className="font-semibold text-gold-ink">{monthName(w.month)}</p>
          <h3 className="mt-1 text-2xl leading-tight [overflow-wrap:anywhere]">
            <Link href="/comics/cover-of-the-month" className={whole}>
              {w.title}
            </Link>
          </h3>
          <p className="mt-1 text-muted-foreground">
            By {w.username}, with {w.votes} {w.votes === 1 ? "vote" : "votes"}
          </p>
          <p className="mt-auto pt-4 font-bold">Vote for this month</p>
        </div>
      </div>
    </section>
  );
}
