import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CardsProvider } from "@/components/cards/cards-context";
import { PageHeader } from "@/components/page-header";
import { listBoards } from "@/lib/boards";
import { cardsFor } from "@/lib/cards/cards";
import { speakersFor } from "@/lib/npcs/speakers";
import { getViewer } from "@/lib/viewer";
import { ThreadForm } from "./thread-form";

export const metadata: Metadata = { title: "Start a thread" };

export default async function NewThreadPage({ searchParams }: PageProps<"/threads/new">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/threads/new");
  if (viewer.needsConfirm) redirect("/confirm");
  const { board, faction } = await searchParams;
  const speakers = await speakersFor(viewer);
  const [boards, cards] = await Promise.all([listBoards(), cardsFor(speakers.map((s) => s.id), viewer)]);
  // Straight to a place they can post: in character once they have someone to post as.
  const start = boards.find((b) => b.slug === board) ?? boards.find((b) => b.inCharacter === speakers.some((s) => !s.isSystemNpc)) ?? boards[0];

  return (
    <div className="page max-w-5xl pb-16">
      <PageHeader title="Start a thread" />
      <CardsProvider cards={cards} live={{}}>
        <ThreadForm speakers={speakers} boards={boards} initialBoard={start?.slug ?? ""} initialFaction={typeof faction === "string" ? faction : null} />
      </CardsProvider>
    </div>
  );
}
