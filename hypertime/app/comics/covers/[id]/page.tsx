import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { CoverStudio } from "@/components/comics/cover-studio";
import { PageHeader } from "@/components/page-header";
import { coverStudio } from "@/lib/comics/studio";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Cover Studio" };

export default async function EditCover({ params }: PageProps<"/comics/covers/[id]">) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=/comics/covers/${id}`);
  const studio = z.uuid().safeParse(id).success ? await coverStudio(viewer, { cover: id }) : null;
  if (!studio) notFound();
  return (
    <div className="page pb-16">
      <PageHeader title="Cover Studio">{studio.about ?? "This cover is not on anything yet. Put it on a comic from the comic's own page."}</PageHeader>
      <CoverStudio key={id} studio={studio} />
    </div>
  );
}
