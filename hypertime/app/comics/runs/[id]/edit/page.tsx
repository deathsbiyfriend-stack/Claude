import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { RunEditor } from "@/components/comics/run-editor";
import { OwnerBar } from "@/components/comics/run-tools";
import Link from "@/components/link";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { myCovers, runForEditor } from "@/lib/comics/read";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Edit your comic" };

export default async function EditRun({ params, searchParams }: PageProps<"/comics/runs/[id]/edit">) {
  const [{ id }, { cover }] = await Promise.all([params, searchParams]);
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=/comics/runs/${id}/edit`);
  const run = z.uuid().safeParse(id).success ? await runForEditor(id, viewer) : null;
  if (!run) notFound();
  const owner = { ...viewer, id: run.ownerId };
  const [covers, factions, imprints, finishes, waiting] = await Promise.all([
    myCovers(owner),
    db.faction.findMany({ orderBy: { name: "asc" }, select: { slug: true, name: true } }),
    db.comicSubImprint.findMany({ where: { ownerId: run.ownerId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.inventory.findMany({ where: { userId: run.ownerId, item: { cosmeticType: "COMIC" } }, select: { item: { select: { sku: true } } } }),
    db.comicLetter.count({ where: { runId: id, status: "SUBMITTED" } }),
  ]);
  return (
    <div className="page pb-16">
      <PageHeader title={run.title} className="pb-0" actions={<Button asChild variant="outline"><Link href={`/comics/runs/${id}`}>Look at it</Link></Button>} />
      <OwnerBar run={{ id, title: run.title, status: run.status, comment: run.comment, issues: run.issues.length, words: run.words, hidden: 0 }} waiting={waiting} admin={run.ownerId !== viewer.id} />
      <div className="mt-8">
        <RunEditor run={run} covers={covers} factions={factions} imprints={imprints} finishes={finishes.map((f) => f.item.sku)} picked={typeof cover === "string" && covers.some((c) => c.id === cover) ? cover : null} />
      </div>
    </div>
  );
}
