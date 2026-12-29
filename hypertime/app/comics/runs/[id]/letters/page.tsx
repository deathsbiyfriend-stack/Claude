import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { LetterCard } from "@/components/comics/letter-box";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { letterBox } from "@/lib/comics/letters-page";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Letter box" };

export default async function LetterBox({ params }: PageProps<"/comics/runs/[id]/letters">) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=/comics/runs/${id}/letters`);
  const letters = z.uuid().safeParse(id).success ? await letterBox(viewer, id) : null;
  if (!letters) notFound();
  const { title } = await db.comicRun.findUniqueOrThrow({ where: { id }, select: { title: true } });
  const groups = [
    ["To read", letters.filter((l) => l.status === "SUBMITTED")],
    ["On the letters page", letters.filter((l) => l.status === "PUBLISHED")],
    ["Not printed", letters.filter((l) => l.status === "DECLINED")],
  ] as const;
  return (
    <div className="page pb-16">
      <PageHeader title="Letter box" actions={<Button asChild variant="outline"><Link href={`/comics/runs/${id}`}>Back to the comic</Link></Button>}>
        What readers wrote to {title}. Nothing is printed until you say so.
      </PageHeader>
      {letters.length === 0 && <EmptyState title="No letters yet">When somebody writes, you get a message.</EmptyState>}
      <div className="space-y-12">
        {groups.map(
          ([name, some]) =>
            some.length > 0 && (
              <section key={name}>
                <h2 className="mb-4 text-3xl">
                  {name} <span className="text-muted-foreground">{some.length}</span>
                </h2>
                <ul className="grid items-start gap-4 lg:grid-cols-2">
                  {some.map((l) => (
                    <LetterCard key={l.id + l.status + (l.response ?? "")} letter={l} />
                  ))}
                </ul>
              </section>
            ),
        )}
      </div>
    </div>
  );
}
