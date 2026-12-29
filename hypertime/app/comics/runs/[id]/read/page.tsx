import type { Metadata } from "next";
import { ReadPage } from "@/components/comics/read-page";

export const metadata: Metadata = { title: "Reading a comic" };

export default async function Read({ params, searchParams }: PageProps<"/comics/runs/[id]/read">) {
  const [{ id }, { issue }] = await Promise.all([params, searchParams]);
  return <ReadPage at={{ runId: id }} issue={issue} />;
}
