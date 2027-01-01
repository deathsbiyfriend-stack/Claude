import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { TrackerBoard } from "@/components/threads/tracker-board";
import { Button } from "@/components/ui/button";
import { isMod } from "@/lib/roles";
import { tracker } from "@/lib/threads/tracker";
import { count, TURNS } from "@/lib/threads/turns";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Your threads" };

export default async function TrackerPage({ searchParams }: PageProps<"/threads/tracker">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/threads/tracker");
  if (viewer.needsConfirm) redirect("/confirm");
  const [data, { character, show }] = await Promise.all([tracker(viewer), searchParams]);
  const { needs_response: mine, waiting_on: theirs } = data.totals;
  const start = (
    <Button asChild variant={data.threads.length > 0 ? "default" : "gold"}>
      <Link href="/threads/new">Start a thread</Link>
    </Button>
  );

  return (
    <div className="page pb-16">
      <PageHeader title="Your threads" actions={data.characters.length > 0 && data.threads.length > 0 && start}>
        {data.threads.length === 0
          ? "Every story your characters are in, and whose turn it is."
          : mine + theirs === 0
            ? `${count(data.characters.length, "character")}, and nobody is waiting for anybody.`
            : `It is your turn in ${mine === 0 ? "no threads" : count(mine, "thread")}, and somebody else’s in ${theirs === 0 ? "none" : theirs}.`}
      </PageHeader>
      {data.characters.length === 0 ? (
        <EmptyState
          title="You have no characters yet"
          action={
            <Button asChild variant="gold">
              <Link href="/characters/new">Create a character</Link>
            </Button>
          }
        >
          Make one, and every thread they write in shows up here.
        </EmptyState>
      ) : data.threads.length === 0 ? (
        <EmptyState
          title="No threads yet"
          action={
            <div className="flex flex-wrap gap-2">
              {start}
              <Button asChild variant="outline">
                <Link href="/boards">Find one to join</Link>
              </Button>
            </div>
          }
        >
          Join a thread or start one. It shows up here with your first post in character.
        </EmptyState>
      ) : (
        <TrackerBoard data={data} staff={isMod(viewer)} first={{ character: typeof character === "string" ? character : null, show: TURNS.find((t) => t === show) ?? null }} />
      )}
    </div>
  );
}
