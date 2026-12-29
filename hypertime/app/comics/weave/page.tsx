import type { Metadata } from "next";
import { Shelves } from "@/components/comics/shelves";
import { WeaveBoard } from "@/components/comics/weave";
import { EmptyState, PageHeader } from "@/components/page-header";
import { getWeave } from "@/lib/comics/weave";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "The Continuity Weave", description: "How the comics hang together: who is in both, what history they share, and where they cross over." };

export default async function WeavePage({ searchParams }: PageProps<"/comics/weave">) {
  const { run } = await searchParams;
  const weave = await getWeave(await getViewer());
  const first = typeof run === "string" && weave.nodes.some((n) => n.id === run) ? run : null;
  return (
    <div className="page pb-16">
      <PageHeader title="The Continuity Weave" className="pb-3">Every comic on the rack, and the threads between them.</PageHeader>
      <Shelves here="/comics/weave" />
      <div className="mt-6">{weave.nodes.length === 0 ? <EmptyState title="Nothing hangs here yet">When the first comics are on the rack, this board shows what they have to do with each other.</EmptyState> : <WeaveBoard weave={weave} first={first} />}</div>
    </div>
  );
}
