import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";

/** A skirmish lives in its thread, where the story around it is. This is the way there for anybody who has only its number. */
export default async function SkirmishPage({ params }: PageProps<"/skirmishes/[id]">) {
  const { id } = await params;
  const fight = z.uuid().safeParse(id).success ? await db.skirmish.findUnique({ where: { id }, select: { encounter: { select: { threadId: true } } } }) : null;
  if (!fight) notFound();
  redirect(`/threads/${fight.encounter.threadId}#fight`);
}
