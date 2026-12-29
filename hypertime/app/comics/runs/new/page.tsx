import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";
import { NewRun } from "@/components/comics/new-run";
import { PageHeader } from "@/components/page-header";
import { fromTemplate } from "@/lib/comics/cover-design";
import { factsFor } from "@/lib/comics/print";
import { threadToAdapt } from "@/lib/comics/read";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Make a comic" };

export default async function NewComic({ searchParams }: PageProps<"/comics/runs/new">) {
  const { thread } = await searchParams;
  const id = typeof thread === "string" && z.uuid().safeParse(thread).success ? thread : null;
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/comics/runs/new${id ? `?thread=${id}` : ""}`)}`);
  if (viewer.needsConfirm) redirect("/confirm");
  const [first, factions, imprints, facts] = await Promise.all([
    id ? threadToAdapt(viewer, id) : null,
    db.faction.findMany({ orderBy: { name: "asc" }, select: { slug: true, name: true } }),
    db.comicSubImprint.findMany({ where: { ownerId: viewer.id }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    factsFor(fromTemplate("SILVER", { title: "" }), null, null, "new"),
  ]);
  return (
    <div className="page pb-16">
      <PageHeader title="Make a comic">You have written the story already. This turns it into something with a cover, balloons and a letters page.</PageHeader>
      <NewRun first={first} factions={factions} imprints={imprints} facts={{ ...facts, credits: `Written by ${viewer.username}` }} />
    </div>
  );
}
