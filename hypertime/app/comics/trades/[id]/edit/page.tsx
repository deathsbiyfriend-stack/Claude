import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { TradeForm } from "@/components/comics/trade-form";
import { PageHeader } from "@/components/page-header";
import { getTrade } from "@/lib/comics/read";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Edit a book" };

export default async function EditTrade({ params }: PageProps<"/comics/trades/[id]/edit">) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=/comics/trades/${id}/edit`);
  const t = z.uuid().safeParse(id).success ? await getTrade(id, viewer) : null;
  if (!t || !t.can.edit) notFound();
  return (
    <div className="page pb-16">
      <PageHeader title="Edit your book">{t.missing > 0 && `${t.missing === 1 ? "One issue has" : `${t.missing} issues have`} left the rack. When you save, ${t.missing === 1 ? "it leaves" : "they leave"} the book as well.`}</PageHeader>
      <TradeForm trade={{ id, title: t.title, subtitle: t.subtitle, spineText: t.spineText, backBlurb: t.backBlurb, volumeNumber: t.volumeNumber, extras: t.extras, issues: t.entries, coverId: t.cover?.id ?? null }} />
    </div>
  );
}
