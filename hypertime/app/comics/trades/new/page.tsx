import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TradeForm } from "@/components/comics/trade-form";
import { PageHeader } from "@/components/page-header";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Bind a book" };

export default async function NewTrade() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/comics/trades/new");
  if (viewer.needsConfirm) redirect("/confirm");
  return (
    <div className="page pb-16">
      <PageHeader title="Bind a book">A trade paperback collects comics of your own, and comics you are credited in.</PageHeader>
      <TradeForm />
    </div>
  );
}
