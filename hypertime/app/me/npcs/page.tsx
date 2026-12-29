import { ChevronDown, Pencil, Palette } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Portrait } from "@/components/avatar";
import { CastGrid } from "@/components/characters/cast-grid";
import { NpcTag } from "@/components/characters/npc-tag";
import { DeleteNpc, RestoreNpc } from "@/components/characters/npc-tools";
import Link from "@/components/link";
import { EmptyState, PageHeader, StatusTag } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { cardsFor } from "@/lib/cards/cards";
import { myCast } from "@/lib/npcs/cast";
import { daysToRestore, FORUM_NPCS, npcCountCap, rangeWords, restorable } from "@/lib/npcs/limits";
import { getViewer, isMod } from "@/lib/viewer";

export const metadata: Metadata = { title: "Your NPCs" };

export default async function MyNpcsPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/me/npcs");
  if (viewer.needsConfirm) redirect("/confirm");
  const { room, trusted, cast, deleted, forum } = await myCast(viewer);
  const staff = isMod(viewer);
  const cards = await cardsFor([...cast, ...forum].map((c) => c.id), viewer);
  const { count, cap, strongest, range } = room;
  const full = count >= cap;
  const start = (
    <Button asChild variant="gold">
      <Link href="/characters/new?npc=1">New NPC</Link>
    </Button>
  );
  type Npc = (typeof cast)[number];
  const tools = (c: Npc) => (
    <div className="space-y-2">
      <div className="flex gap-1.5">
        <Button asChild variant="outline" className="min-w-0 flex-1 px-2.5">
          <Link href={`/characters/${c.id}/edit`} aria-label={`Edit ${c.alias || c.name}`}>
            <Pencil /> Edit
          </Link>
        </Button>
        <Button asChild variant="outline" size="icon" title="Their card">
          <Link href={`/characters/${c.id}/card`} aria-label={`Design ${c.alias || c.name}’s card`}>
            <Palette />
          </Link>
        </Button>
        <DeleteNpc npc={{ id: c.id, name: c.alias || c.name }} small />
      </div>
      {/* Under the buttons, so that those stay in one line across the page. */}
      {c.moderationStatus !== "APPROVED" && <StatusTag status={c.moderationStatus} />}
      {c.moderationStatus === "DENIED" && c.modComment && <p className="line-clamp-4 text-sm [overflow-wrap:anywhere]">{c.modComment}</p>}
    </div>
  );
  const grid = (list: Npc[], under: (c: Npc) => React.ReactNode) => <CastGrid cast={list.flatMap((c) => (cards[c.id] ? [{ view: cards[c.id], under: under(c) }] : []))} />;

  return (
    <div className="page pb-16">
      <PageHeader
        title={
          <>
            Your NPCs{" "}
            <span className="num whitespace-nowrap text-muted-foreground">
              ({count} / {cap})
            </span>
          </>
        }
        actions={(staff || (strongest && !full)) && cast.length > 0 && start}
      >
        {range && strongest ? (
          <>
            The supporting cast for your stories. Each of them has {rangeWords(range)} points, because your strongest character, {strongest.name}, has {strongest.total}.{" "}
            {full && cap < npcCountCap(3) ? (
              <>
                You have no room for more. Delete somebody, or{" "}
                <Link href="/boost" className="inline-link">
                  boost the Discord server
                </Link>
                .
              </>
            ) : trusted ? (
              "New ones go up at once."
            ) : (
              "A moderator reads new ones first."
            )}
          </>
        ) : (
          "The supporting cast for your stories: a butler, an informant, a villain’s right hand."
        )}
      </PageHeader>

      {cast.length === 0 ? (
        strongest || staff ? (
          <EmptyState title="No NPCs yet" action={start}>
            Create supporting cast for your stories.
          </EmptyState>
        ) : (
          <EmptyState
            title="You need at least one approved character first"
            action={
              <Button asChild variant="gold">
                <Link href="/characters/new">Create a character</Link>
              </Button>
            }
          >
            How strong your NPCs can be follows from the characters you play.
          </EmptyState>
        )
      ) : (
        grid(cast, tools)
      )}

      {deleted.length > 0 && (
        <details className="group mt-12" data-testid="deleted">
          <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-sm text-2xl font-extrabold [font-stretch:84%] outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/60 [&::-webkit-details-marker]:hidden">
            <ChevronDown className="size-5 -rotate-90 transition-transform group-open:rotate-0" aria-hidden />
            Recently deleted <span className="num font-bold text-muted-foreground">({deleted.length})</span>
          </summary>
          <ul className="mt-4 max-w-3xl space-y-1.5">
            {deleted.map((c) => {
              // Somebody whose NPC an admin deleted has to ask the staff.
              const theirs = c.isSystemNpc || staff || !c.deletedById || c.deletedById === viewer.id;
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-md bg-card p-3 pr-4">
                  <span className="grayscale">
                    <Portrait src={c.portraitUrl} name={c.name} className="w-12" sizes="48px" />
                  </span>
                  <div className="min-w-0 flex-1 basis-52">
                    <p className="font-bold [overflow-wrap:anywhere]">
                      {c.alias || c.name} {c.isSystemNpc && <NpcTag forum className="ml-1" />}
                    </p>
                    <p className="text-sm text-muted-foreground">{theirs ? restorable(daysToRestore(c.droppedAt!)) : "An admin deleted them. Ask the staff if you want them back."}</p>
                    {c.deletionReason && <p className="mt-0.5 text-sm [overflow-wrap:anywhere]">{c.deletionReason}</p>}
                  </div>
                  {theirs && <RestoreNpc npc={{ id: c.id, name: c.alias || c.name, droppedAt: c.droppedAt }} />}
                </li>
              );
            })}
          </ul>
        </details>
      )}

      {forum.length > 0 && (
        <section className="mt-14">
          <h2 className="text-3xl">The forum&rsquo;s NPCs</h2>
          <p className="mt-1.5 mb-5 max-w-prose text-lg text-muted-foreground">{FORUM_NPCS}</p>
          {grid(forum, staff ? tools : () => null)}
        </section>
      )}
    </div>
  );
}
