import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Desk } from "@/components/moderation/desk";
import { PageHeader } from "@/components/page-header";
import { getModerationLog, getQueue } from "@/lib/moderation-queue";
import { getViewer, isMod } from "@/lib/viewer";

export const metadata: Metadata = { title: "Moderation" };

export default async function ModerationPage({ searchParams }: PageProps<"/moderation">) {
  // proxy.ts already turns guests away. This is the check that counts, against the role in the database.
  if (!isMod(await getViewer())) notFound();
  const [{ tab }, queue, log] = await Promise.all([searchParams, getQueue(), getModerationLog()]);
  const waiting = queue.totals.characters + queue.totals.posts + queue.totals.codex + queue.totals.pictures + queue.totals.immunities;
  return (
    <div className="page pb-16">
      <PageHeader title="Moderation">{waiting === 0 ? "The queue is clear." : `${waiting} ${waiting === 1 ? "thing is" : "things are"} waiting, oldest first.`}</PageHeader>
      <Desk queue={queue} log={log} tab={typeof tab === "string" ? tab : ""} />
    </div>
  );
}
