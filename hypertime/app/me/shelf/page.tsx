import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ComicCover } from "@/components/comics/cover";
import { Imprints } from "@/components/comics/imprints";
import { MyCovers } from "@/components/comics/my-covers";
import { DeleteRun, RestoreRun } from "@/components/comics/run-tools";
import { Spines } from "@/components/comics/spines";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { COMICS, RUN_STATUS, RUN_TYPES } from "@/lib/comics/kinds";
import { longBox, type RackRun } from "@/lib/comics/read";
import { cn } from "@/lib/utils";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Your Long Box" };

const whole = "outline-none after:absolute after:inset-0 after:z-10 after:rounded-md focus-visible:after:ring-4 focus-visible:after:ring-ring";

export default async function ShelfPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/me/shelf");
  if (viewer.needsConfirm) redirect("/confirm");
  const box = await longBox(viewer);
  return (
    <div className="page space-y-14 pb-16">
      <PageHeader
        title="Your Long Box"
        className="pb-0"
        actions={
          <Button asChild variant="gold" size="lg">
            <Link href="/comics/runs/new">Make a comic</Link>
          </Button>
        }
      >
        Everything you make for the rack, and everything you read from it.
      </PageHeader>
      <nav aria-label="In your Long Box" className="!mt-5 flex flex-wrap gap-2">
        {([["/me/pulls", `Pull list (${box.pulls.length})`], ["/me/letters", `Letters you wrote (${box.letters})`], ["#covers", `Covers (${box.covers.length})`], ["#imprints", `Imprints (${box.imprints.length})`]] as const).map(([href, label]) => (
          <Button key={href} asChild variant="outline">
            <Link href={href}>{label}</Link>
          </Button>
        ))}
      </nav>

      {box.reading.length > 0 && (
        <Part title="In the middle of">
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {box.reading.map((r) => (
              <li key={r.href} className="relative flex gap-4 rounded-md bg-card p-3 transition-colors hover:bg-accent">
                <ComicCover cover={r.issue.cover} title={r.issue.runTitle} number={r.issue.number} sizes="64px" className="w-16 shrink-0" />
                <div className="flex min-w-0 flex-1 flex-col py-0.5">
                  <Link href={r.href} className={cn("text-lg leading-tight font-bold [font-stretch:88%] [overflow-wrap:anywhere]", whole)}>
                    {r.title}
                  </Link>
                  <p className="mt-auto text-sm text-muted-foreground">
                    {r.read} of {r.of} read
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Part>
      )}

      <Part title="Your comics">
        {box.runs.length === 0 ? (
          <EmptyState title="Nothing in the box yet" action={<Button asChild variant="gold"><Link href="/comics/runs/new">Make your first comic</Link></Button>}>
            Pick a thread you wrote in. Its posts become panels, and you design what goes around them.
          </EmptyState>
        ) : (
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {box.runs.map((r) => (
              <Mine key={r.id} run={r}>
                {r.comment && <p className="mt-1.5 line-clamp-2 font-semibold text-destructive">Sent back: {r.comment}</p>}
                <div className="relative z-20 mt-auto flex flex-wrap gap-1.5 pt-3">
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/comics/runs/${r.id}/edit`}>Edit</Link>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/comics/runs/${r.id}/interior`}>Interior</Link>
                  </Button>
                  {r.waiting > 0 && (
                    <Button asChild size="sm" variant="gold">
                      <Link href={`/comics/runs/${r.id}/letters`}>
                        {r.waiting} {r.waiting === 1 ? "letter" : "letters"}
                      </Link>
                    </Button>
                  )}
                </div>
              </Mine>
            ))}
          </ul>
        )}
      </Part>

      {box.credited.length > 0 && (
        <Part title="Comics you worked on">
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {box.credited.map((r) => (
              <Mine key={r.id} run={r} />
            ))}
          </ul>
        </Part>
      )}

      <Part title="Books" action={<Button asChild variant="outline"><Link href="/comics/trades/new">Bind a book</Link></Button>}>
        {box.trades.length === 0 ? <p className="rounded-md bg-card p-5 text-muted-foreground">A trade paperback binds your issues into one book, with a spine and a back cover.</p> : <Spines trades={box.trades} />}
      </Part>

      <Part title="Reading orders" action={<Button asChild variant="outline"><Link href="/comics/reading-orders/new">Make a reading order</Link></Button>}>
        {box.orders.length === 0 ? (
          <p className="rounded-md bg-card p-5 text-muted-foreground">Know which issue to read after which? Put them in order for everybody else.</p>
        ) : (
          <ul className="space-y-2">
            {box.orders.map((o) => (
              <li key={o.id} className="relative rounded-md bg-card px-5 py-4 transition-colors hover:bg-accent">
                <Link href={`/comics/reading-orders/${o.id}`} className={cn("text-lg font-bold", whole)}>
                  {o.title}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {o.issues} {o.issues === 1 ? "issue" : "issues"}
                  {o.isOfficial && ". Official"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Part>

      <Part id="covers" title="Covers" action={<Button asChild variant="outline"><Link href="/comics/covers/new">Design a cover</Link></Button>}>
        <MyCovers covers={box.covers} />
      </Part>

      <Part id="imprints" title="Imprints">
        <Imprints imprints={box.imprints} />
      </Part>

      {box.deleted.length > 0 && (
        <Part title="Deleted">
          <ul className="space-y-2">
            {box.deleted.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border-2 border-dashed border-input px-5 py-3">
                <p>
                  <strong className="line-through">{d.title}</strong>
                  <span className="block text-sm text-muted-foreground">Gone for good on {d.until.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}</span>
                </p>
                <RestoreRun run={d} />
              </li>
            ))}
          </ul>
        </Part>
      )}
      <p className="text-sm text-muted-foreground">
        Room for {COMICS.runs} comics, {COMICS.covers} covers and {COMICS.imprints} imprints.
      </p>
    </div>
  );
}

const Part = ({ id, title, action, children }: { id?: string; title: string; action?: ReactNode; children: ReactNode }) => (
  <section id={id} className="scroll-mt-20">
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <h2 className="text-3xl">{title}</h2>
      {action}
    </div>
    {children}
  </section>
);

function Mine({ run: r, children }: { run: RackRun; children?: ReactNode }) {
  return (
    <li className="relative flex gap-4 rounded-md bg-card p-3 transition-colors hover:bg-accent sm:p-4" data-testid="my-run">
      <ComicCover cover={r.cover} title={r.title} line={r.subtitle} sizes="112px" className="w-24 shrink-0 self-start shadow-md sm:w-28" />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-xl leading-tight [overflow-wrap:anywhere]">
            <Link href={`/comics/runs/${r.id}`} className={whole}>
              {r.title}
            </Link>
          </h3>
          {children && (
            <span className="relative z-20">
              <DeleteRun run={r} small />
            </span>
          )}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          <strong className="text-foreground">{RUN_STATUS[r.status].name}</strong>. {RUN_TYPES[r.type].name}, {r.issues} {r.issues === 1 ? "issue" : "issues"}
          {r.pulls > 0 && `, on ${r.pulls} pull ${r.pulls === 1 ? "list" : "lists"}`}
        </p>
        {children}
      </div>
    </li>
  );
}
