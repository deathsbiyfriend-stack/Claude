import type { Metadata } from "next";
import { ComicCover } from "@/components/comics/cover";
import { Shelves } from "@/components/comics/shelves";
import { Spines } from "@/components/comics/spines";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { listTrades } from "@/lib/comics/read";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Trade paperbacks", description: "Whole stories, bound in one book." };

export default async function Trades() {
  const viewer = await getViewer();
  const trades = await listTrades(viewer, { take: 120 });
  const make = (
    <Button asChild variant="gold">
      <Link href={viewer ? "/comics/trades/new" : "/login?next=/comics/trades/new"}>Bind a book</Link>
    </Button>
  );
  return (
    <div className="page pb-16">
      <PageHeader title="Trade paperbacks" className="pb-3" actions={make}>Whole stories, bound in one book, with a spine that looks good on a shelf.</PageHeader>
      <Shelves here="/comics/trades" />
      <div className="mt-8">
        {trades.length === 0 ? (
          <EmptyState title="The shelf is empty" action={make}>Bind issues of comics you worked on into a book. You design the cover, and write the back.</EmptyState>
        ) : (
          <>
            <Spines trades={trades} />
            <ul className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {trades.map((t) => (
                <li key={t.id} className="relative flex gap-4 rounded-md bg-card p-4 transition-colors hover:bg-accent" data-testid="trade">
                  <ComicCover cover={t.cover} title={t.title} line={t.subtitle} sizes="96px" className="w-24 shrink-0 self-start shadow-md" />
                  <div className="min-w-0">
                    <h2 className="text-xl leading-tight [overflow-wrap:anywhere]">
                      <Link href={`/comics/trades/${t.id}`} className="outline-none after:absolute after:inset-0 after:z-10 after:rounded-md focus-visible:after:ring-4 focus-visible:after:ring-ring">
                        {t.title}
                      </Link>
                    </h2>
                    {t.subtitle && <p className="mt-0.5 font-semibold [overflow-wrap:anywhere]">{t.subtitle}</p>}
                    <p className="mt-1 text-sm text-muted-foreground">
                      Volume {t.volumeNumber}, by {t.owner.username}. {t.issues} {t.issues === 1 ? "issue" : "issues"}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
