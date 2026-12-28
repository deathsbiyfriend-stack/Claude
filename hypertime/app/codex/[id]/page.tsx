import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { BLUR } from "@/components/avatar";
import { EntryTools } from "@/components/codex/entry-tools";
import Link from "@/components/link";
import { StatusTag } from "@/components/page-header";
import { Story } from "@/components/story";
import type { InfoboxRow } from "@/lib/codex";
import { categoryLabel } from "@/lib/codex-labels";
import { db } from "@/lib/db";
import { History } from "@/components/timeline/history";
import { eventsNaming } from "@/lib/timeline/read";
import { getViewer, isMod } from "@/lib/viewer";

const load = cache(async (id: string) => {
  if (!z.uuid().safeParse(id).success) return null;
  const [entry, viewer] = await Promise.all([db.codexEntry.findUnique({ where: { id }, include: { importedBy: { select: { username: true } } } }), getViewer()]);
  return entry && (entry.moderationStatus === "APPROVED" || isMod(viewer)) ? entry : null;
});

export async function generateMetadata({ params }: PageProps<"/codex/[id]">): Promise<Metadata> {
  const entry = await load((await params).id);
  return entry ? { title: entry.title, description: entry.summary.slice(0, 160) } : {};
}

export default async function CodexEntryPage({ params }: PageProps<"/codex/[id]">) {
  const [entry, viewer] = await Promise.all([params.then((p) => load(p.id)), getViewer()]);
  if (!entry) notFound();
  const events = await eventsNaming(entry.title);
  const infobox = entry.infobox as unknown as InfoboxRow[];

  return (
    <div className="page pt-8 pb-16">
      <Link href="/codex" className="inline-link font-semibold">
        Codex
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
        <h1 className="display text-5xl [overflow-wrap:anywhere] sm:text-7xl">{entry.title}</h1>
        {entry.moderationStatus !== "APPROVED" && <StatusTag status={entry.moderationStatus} label={entry.moderationStatus === "PENDING" ? "Draft" : "Denied"} />}
      </div>

      <div className="mt-8 grid grid-cols-1 gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-8">
          {isMod(viewer) && (
            <EntryTools entry={{ id: entry.id, title: entry.title, category: entry.category, summary: entry.summary, content: entry.content, annotation: entry.annotation, pending: entry.moderationStatus === "PENDING" }} />
          )}
          {entry.annotation && (
            <section className="rounded-md bg-gold px-5 py-4 text-[#0b1437]">
              <h2 className="text-xl">House ruling</h2>
              <p className="mt-1 text-[1.0625rem] leading-relaxed whitespace-pre-line">{entry.annotation}</p>
            </section>
          )}
          <Story>{entry.content}</Story>
          <History title="Appears in" events={events} />
          {entry.sourceUrl && (
            <p className="max-w-[68ch] border-t pt-5 text-sm text-muted-foreground">
              Adapted from{" "}
              <a className="inline-link" href={entry.sourceUrl}>
                {entry.title}
              </a>{" "}
              on the DC Database wiki, by its contributors, under{" "}
              <a className="inline-link" href="https://creativecommons.org/licenses/by-sa/3.0/">
                CC BY-SA
              </a>
              . Shortened and reformatted here.
            </p>
          )}
        </div>
        <aside className="max-lg:order-first">
          {entry.imageUrl && (
            <div className="relative aspect-[4/5] w-full overflow-hidden rounded-md bg-well max-lg:aspect-[16/10]">
              <Image src={entry.imageUrl} alt="" fill preload sizes="(min-width: 1024px) 320px, 100vw" placeholder="blur" blurDataURL={BLUR} className="object-cover object-top" />
            </div>
          )}
          <dl className="mt-5 space-y-3">
            <div>
              <dt className="text-sm text-muted-foreground">Filed under</dt>
              <dd className="font-semibold">{categoryLabel(entry.category)}</dd>
            </div>
            {infobox.map((row) => (
              <div key={row.label}>
                <dt className="text-sm text-muted-foreground">{row.label}</dt>
                <dd className="font-semibold [overflow-wrap:anywhere]">{row.value}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>
    </div>
  );
}
