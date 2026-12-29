import type { Metadata } from "next";
import { ReadPage } from "@/components/comics/read-page";

export const metadata: Metadata = { title: "Reading a trade paperback" };

export default async function Read({ params, searchParams }: PageProps<"/comics/trades/[id]/read">) {
  const [{ id }, { issue }] = await Promise.all([params, searchParams]);
  return <ReadPage at={{ tradeId: id }} issue={issue} />;
}
