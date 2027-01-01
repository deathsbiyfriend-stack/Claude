import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";
import { CardsProvider } from "@/components/cards/cards-context";
import { PageHeader } from "@/components/page-header";
import { listBoards } from "@/lib/boards";
import { cardsFor } from "@/lib/cards/cards";
import { speakersFor } from "@/lib/npcs/speakers";
import { mayContinue } from "@/lib/threads/closing";
import { nextTitle } from "@/lib/threads/turns";
import { getViewer } from "@/lib/viewer";
import { ThreadForm } from "./thread-form";

export const metadata: Metadata = { title: "Start a thread" };

export default async function NewThreadPage({ searchParams }: PageProps<"/threads/new">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/threads/new");
  if (viewer.needsConfirm) redirect("/confirm");
  const { board, faction, continues } = await searchParams;
  // Gone, somebody else's or continued already: then it is a thread like any other.
  const [speakers, before] = await Promise.all([speakersFor(viewer), z.uuid().safeParse(continues).success ? mayContinue(viewer, continues as string).catch(() => null) : null]);
  const [boards, cards] = await Promise.all([listBoards(), cardsFor(speakers.map((s) => s.id), viewer)]);
  // Straight to a place they can post: in character once they have someone to post as.
  const start = boards.find((b) => b.slug === (before?.category ?? board)) ?? boards.find((b) => b.inCharacter === speakers.some((s) => !s.isSystemNpc)) ?? boards[0];

  return (
    <div className="page max-w-5xl pb-16">
      <PageHeader title={before ? "The next part" : "Start a thread"} />
      <CardsProvider cards={cards} live={{}}>
        <ThreadForm before={before && { id: before.id, title: before.title, next: nextTitle(before.title) }} speakers={speakers} boards={boards} initialBoard={start?.slug ?? ""} initialFaction={typeof faction === "string" ? faction : null} />
      </CardsProvider>
    </div>
  );
}
