import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { z } from "zod";

/** An issue is read inside its run, so that the next one is only a page away. */
export default async function ReadIssue({ params }: PageProps<"/comics/issues/[id]/read">) {
  const { id } = await params;
  const issue = z.uuid().safeParse(id).success ? await db.comicIssue.findUnique({ where: { id }, select: { runId: true } }) : null;
  if (!issue) notFound();
  redirect(`/comics/runs/${issue.runId}/read?issue=${id}`);
}
