import type { Metadata } from "next";
import { ComicCover } from "@/components/comics/cover";
import { Shelves } from "@/components/comics/shelves";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { listOrders } from "@/lib/comics/read";
import { cn } from "@/lib/utils";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Reading orders", description: "Which issue to read after which, from people who read them all." };

export default async function ReadingOrders() {
  const viewer = await getViewer();
  const { orders } = await listOrders(viewer);
  const make = (
    <Button asChild variant="gold">
      <Link href={viewer ? "/comics/reading-orders/new" : "/login?next=/comics/reading-orders/new"}>Make a reading order</Link>
    </Button>
  );
  return (
    <div className="page pb-16">
      <PageHeader title="Reading orders" className="pb-3" actions={make}>Which issue to read after which, from people who have read them all. The best voted ones stand first.</PageHeader>
      <Shelves here="/comics/reading-orders" />
      <div className="mt-8">
        {orders.length === 0 ? (
          <EmptyState title="Nobody has put the comics in order yet" action={make}>If you know where a new reader should start, make a list of it.</EmptyState>
        ) : (
          <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {orders.map((o) => (
              <li key={o.id} className={cn("relative flex flex-col gap-4 rounded-md bg-card p-5 transition-colors hover:bg-accent", o.isOfficial && "border-l-[6px] border-gold")} data-testid="order">
                <div className="flex h-24 gap-2 overflow-hidden sm:h-32" aria-hidden>
                  {o.covers.map((c) => (
                    <ComicCover key={c.id} cover={c.cover} title={c.runTitle} number={c.number} sizes="88px" className="h-full w-auto shrink-0 shadow-md" />
                  ))}
                  {o.issues > o.covers.length && <span className="grid w-12 shrink-0 place-items-center text-xl sm:w-16 font-bold text-muted-foreground">+{o.issues - o.covers.length}</span>}
                </div>
                <div>
                  <h2 className="text-2xl leading-tight [overflow-wrap:anywhere]">
                    <Link href={`/comics/reading-orders/${o.id}`} className="outline-none after:absolute after:inset-0 after:z-10 after:rounded-md focus-visible:after:ring-4 focus-visible:after:ring-ring">
                      {o.title}
                    </Link>
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {o.isOfficial && <strong className="text-gold-ink">Official. </strong>}
                    By {o.curator.username}. {o.issues} {o.issues === 1 ? "issue" : "issues"}
                    {o.up > 0 && `. Helped ${o.up} ${o.up === 1 ? "reader" : "readers"}`}
                    {o.read > 0 && `. You read ${o.read}`}
                  </p>
                  <p className="mt-2 line-clamp-3 leading-relaxed">{o.description}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
