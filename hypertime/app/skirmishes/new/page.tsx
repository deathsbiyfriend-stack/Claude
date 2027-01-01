import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";
import { CardsProvider } from "@/components/cards/cards-context";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { NewSkirmishForm } from "@/components/skirmish/new-form";
import { Button } from "@/components/ui/button";
import { listBoards } from "@/lib/boards";
import { cardsFor } from "@/lib/cards/cards";
import { db } from "@/lib/db";
import { visibleThreads } from "@/lib/forum";
import { peopleToAsk, peopleToBring, rematchOf } from "@/lib/skirmish/read";
import { versus } from "@/lib/skirmish/words";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Open a skirmish" };
const uuid = (v: unknown) => (z.uuid().safeParse(v).success ? (v as string) : null);

export default async function NewSkirmishPage({ searchParams }: PageProps<"/skirmishes/new">) {
  const query = await searchParams;
  const viewer = await getViewer();
  const [threadId, rematchId] = [uuid(query.thread), uuid(query.rematch)];
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/skirmishes/new${rematchId ? `?rematch=${rematchId}` : threadId ? `?thread=${threadId}` : ""}`)}`);
  if (viewer.needsConfirm) redirect("/confirm");
  const [boards, mine, askable, rematch] = await Promise.all([listBoards(), peopleToBring(viewer.id), peopleToAsk(viewer), rematchId ? rematchOf(viewer, rematchId) : null]);
  const at = rematch?.threadId ?? threadId;
  const thread = at ? await db.thread.findFirst({ where: { id: at, locked: false, ...visibleThreads(viewer) }, select: { id: true, title: true, encounters: { where: { status: { in: ["CHALLENGED", "ACTIVE"] } }, take: 1, select: { id: true } } } }) : null;
  // A thread has one fight at a time.
  if (thread?.encounters.length) redirect(`/threads/${thread.id}#fight`);
  const cards = await cardsFor(mine.map((c) => c.id), viewer);
  return (
    <div className="page max-w-5xl pb-16">
      <PageHeader title={rematch ? "Ask for a rematch" : "Open a skirmish"}>
        {rematch ? `${versus(rematch.names)}, once more. The same people are asked again, and you can change anything before you open it.` : "Two sides, up to four people on each. It happens in a thread, and it begins when you say so."}
      </PageHeader>
      {mine.length === 0 ? (
        <EmptyState
          title="You need somebody to fight with"
          action={
            <Button asChild>
              <Link href="/characters/new">Make a character</Link>
            </Button>
          }
        >
          A character has to be approved first. After that they can fight, and so can your NPCs.
        </EmptyState>
      ) : (
        <CardsProvider cards={cards} live={{}}>
          <NewSkirmishForm mine={mine} boards={boards.filter((b) => b.inCharacter)} askable={askable} place={thread && { id: thread.id, title: thread.title }} rematch={rematch} />
        </CardsProvider>
      )}
    </div>
  );
}
