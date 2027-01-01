import { db } from "../db";
import type { Viewer } from "../roles";
import { mayPlay } from "./filters";

/** Everybody this player can write or fight as: their characters, then their NPCs, then the forum's NPCs. */
export async function speakersFor(viewer: Pick<Viewer, "id">) {
  const all = await db.character.findMany({
    where: { approved: true, ...mayPlay(viewer.id) },
    orderBy: [{ isSystemNpc: "asc" }, { isNpc: "asc" }, { stats: { total: "desc" } }, { name: "asc" }],
    select: { id: true, name: true, alias: true, portraitUrl: true, isNpc: true, isSystemNpc: true, stats: { select: { scale: true } }, memberships: { orderBy: { place: "asc" }, select: { faction: { select: { id: true, name: true } } } } },
  });
  return all.map(({ memberships, ...c }) => ({ ...c, teams: memberships.map((m) => m.faction) }));
}
export type Speakers = Awaited<ReturnType<typeof speakersFor>>;
