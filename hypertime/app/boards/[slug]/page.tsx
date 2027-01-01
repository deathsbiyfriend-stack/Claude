import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Pager, ThreadList } from "@/components/forum/thread-list";
import Link from "@/components/link";
import { EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { getBoard } from "@/lib/boards";
import { listThreads } from "@/lib/forum";
import { getViewer } from "@/lib/viewer";

export async function generateMetadata({ params }: PageProps<"/boards/[slug]">): Promise<Metadata> {
  const board = await getBoard((await params).slug);
  return board ? { title: board.name, description: board.about } : {};
}

export default async function BoardPage({ params, searchParams }: PageProps<"/boards/[slug]">) {
  const board = await getBoard((await params).slug);
  if (!board) notFound();
  const page = Math.max(1, Math.trunc(Number((await searchParams).page)) || 1);
  const viewer = await getViewer();
  const { threads, pages, total } = await listThreads(viewer, { category: board.slug, page });
  const start = (
    <Button asChild variant="gold">
      <Link href={`/threads/new?board=${board.slug}`}>Start a thread</Link>
    </Button>
  );

  return (
    <>
      <div className="relative isolate overflow-hidden bg-well">
        <div className="page relative z-10 flex min-h-60 flex-col justify-center gap-5 py-8 max-md:pt-40">
          <div className="max-w-md">
            <h1 className="display text-5xl sm:text-7xl">{board.name}</h1>
            <p className="mt-3 text-lg text-muted-foreground">{board.about}</p>
          </div>
          <div>{start}</div>
        </div>
        <div className="absolute inset-x-0 top-0 h-32 md:inset-y-0 md:left-[40%] md:h-auto md:[clip-path:polygon(0_0,100%_0,100%_100%,18%_100%)]" aria-hidden>
          <Image src={board.art} alt="" fill preload quality={88} sizes="(min-width: 768px) 60vw, 100vw" className="object-cover" />
        </div>
      </div>
      <div className="page pt-8 pb-16">
        {total === 0 ? (
          <EmptyState title={`Nobody has posted in ${board.name} yet`} action={start}>
            {board.inCharacter ? "Set the scene: where, when, and who walks in first." : "Say hello, or pitch the story you want to write."}
          </EmptyState>
        ) : threads.length === 0 ? (
          <EmptyState title="There is nothing on this page" action={<Link className="inline-link" href={`/boards/${board.slug}`}>Back to the first page</Link>} />
        ) : (
          <ThreadList threads={threads} viewerId={viewer?.id} />
        )}
        <Pager page={page} pages={pages} href={(p) => `/boards/${board.slug}?page=${p}`} />
      </div>
    </>
  );
}
