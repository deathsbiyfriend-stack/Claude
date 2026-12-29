import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { InteriorStudio } from "@/components/comics/interior-studio";
import Link from "@/components/link";
import { interiorStudio } from "@/lib/comics/studio";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Interior Studio" };

export default async function InteriorPage({ params, searchParams }: PageProps<"/comics/runs/[id]/interior">) {
  const [{ id }, { issue }] = await Promise.all([params, searchParams]);
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=/comics/runs/${id}/interior`);
  const desk = z.uuid().safeParse(id).success ? await interiorStudio(viewer, id, typeof issue === "string" ? issue : null) : null;
  if (!desk) notFound();
  return (
    <div className="page pb-24">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 py-6">
        <div className="min-w-0">
          <Link href={`/comics/runs/${id}/edit`} className="inline-link inline-flex items-center gap-1.5">
            <ArrowLeft className="size-4" aria-hidden /> {desk.title}
          </Link>
          <h1 className="mt-1 text-4xl sm:text-5xl">Interior Studio</h1>
        </div>
      </header>
      <InteriorStudio desk={desk} />
    </div>
  );
}
