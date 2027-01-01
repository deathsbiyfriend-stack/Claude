import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Desk } from "@/components/moderation/desk";
import { PageHeader } from "@/components/page-header";
import { comicQueue, comicsWaiting } from "@/lib/comics/desk";
import { boosterSheets, getModerationLog, getQueue, LATE_HOURS } from "@/lib/moderation-queue";
import { phoneQueue } from "@/lib/phone/desk";
import { cn } from "@/lib/utils";
import { REVIEW_PAY } from "@/lib/writing-coins";
import { getViewer, isMod } from "@/lib/viewer";

export const metadata: Metadata = { title: "Moderation" };

export default async function ModerationPage({ searchParams }: PageProps<"/moderation">) {
  // proxy.ts already turns guests away. This is the check that counts, against the role in the database.
  const viewer = await getViewer();
  if (!viewer || !isMod(viewer)) notFound();
  const [{ tab }, queue, log, boosters, phone, comics, counts] = await Promise.all([searchParams, getQueue(), getModerationLog(), boosterSheets(), phoneQueue(viewer), comicQueue(50, viewer), comicsWaiting()]);
  const onPhone = phone.posts.length + phone.comments.length + phone.statuses.length + phone.reports.length;
  const waiting = onPhone + queue.totals.characters + queue.totals.npcs + queue.totals.files + queue.totals.events + queue.totals.codex + queue.totals.immunities + queue.totals.scales + counts.comics + counts.comicArt + counts.noPrizes;
  return (
    <div className="page pb-16">
      <PageHeader title="Moderation">
        {waiting === 0 ? "The queue is clear." : `${waiting} ${waiting === 1 ? "thing is" : "things are"} waiting, oldest first${boosters.waiting > 0 ? ", with boosters’ sheets at the front" : ""}.`}
        {waiting > 0 && (
          <span className="block">
            Reading something new earns you {REVIEW_PAY.fresh} coins. Something that comes back after an edit earns {REVIEW_PAY.again}.
          </span>
        )}
        {boosters.waiting > 0 && (
          <span className={cn("block", boosters.late.length > 0 && "font-bold text-foreground")} data-testid="booster-late">
            Booster sheets older than {LATE_HOURS}h: {boosters.late.length}
          </span>
        )}
      </PageHeader>
      <Desk queue={queue} phone={{ queue: phone, count: onPhone }} comics={{ queue: comics, counts }} log={log} tab={typeof tab === "string" ? tab : ""} />
    </div>
  );
}
