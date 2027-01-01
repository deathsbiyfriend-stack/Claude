import { db } from "../db";
import type { Prisma } from "../../generated/prisma/client";
import { suggestion } from "./canon";
import { isRestraint } from "./rules";

const MOST = 500;
/** Every character and NPC with their scale, for the admins. Whoever nobody can place by name comes first, because those need a person to look. */
export async function scaleOffice(q?: string) {
  const has = q ? { contains: q, mode: "insensitive" as const } : undefined;
  const where: Prisma.CharacterWhereInput = { approved: true, droppedAt: null, stats: { isNot: null }, ...(has && { OR: [{ name: has }, { alias: has }, { user: { username: has } }] }) };
  const rows = await db.character.findMany({
    where,
    orderBy: [{ isNpc: "asc" }, { name: "asc" }],
    take: MOST,
    select: { id: true, name: true, alias: true, kind: true, portraitUrl: true, isNpc: true, isSystemNpc: true, unranked: true, scaleBy: true, scaleAsk: true, restraint: true, user: { select: { username: true } }, stats: { select: { total: true, scale: true } } },
  });
  const people = rows.map((c) => ({ ...c, stats: c.stats!, restraint: isRestraint(c.restraint) ? c.restraint : null, usual: suggestion(c) }));
  // Once somebody has said how big they are, there is nothing left to look at.
  const open = (c: (typeof people)[number]) => c.scaleBy === "LIST" && c.usual === null;
  return { unknown: people.filter(open), known: people.filter((c) => !open(c)), more: rows.length === MOST };
}
export type ScaleOffice = Awaited<ReturnType<typeof scaleOffice>>;
