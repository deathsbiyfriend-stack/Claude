import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { CoverStudio } from "@/components/comics/cover-studio";
import { PageHeader } from "@/components/page-header";
import { coverStudio } from "@/lib/comics/studio";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Cover Studio" };

export default async function NewCover({ searchParams }: PageProps<"/comics/covers/new">) {
  const asked = await searchParams;
  const one = (key: string) => (typeof asked[key] === "string" && z.uuid().safeParse(asked[key]).success ? asked[key] : undefined);
  const at = { run: one("run"), issue: one("issue"), trade: one("trade"), variant: asked.variant === "1" };
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/comics/covers/new?${new URLSearchParams(Object.entries(at).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : v ? [[k, "1"]] : [])))}`)}`);
  if (viewer.needsConfirm) redirect("/confirm");
  const studio = await coverStudio(viewer, at);
  if (!studio) notFound();
  return (
    <div className="page pb-16">
      <PageHeader title="Cover Studio">{studio.about ?? "Start from a template, and change anything on it."}</PageHeader>
      <CoverStudio studio={studio} />
    </div>
  );
}
