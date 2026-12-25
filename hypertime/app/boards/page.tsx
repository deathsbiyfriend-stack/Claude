import type { Metadata } from "next";
import Link from "next/link";
import { BoardList } from "@/components/forum/board-list";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { boardOverview } from "@/lib/home";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Boards" };

export default async function BoardsPage() {
  return (
    <div className="page pb-16">
      <PageHeader
        title="Boards"
        actions={
          <Button asChild>
            <Link href="/threads/new">Start a thread</Link>
          </Button>
        }
      >
        Each board is a place. Post in character on Earth and beyond, or out of character in Plotting and the Lounge.
      </PageHeader>
      <BoardList boards={await boardOverview(await getViewer())} />
    </div>
  );
}
