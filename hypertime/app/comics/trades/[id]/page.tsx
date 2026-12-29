import { Check, Pencil } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, type CSSProperties } from "react";
import { z } from "zod";
import { ComicCover } from "@/components/comics/cover";
import { DeleteThing } from "@/components/comics/order-tools";
import { inkOn } from "@/components/comics/spines";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { issueName, readTime } from "@/lib/comics/kinds";
import { getTrade } from "@/lib/comics/read";
import { getViewer } from "@/lib/viewer";

const load = cache(async (id: string) => (z.uuid().safeParse(id).success ? getTrade(id, await getViewer()) : null));
export async function generateMetadata({ params }: PageProps<"/comics/trades/[id]">): Promise<Metadata> {
  const t = await load((await params).id);
  return t ? { title: t.title, description: t.backBlurb?.slice(0, 200) ?? undefined } : { title: "Book not found" };
}

export default async function TradePage({ params }: PageProps<"/comics/trades/[id]">) {
  const { id } = await params;
  const t = await load(id);
  if (!t) notFound();
  const read = t.entries.filter((e) => e.read).length;
  const all = t.entries.length > 0 && read === t.entries.length;
  const href = `/comics/trades/${id}/read`;
  const style = { "--back": t.spine.second, "--on-back": inkOn(t.spine.second), "--band": t.spine.accent, "--on-band": inkOn(t.spine.accent) } as CSSProperties;
  return (
    <div className="page pt-8 pb-16">
      <div className="cx-wrap" style={style} data-testid="book">
        <div className="cx-wrap-back">
          {t.backBlurb ? <p className="whitespace-pre-line">{t.backBlurb}</p> : <p>{t.title}. Volume {t.volumeNumber}.</p>}
          <p className="cx-wrap-foot">
            <b>Σ</b> Skepseis Comics
          </p>
        </div>
        <div className="cx-spine-back" aria-hidden>
          <b>{t.volumeNumber}</b>
          <span>{t.spineText || t.title}</span>
          <i>Σ</i>
        </div>
        <ComicCover cover={t.cover} title={t.title} line={t.subtitle} sizes="(min-width: 768px) 380px, 80vw" preload className="cx-wrap-front" />
      </div>
      <div className="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-[1fr_1.3fr]">
        <div>
          <h1 className="display text-5xl [overflow-wrap:anywhere]">{t.title}</h1>
          {t.subtitle && <p className="mt-2 text-2xl font-semibold text-gold-ink [overflow-wrap:anywhere]">{t.subtitle}</p>}
          <p className="mt-3 text-lg text-muted-foreground">
            Volume {t.volumeNumber}, put together by{" "}
            <Link href={`/u/${t.owner.username}`} className="inline-link">
              {t.owner.username}
            </Link>
            . {t.entries.length} {t.entries.length === 1 ? "issue" : "issues"}, {readTime(t.words).toLowerCase()}
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {t.entries.length > 0 && (
              <Button asChild variant="gold" size="lg">
                <Link href={href}>{all ? "Read it again" : t.mark ? "Go on reading" : "Read it"}</Link>
              </Button>
            )}
            {t.can.edit && (
              <>
                <Button asChild variant="outline" size="lg">
                  <Link href={`/comics/trades/${id}/edit`}>
                    <Pencil aria-hidden /> Edit
                  </Link>
                </Button>
                {t.cover && (
                  <Button asChild variant="outline" size="lg">
                    <Link href={`/comics/covers/${t.cover.id}`}>Cover Studio</Link>
                  </Button>
                )}
              </>
            )}
            {(t.can.edit || t.can.moderate) && (
              <DeleteThing name={t.title} at={`/api/comics/trades/${id}`} then="/comics/trades" why={!t.can.edit}>
                The book is gone for good. The issues in it stay where they are.
              </DeleteThing>
            )}
          </div>
        </div>
        <section aria-labelledby="contents">
          <h2 id="contents" className="mb-4 text-3xl">In this book</h2>
          <ol className="space-y-2">
            {t.entries.map((e) => (
              <li key={e.entryId} className="relative flex items-center gap-4 rounded-md bg-card p-2.5 transition-colors hover:bg-accent">
                <ComicCover cover={e.cover} title={e.runTitle} number={e.number} sizes="48px" className="w-12 shrink-0" />
                <div className="min-w-0 flex-1">
                  <Link href={`${href}?issue=${e.id}`} className="font-bold outline-none [overflow-wrap:anywhere] after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-4 focus-visible:after:ring-ring">
                    {issueName(e.runTitle, e.number)}
                  </Link>
                  {e.title && <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{e.title}</p>}
                </div>
                {e.read && <Check className="mr-2 size-5 text-good" aria-label="Read" />}
              </li>
            ))}
          </ol>
          {t.missing > 0 && <p className="mt-4 text-muted-foreground">{t.missing === 1 ? "One more issue is" : `${t.missing} more issues are`} off the rack, or for adults only.</p>}
        </section>
      </div>
    </div>
  );
}
