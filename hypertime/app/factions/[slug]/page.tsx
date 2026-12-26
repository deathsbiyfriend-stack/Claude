import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { cache } from "react";
import { BLUR, Portrait } from "@/components/avatar";
import { toLoadout } from "@/components/cosmetics";
import { JoinPanel } from "@/components/factions/join-panel";
import { ThreadList } from "@/components/forum/thread-list";
import Link from "@/components/link";
import { EmptyState } from "@/components/page-header";
import { RankBadge } from "@/components/rank-badge";
import { Story } from "@/components/story";
import { Button } from "@/components/ui/button";
import { listRoster } from "@/lib/characters";
import { db } from "@/lib/db";
import { listThreads } from "@/lib/forum";
import { cn } from "@/lib/utils";
import { getViewer } from "@/lib/viewer";

const load = cache((slug: string) => db.faction.findUnique({ where: { slug } }));

export async function generateMetadata({ params }: PageProps<"/factions/[slug]">): Promise<Metadata> {
  const faction = await load((await params).slug);
  return faction ? { title: faction.name, description: faction.motto } : {};
}

export default async function FactionPage({ params }: PageProps<"/factions/[slug]">) {
  const faction = await load((await params).slug);
  if (!faction) notFound();
  const viewer = await getViewer();
  const [members, { threads }, mine] = await Promise.all([
    listRoster({ faction: faction.slug }),
    listThreads(viewer, { factionId: faction.id, pageSize: 10 }),
    viewer ? db.character.findMany({ where: { userId: viewer.id, approved: true }, orderBy: { name: "asc" }, include: { membership: { include: { faction: { select: { id: true, name: true } } } } } }) : [],
  ]);
  const faces = members.filter((c) => c.portraitUrl).slice(0, 3);
  const inside = mine.some((c) => c.membership?.factionId === faction.id);

  return (
    <>
      <div className="relative overflow-hidden bg-well">
        <div className="absolute inset-y-0 right-0 w-[52%] max-md:hidden" aria-hidden>
          <span className="absolute inset-0 [clip-path:polygon(0_0,100%_0,100%_100%,24%_100%)]" style={{ background: faction.color }} />
          {faces.length > 0 && (
            <div className="absolute inset-0 left-4 flex gap-1 [clip-path:polygon(0_0,100%_0,100%_100%,24%_100%)]">
              {faces.map((c) => (
                <span key={c.id} className="relative h-full flex-1">
                  <Image src={c.portraitUrl!} alt="" fill sizes="(min-width: 768px) 30vw, 1px" quality={88} placeholder="blur" blurDataURL={BLUR} className="object-cover object-[50%_25%]" />
                </span>
              ))}
            </div>
          )}
        </div>
        <span className="absolute inset-y-0 right-0 w-3 md:hidden" style={{ background: faction.color }} aria-hidden />
        <div className="page relative py-14 sm:py-20">
          <h1 className="display text-5xl sm:text-7xl md:max-w-[48%]">{faction.name}</h1>
          <p className="mt-3 text-xl text-muted-foreground md:max-w-[46%]">{faction.motto}</p>
        </div>
      </div>
      <div className={cn("page grid gap-x-14 gap-y-12 pt-10 pb-16", mine.length > 0 && "lg:grid-cols-[minmax(0,1fr)_21rem]")}>
        <div className="min-w-0 space-y-12">
          <Story>{faction.about}</Story>
          <section>
            <h2 className="mb-4 text-3xl">Members</h2>
            {members.length === 0 ? (
              <EmptyState title="Nobody has joined yet">Any approved character can be the first.</EmptyState>
            ) : (
              <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]">
                {members.map((c) => (
                  <li key={c.id}>
                    <Link href={`/characters/${c.id}`} className="group block">
                      <Portrait src={c.portraitUrl} name={c.name} loadout={toLoadout(c.cosmetics)} className="w-full transition-transform group-hover:-translate-y-1" sizes="(min-width: 640px) 200px, 45vw" />
                      <span className="mt-2 block truncate text-xl leading-tight font-extrabold [font-stretch:80%] group-hover:underline">{c.alias || c.name}</span>
                    </Link>
                    {c.stats && (
                      <p className="mt-1.5 flex items-center gap-2.5">
                        <RankBadge rank={c.stats.rank} />
                        <span className="num font-bold">{c.stats.total}</span>
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-3xl">Threads</h2>
              {inside && (
                <Button asChild variant="outline">
                  <Link href={`/threads/new?faction=${faction.id}`}>Start one for the faction</Link>
                </Button>
              )}
            </div>
            {threads.length === 0 ? <p className="text-lg text-muted-foreground">No threads for this faction yet.</p> : <ThreadList threads={threads} showBoard />}
          </section>
        </div>
        {mine.length > 0 && (
          <aside>
            <JoinPanel faction={{ id: faction.id, name: faction.name }} characters={mine.map((c) => ({ id: c.id, name: c.alias || c.name, portraitUrl: c.portraitUrl, factionId: c.membership?.factionId ?? null, factionName: c.membership?.faction.name ?? null }))} />
          </aside>
        )}
      </div>
    </>
  );
}
