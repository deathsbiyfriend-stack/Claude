import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getBoard } from "@/lib/boards";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/viewer";
import { ThreadForm } from "./thread-form";

export const metadata: Metadata = { title: "Start a thread" };

export default async function NewThreadPage({ searchParams }: PageProps<"/threads/new">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/threads/new");
  if (viewer.needsConfirm) redirect("/confirm");
  const { board, faction } = await searchParams;
  const characters = await db.character.findMany({
    where: { userId: viewer.id, approved: true },
    orderBy: { stats: { total: "desc" } },
    select: { id: true, name: true, alias: true, portraitUrl: true, membership: { select: { faction: { select: { id: true, name: true } } } } },
  });
  const speakers = characters.map(({ membership, ...c }) => ({ ...c, faction: membership?.faction ?? null }));
  const chosen = typeof board === "string" ? getBoard(board)?.slug : undefined;

  return (
    <div className="page max-w-5xl pb-16">
      <PageHeader title="Start a thread" />
      <ThreadForm speakers={speakers} initialBoard={chosen ?? (speakers.length > 0 ? "metropolis" : "plotting")} initialFaction={typeof faction === "string" ? faction : null} />
    </div>
  );
}
