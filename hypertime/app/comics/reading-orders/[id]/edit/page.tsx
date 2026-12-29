import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { OrderForm } from "@/components/comics/order-form";
import { PageHeader } from "@/components/page-header";
import { getOrder } from "@/lib/comics/read";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Edit a reading order" };

export default async function EditOrder({ params }: PageProps<"/comics/reading-orders/[id]/edit">) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=/comics/reading-orders/${id}/edit`);
  const order = z.uuid().safeParse(id).success ? await getOrder(id, viewer) : null;
  if (!order || !order.can.edit) notFound();
  return (
    <div className="page pb-16">
      <PageHeader title="Edit your reading order">
        {order.missing > 0 && `${order.missing === 1 ? "One issue has" : `${order.missing} issues have`} left the rack. When you save, ${order.missing === 1 ? "it leaves" : "they leave"} this list as well.`}
      </PageHeader>
      <OrderForm order={{ id, title: order.title, description: order.description, issues: order.entries }} />
    </div>
  );
}
