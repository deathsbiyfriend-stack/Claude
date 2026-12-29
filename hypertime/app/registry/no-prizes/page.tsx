import type { Metadata } from "next";
import { UserAvatar } from "@/components/avatar";
import { Shelves } from "@/components/comics/shelves";
import { Pager } from "@/components/forum/thread-list";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { TimeAgo } from "@/components/time-ago";
import { Button } from "@/components/ui/button";
import { COMICS, issueName } from "@/lib/comics/kinds";
import { noPrizes, type NoPrizeRow } from "@/lib/comics/read";
import { cn } from "@/lib/utils";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "No-Prizes", description: "Everybody who found a real mistake in a comic, and what they won for it: nothing." };

const WORDS = { SUBMITTED: "With the moderators", VERIFIED: "Awarded", DECLINED: "Not this time" } as const;

export default async function NoPrizes({ searchParams }: PageProps<"/registry/no-prizes">) {
  const viewer = await getViewer();
  const page = Math.min(500, Math.max(1, Math.floor(Number((await searchParams).page)) || 1));
  const found = await noPrizes(viewer, page);
  const left = Math.max(0, COMICS.noPrizesPerMonth - found.sent);
  return (
    <div className="page pb-16">
      <PageHeader title="No-Prizes" className="pb-3">For finding a real mistake in a comic you get an envelope. There is nothing in it. People have framed them.</PageHeader>
      <Shelves here="/registry/no-prizes" />
      <div className="mt-8 grid items-start gap-x-10 gap-y-12 lg:grid-cols-[1fr_20rem]">
        <div>
          {found.rows.length === 0 ? (
            <EmptyState title="Nobody has won nothing yet" action={<Button asChild variant="outline"><Link href="/rack">Look at the rack</Link></Button>}>
              Open a comic, find a cape in the wrong colour, and press &ldquo;Spot a mistake&rdquo;.
            </EmptyState>
          ) : (
            <ul className="space-y-5">
              {found.rows.map((r) => (
                <li key={r.id} className="cx-certificate" data-testid="no-prize">
                  <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
                    <UserAvatar user={r.reporter} size={36} />
                    <Link href={`/u/${r.reporter.username}`} className="text-xl font-extrabold hover:underline">
                      {r.reporter.username}
                    </Link>
                    {r.awardedAt && <TimeAgo date={r.awardedAt} />}
                  </p>
                  <p className="mt-3 whitespace-pre-line [overflow-wrap:anywhere]">{r.description}</p>
                  {r.explanation && <p className="mt-2 border-l-4 border-[#c8102e] pl-3 whitespace-pre-line italic [overflow-wrap:anywhere]">{r.explanation}</p>}
                  <p className="mt-3 text-sm font-semibold">
                    In <Where row={r} />
                  </p>
                </li>
              ))}
            </ul>
          )}
          <Pager page={page} pages={found.pages} href={(p) => `/registry/no-prizes?page=${p}`} />
        </div>
        <aside className="space-y-10">
          {found.best.length > 0 && (
            <section>
              <h2 className="mb-3 text-2xl">Sharpest eyes</h2>
              <ol className="space-y-2">
                {found.best.map((b) => (
                  <li key={b.id} className="flex items-center gap-3 rounded-md bg-card p-2.5">
                    <UserAvatar user={b} size={36} />
                    <Link href={`/u/${b.username}`} className="min-w-0 flex-1 truncate font-bold hover:underline">
                      {b.username}
                    </Link>
                    <span className="num text-lg">{b.count}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {viewer && (
            <section>
              <h2 className="text-2xl">What you sent in</h2>
              <p className="mb-3 text-muted-foreground">{left === 0 ? "You have sent in all you can this month." : `You can send in ${left} more this month.`}</p>
              <ul className="space-y-2">
                {found.mine.map((r) => (
                  <li key={r.id} className="rounded-md bg-card p-3.5" data-testid="my-no-prize">
                    <p className={cn("text-sm font-bold", r.status === "VERIFIED" ? "text-gold-ink" : "text-muted-foreground")}>{WORDS[r.status]}</p>
                    <p className="line-clamp-3 [overflow-wrap:anywhere]">{r.description}</p>
                    {r.modComment && <p className="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">{r.modComment}</p>}
                    <p className="mt-1 text-sm">
                      <Where row={r} />
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

const Where = ({ row: r }: { row: NoPrizeRow }) => (
  <Link href={r.issue ? `/comics/runs/${r.run.id}/read?issue=${r.issue.id}` : `/comics/runs/${r.run.id}`} className="underline underline-offset-2 [overflow-wrap:anywhere]">
    {r.issue ? issueName(r.run.title, r.issue.issueNumber) : r.run.title}
  </Link>
);
