import { Check } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ComicCover } from "@/components/comics/cover";
import { PullButton } from "@/components/comics/pull-button";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { TimeAgo } from "@/components/time-ago";
import { Button } from "@/components/ui/button";
import { RUN_STATUS } from "@/lib/comics/kinds";
import { pullList } from "@/lib/comics/read";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Your pull list" };

export default async function PullsPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/me/pulls");
  const pulls = await pullList(viewer);
  return (
    <div className="page pb-16">
      <PageHeader title="Your pull list" actions={<Button asChild variant="outline"><Link href="/me/shelf">Your Long Box</Link></Button>}>
        The comics that are kept behind the counter for you. You get a message when a new issue is out.
      </PageHeader>
      {pulls.length === 0 ? (
        <EmptyState title="Nothing on your list" action={<Button asChild variant="gold"><Link href="/rack">Look at the rack</Link></Button>}>
          Open a comic and add it to your pull list. The next issue finds you.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {pulls.map((r) => (
            <li key={r.id} className="flex gap-5 rounded-md bg-card p-4" data-testid="pull">
              <Link href={`/comics/runs/${r.id}`} className="w-24 shrink-0 self-start outline-none focus-visible:ring-4 focus-visible:ring-ring sm:w-28" aria-hidden tabIndex={-1}>
                <ComicCover cover={r.cover} title={r.title} sizes="112px" className="shadow-md" />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col">
                <h2 className="text-2xl leading-tight [overflow-wrap:anywhere]">
                  <Link href={`/comics/runs/${r.id}`} className="hover:underline">
                    {r.title}
                  </Link>
                </h2>
                <p className="text-sm text-muted-foreground">
                  By {r.owner.username}. {RUN_STATUS[r.status].name}
                </p>
                <ul className="mt-3 space-y-1">
                  {r.newest.map((i) => (
                    <li key={i.id}>
                      <Link href={`/comics/runs/${r.id}/read?issue=${i.id}`} className="flex items-baseline gap-2 rounded-sm px-2 py-1 hover:bg-accent">
                        <strong>#{i.issueNumber}</strong>
                        <span className="min-w-0 flex-1 truncate">{i.title}</span>
                        {i.read ? <Check className="size-4 self-center text-good" aria-label="Read" /> : i.publishedAt && <span className="text-sm whitespace-nowrap text-muted-foreground"><TimeAgo date={i.publishedAt} /></span>}
                      </Link>
                    </li>
                  ))}
                </ul>
                <div className="mt-auto pt-3">
                  <PullButton runId={r.id} title={r.title} pulling size="sm" />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
