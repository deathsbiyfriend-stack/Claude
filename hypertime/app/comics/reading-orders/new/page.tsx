import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OrderForm } from "@/components/comics/order-form";
import { PageHeader } from "@/components/page-header";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "New reading order" };

export default async function NewOrder() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/comics/reading-orders/new");
  if (viewer.needsConfirm) redirect("/confirm");
  return (
    <div className="page pb-16">
      <PageHeader title="New reading order">Take issues from any comic on the rack, and put them in the order you would hand them to a friend.</PageHeader>
      <OrderForm />
    </div>
  );
}
