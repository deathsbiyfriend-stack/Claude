import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CardsProvider } from "@/components/cards/cards-context";
import { FileView } from "@/components/nemesis/bits";
import { NewFightForm } from "@/components/nemesis/new-fight";
import { PageHeader } from "@/components/page-header";
import { listBoards } from "@/lib/boards";
import { cardsFor } from "@/lib/cards/cards";
import { arenaBy } from "@/lib/nemesis/arenas";
import { openFile } from "@/lib/nemesis/file";
import { nemesisOf } from "@/lib/nemesis/nemesis";
import { heroesToCall } from "@/lib/nemesis/read";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Open a boss fight" };

export default async function NewFightPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/nemesis/fights/new");
  if (viewer.needsConfirm) redirect("/confirm");
  const mine = await nemesisOf(viewer.id);
  if (mine?.fight) redirect(`/threads/${mine.fight.threadId}#fight`);
  // Anything that is still missing is told on their own card there, with the way to it.
  if (!mine?.file || mine.status !== "APPROVED" || mine.problems.length > 0 || !mine.character.approved) redirect(mine ? "/nemesis" : "/nemesis/build");
  const [boards, cards, callable, arena] = await Promise.all([listBoards(), cardsFor([mine.character.id], viewer), heroesToCall(viewer), arenaBy(mine.file.arena)]);
  return (
    <div className="page max-w-5xl pb-16">
      <PageHeader title="Open a boss fight">It begins as a thread, with {mine.character.name} speaking first. Heroes join there, and the fight starts when you say so.</PageHeader>
      <CardsProvider cards={cards} live={{}}>
        <NewFightForm nemesis={mine.character} tier={mine.file.tier} boards={boards.filter((b) => b.inCharacter)} callable={callable} />
      </CardsProvider>
      <details className="mt-8 rounded-md bg-card px-5 py-4">
        <summary className="cursor-pointer font-semibold hover:underline">Read their threat file again</summary>
        <FileView file={openFile(mine.file)} arena={arena} className="mt-5 pb-2" />
      </details>
    </div>
  );
}
