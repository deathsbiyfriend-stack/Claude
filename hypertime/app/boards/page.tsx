import type { Metadata } from "next";
import { BoardList } from "@/components/forum/board-list";
import Link from "@/components/link";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { boardOverview } from "@/lib/home";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Boards" };

export default async function BoardsPage() {
  const viewer = await getViewer();
  return (
    <div className="page pb-16">
      <PageHeader
        title="Boards"
        actions={
          <div className="flex flex-wrap gap-2">
            {viewer?.role === "ADMIN" && (
              <Button asChild variant="outline">
                <Link href="/admin?tab=boards">Add, edit or move boards</Link>
              </Button>
            )}
            {viewer && (
              <Button asChild variant="outline">
                <Link href="/threads/tracker">Your threads</Link>
              </Button>
            )}
            <Button asChild>
              <Link href="/threads/new">Start a thread</Link>
            </Button>
          </div>
        }
      >
        Most boards are places, where you post in character. The out-of-character ones are for plotting and everything else.
      </PageHeader>
      <BoardList boards={await boardOverview(viewer)} />
    </div>
  );
}
