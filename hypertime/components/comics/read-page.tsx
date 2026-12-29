import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getRun, getTrade, readerHead, readIssue } from "@/lib/comics/read";
import { leftOff, type Reading } from "@/lib/comics/orders";
import { z } from "zod";
import { getViewer } from "@/lib/viewer";
import { AdultGate } from "./adult-gate";
import { Reader } from "./reader";

/** A run, a reading order or a book, opened where this reader left off, or at the issue in the address. */
export async function ReadPage({ at, issue: asked }: { at: Reading; issue?: string | string[] }) {
  const viewer = await getViewer();
  const id = Object.values(at)[0] as string;
  if (!z.uuid().safeParse(id).success) notFound();
  const head = await readerHead(at, viewer);
  if (!head) notFound();
  if (head === "adult") {
    const run = await getRun(id, viewer);
    return <AdultGate title={run?.title ?? "This comic"} />;
  }
  const { mark } = head;
  const ids = head.issues.map((i) => i.id);
  if (head.issues.length === 0) redirect(head.back);
  const left = leftOff(ids, mark);
  // Links from threads and from Skeets say "#2" with the number.
  const wanted = head.issues.find((i) => i.id === asked || (head.kind === "run" && String(i.number) === asked))?.id;
  const start = wanted ?? left?.issueId ?? ids[0];
  const first = await readIssue(start, viewer);
  if (!first || first === "adult") notFound();
  const [pulling, trade] = await Promise.all([viewer ? db.comicSubscription.count({ where: { userId: viewer.id, runId: first.runId } }) : 0, "tradeId" in at ? getTrade(id, viewer) : null]);
  return <Reader key={head.id} head={head} first={first} place={start === left?.issueId ? left.place : 0} book={trade?.extras ?? null} pulling={pulling > 0} />;
}
