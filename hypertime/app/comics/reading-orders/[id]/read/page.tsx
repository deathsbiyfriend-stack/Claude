import type { Metadata } from "next";
import { ReadPage } from "@/components/comics/read-page";

export const metadata: Metadata = { title: "Reading a reading order" };

export default async function Read({ params, searchParams }: PageProps<"/comics/reading-orders/[id]/read">) {
  const [{ id }, { issue }] = await Promise.all([params, searchParams]);
  return <ReadPage at={{ orderId: id }} issue={issue} />;
}
