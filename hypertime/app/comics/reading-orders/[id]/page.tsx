import { Check } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { ComicCover } from "@/components/comics/cover";
import { HelpfulVote, OrderTools } from "@/components/comics/order-tools";
import Link from "@/components/link";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { issueName, readTime } from "@/lib/comics/kinds";
import { getOrder } from "@/lib/comics/read";
import { getViewer } from "@/lib/viewer";

const load = cache(async (id: string) => (z.uuid().safeParse(id).success ? getOrder(id, await getViewer()) : null));
export async function generateMetadata({ params }: PageProps<"/comics/reading-orders/[id]">): Promise<Metadata> {
  const order = await load((await params).id);
  return order ? { title: order.title, description: order.description.slice(0, 200) } : { title: "Reading order not found" };
}

export default async function OrderPage({ params }: PageProps<"/comics/reading-orders/[id]">) {
  const { id } = await params;
  const o = await load(id);
  if (!o) notFound();
  const words = o.entries.reduce((n, e) => n + e.words, 0);
  const read = o.entries.filter((e) => e.read).length;
  const all = o.entries.length > 0 && read === o.entries.length;
  const href = `/comics/reading-orders/${id}/read`;
  return (
    <div className="page pb-16">
      <PageHeader title={o.title} actions={<OrderTools order={o} />}>
        <p className="whitespace-pre-line [overflow-wrap:anywhere]">{o.description}</p>
        <p className="mt-3 text-base">
          {o.isOfficial && <span className="mr-2 inline-flex h-6 items-center rounded-sm bg-gold px-2 align-middle text-[0.8125rem] font-bold text-(--on-gold)">Official reading order</span>}
          Put in order by{" "}
          <Link href={`/u/${o.curator.username}`} className="inline-link">
            {o.curator.username}
          </Link>
          . {o.entries.length} {o.entries.length === 1 ? "issue" : "issues"}, {readTime(words).toLowerCase()}
        </p>
      </PageHeader>
      <div className="mb-10 flex flex-wrap items-center justify-between gap-4 rounded-md bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-4">
          {o.entries.length > 0 && (
            <Button asChild variant="gold" size="lg">
              <Link href={href}>{all ? "Read it all again" : read > 0 || o.mark ? "Go on reading" : "Start reading"}</Link>
            </Button>
          )}
          {read > 0 && (
            <p className="font-semibold">
              {all ? "You have read all of it." : `You have read ${read} of ${o.entries.length}.`}
            </p>
          )}
        </div>
        <HelpfulVote id={id} vote={o.vote} up={o.up} down={o.down} may={o.can.vote} />
      </div>
      <ol className="cx-route" data-testid="route">
        {o.entries.map((e, i) => (
          <li key={e.entryId} data-read={e.read || undefined}>
            <span className="cx-stop" aria-hidden>{e.read ? <Check className="size-5" /> : i + 1}</span>
            <div className="relative flex gap-4 rounded-md bg-card p-3 transition-colors hover:bg-accent sm:gap-5 sm:p-4">
              <ComicCover cover={e.cover} title={e.runTitle} number={e.number} line={e.title} sizes="96px" className="w-16 shrink-0 self-start shadow-md sm:w-24" />
              <div className="min-w-0 py-0.5">
                <h2 className="text-xl leading-tight [overflow-wrap:anywhere]">
                  <Link href={`${href}?issue=${e.id}`} className="outline-none after:absolute after:inset-0 after:z-10 after:rounded-md focus-visible:after:ring-4 focus-visible:after:ring-ring">
                    {issueName(e.runTitle, e.number)}
                  </Link>
                </h2>
                {e.title && <p className="font-semibold text-muted-foreground [overflow-wrap:anywhere]">{e.title}</p>}
                {e.note && <p className="cx-note">{e.note}</p>}
                <p className="mt-2 text-sm text-muted-foreground">
                  {readTime(e.words)}
                  {e.read && ". Read"}
                </p>
              </div>
            </div>
          </li>
        ))}
      </ol>
      {o.missing > 0 && <p className="mt-6 text-muted-foreground">{o.missing === 1 ? "One more issue is" : `${o.missing} more issues are`} in this list that you cannot read: {o.missing === 1 ? "it is" : "they are"} off the rack, or for adults only.</p>}
    </div>
  );
}
