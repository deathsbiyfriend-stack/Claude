import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminNav } from "@/components/admin/admin-nav";
import { EraEditor } from "@/components/admin/eras";
import Link from "@/components/link";
import { PageHeader } from "@/components/page-header";
import { listEras } from "@/lib/timeline/read";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Eras" };

export default async function ErasPage() {
  const viewer = await getViewer();
  if (viewer?.role !== "ADMIN") notFound();
  return (
    <div className="page pb-16">
      <PageHeader title="Eras">
        The five parts of the{" "}
        <Link href="/timeline" className="inline-link">
          Time Stream
        </Link>
        . You can rename the past and give it other colours. Its order and its years stay as they are, and events keep their place.
      </PageHeader>
      <AdminNav here="eras" />
      <EraEditor eras={await listEras()} />
    </div>
  );
}
