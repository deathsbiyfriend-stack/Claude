import { ApiError } from "./api";
import { busyWith } from "./fighters";
import { db, type Tx } from "./db";
import { getRanks, payReview } from "./economy";
import { audit } from "./moderation";
import { notify, queueChanged } from "./notify";
import { immunityLine, isDamageType, readWeaknesses } from "./powers";
import { nameKey } from "./names";
import { assertPlayed } from "./npcs/guards";
import { isMod, type Viewer } from "./roles";
import { RULES } from "./rules";
import { abilityLimits, getRank } from "./stats";
import type { Immunity as Row } from "../generated/prisma/client";

/**
 * Immunity is never sold. A player asks, two different members of staff agree, and it costs one more
 * weakness and one passive ability. Every one that was ever granted stays on the registry page.
 */

type Asked = { kind: "type" | "source"; subject: string; reason: string; weakness: string; weaknessReason: string };

const WAITING = ["ASKED", "GRANTED"] as const;
const displayName = (c: { name: string; alias: string | null }) => c.alias || c.name;
export const immunityName = (i: Pick<Row, "kind" | "subject">) => immunityLine(i.kind === "type" && isDamageType(i.subject) ? { kind: "type", type: i.subject } : { kind: "source", source: i.subject });

/** How many characters may be immune to something at once, and how many are. */
export async function immunityRoom(tx: Tx | typeof db = db) {
  const [inPlay, taken] = await Promise.all([tx.character.count({ where: { claimedAs: { not: null }, droppedAt: null } }), tx.immunity.count({ where: { status: "ACTIVE" } })]);
  return { most: Math.max(1, Math.floor(inPlay * RULES.immuneShare)), taken };
}
const full = ({ most }: { most: number }) => new ApiError(409, `${most === 1 ? "Only one character can have an immunity right now, and somebody does" : `All ${most} immunities are taken`}. It is never more than one in ten characters, so there is room once one ends or more characters join.`);

/** What has to be true of the character, both when they ask and when it takes effect. */
async function assertFits(tx: Tx, characterId: string, input: Pick<Asked, "kind" | "subject" | "weakness">) {
  // One at a time for each character, so two tabs cannot ask twice.
  await tx.$queryRaw`SELECT 1 FROM characters WHERE id = ${characterId}::uuid FOR UPDATE`;
  const character = await tx.character.findUnique({ where: { id: characterId }, include: { stats: { select: { total: true } }, abilities: { where: { type: "PASSIVE" }, select: { id: true } } } });
  if (character) assertPlayed(character, `${character.name} is an NPC, so they cannot be immune to anything.`);
  if (!character?.claimedAs || character.droppedAt) throw new ApiError(409, "They have to be approved first.");
  const weaknesses = readWeaknesses(character.weaknesses);
  if (weaknesses.length === 0) throw new ApiError(409, `${character.name} needs a weakness before an immunity. Edit the sheet and choose one.`);
  const room = abilityLimits(getRank(character.stats?.total ?? 0, await getRanks(tx)).order).PASSIVE;
  if (character.abilities.length >= room) throw new ApiError(409, `An immunity takes up one of the ${room} passive abilities, and ${character.name} uses all of them. Edit the sheet and give one up first.`);
  if (input.kind === "type" && weaknesses.some((w) => w.kind === "broad" && w.type === input.subject)) throw new ApiError(422, "Nobody can be weak to something and immune to it too.", { subject: "They are weak to this." });
  if (input.kind === "source" && !weaknesses.some((w) => w.kind === "suppress" && nameKey(w.source) === nameKey(input.subject))) throw new ApiError(422, `${character.name} has no weakness that ${input.subject} shuts down.`, { subject: "Write it the way their weakness does." });
  if (weaknesses.some((w) => w.kind === "specific" && nameKey(w.source) === nameKey(input.weakness)) || (input.kind === "source" && nameKey(input.weakness) === nameKey(input.subject))) throw new ApiError(422, "That is not a new weakness.", { weakness: "It has to be something they are not weak to yet." });
  return character;
}

export async function askImmunity(viewer: Viewer, characterId: string, input: Asked) {
  const mine = await db.character.findFirst({ where: { id: characterId, userId: viewer.id, droppedAt: null } });
  if (!mine) throw new ApiError(404, "That character does not exist.");
  const asked = await db.$transaction(async (tx) => {
    await assertFits(tx, characterId, input);
    const held = await tx.immunity.findFirst({ where: { characterId, status: { in: [...WAITING, "ACTIVE"] } } });
    if (held) throw new ApiError(409, held.status === "ACTIVE" ? `${mine.name} already has an immunity. Nobody gets two.` : "The moderators already have this request.");
    const room = await immunityRoom(tx);
    if (room.taken >= room.most) throw full(room);
    return tx.immunity.create({ data: { characterId, ...input } });
  });
  queueChanged();
  return { id: asked.id };
}

const withCharacter = { character: { select: { id: true, name: true, alias: true, userId: true } } } as const;

/** One yes or no. The first yes only waits for the second, which has to come from somebody else. */
export async function decideImmunity(viewer: Viewer, id: string, input: { action: "GRANT" | "DENY" | "END"; reason?: string }) {
  const row = await db.immunity.findUnique({ where: { id }, include: withCharacter });
  if (!row) throw new ApiError(404, "That request does not exist.");
  const { character } = row;
  const own = character.userId === viewer.id;
  if (input.action === "END" ? !own && !isMod(viewer) : !isMod(viewer)) throw new ApiError(403, "Only moderators can do that.");
  if (own && input.action !== "END") throw new ApiError(403, "This one is yours, so two other people have to decide.");
  const gone = () => new ApiError(409, "Somebody got to this one first. Reload to see where it stands.");
  const name = displayName(character);
  const what = immunityName(row);
  const reason = input.reason ?? null;

  if (input.action === "END") {
    const was = row.status;
    if (was !== "ACTIVE" && !(own && WAITING.some((s) => s === was))) throw gone();
    if (!own && !reason) throw new ApiError(422, "Say why it ends.", { reason: "Say why it ends." });
    const { count } = await db.immunity.updateMany({ where: { id, status: was, character: { combatants: { none: busyWith(character.id, ["ACTIVE"]) } } }, data: { status: was === "ACTIVE" ? "ENDED" : "DENIED", endedById: viewer.id, endedAt: new Date(), endedReason: reason ?? "Given up by their player" } });
    if (count === 0) throw new ApiError(409, `${name} is in a fight. It can end once that is over.`);
    if (!own) await notify(character.userId, { type: "MODERATION", title: `${name}’s immunity has ended`, body: reason, href: `/characters/${character.id}` });
    if (was === "ACTIVE") await audit(viewer.id, { targetType: "CHARACTER", targetId: character.id, action: "END_IMMUNITY", comment: reason ?? what });
    queueChanged();
    return { status: was === "ACTIVE" ? ("ENDED" as const) : ("DENIED" as const) };
  }

  const status = await db.$transaction(async (tx) => {
    // Everybody who decides waits here, so the last place cannot be given out twice.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(20261228)::text`;
    const now = await tx.immunity.findUniqueOrThrow({ where: { id } });
    if (now.status !== "ASKED" && now.status !== "GRANTED") throw gone();
    if (input.action === "DENY") {
      await tx.immunity.update({ where: { id }, data: { status: "DENIED", endedById: viewer.id, endedAt: new Date(), endedReason: reason } });
      return "DENIED" as const;
    }
    if (now.grantedById === viewer.id) throw new ApiError(409, "You already said yes. Somebody else has to confirm it.");
    const room = await immunityRoom(tx);
    if (room.taken >= room.most) throw full(room);
    await assertFits(tx, character.id, { kind: row.kind as Asked["kind"], subject: row.subject, weakness: row.weakness });
    if (now.status === "ASKED") {
      await tx.immunity.update({ where: { id }, data: { status: "GRANTED", grantedById: viewer.id, grantedAt: new Date() } });
      return "GRANTED" as const;
    }
    if (await tx.combatant.count({ where: { characterId: character.id, ...busyWith(character.id, ["ACTIVE"]) } })) throw new ApiError(409, `${name} is in a fight. Confirm it once that is over.`);
    await tx.immunity.update({ where: { id }, data: { status: "ACTIVE", reviewedById: viewer.id, reviewedAt: new Date() } });
    return "ACTIVE" as const;
  });

  const action = await audit(viewer.id, { targetType: "CHARACTER", targetId: character.id, action: { DENIED: "DENY_IMMUNITY", GRANTED: "GRANT_IMMUNITY", ACTIVE: "CONFIRM_IMMUNITY" }[status], comment: reason ?? what });
  const coins = await payReview(viewer.id, action.id, { ownerId: character.userId, again: false });
  if (status !== "GRANTED") await notify(character.userId, { type: "MODERATION", title: status === "ACTIVE" ? `Approved: ${name}’s immunity` : `Not this time: ${name}’s immunity`, body: status === "ACTIVE" ? `${what}. In return, they are now weak to ${row.weakness}.` : reason, href: `/characters/${character.id}` });
  queueChanged();
  return { status, coins };
}

/** Somebody who leaves the story gives their place back. */
export async function leaveRegistry(tx: Tx, characterId: string, byId: string, reason: string) {
  const data = { endedById: byId, endedAt: new Date(), endedReason: reason };
  await tx.immunity.updateMany({ where: { characterId, status: "ACTIVE" }, data: { status: "ENDED", ...data } });
  await tx.immunity.updateMany({ where: { characterId, status: { in: [...WAITING] } }, data: { status: "DENIED", ...data } });
}

/** Everyone who is or was immune to something, newest first. */
export const registry = () =>
  db.immunity.findMany({
    where: { status: { in: ["ACTIVE", "ENDED"] } },
    orderBy: [{ status: "asc" }, { reviewedAt: "desc" }],
    take: 200,
    include: { character: { select: { id: true, name: true, alias: true, portraitUrl: true, user: { select: { username: true } } } }, grantedBy: { select: { username: true } }, reviewedBy: { select: { username: true } } },
  });
export type RegistryRow = Awaited<ReturnType<typeof registry>>[number];

/** Requests waiting for a first or a second yes. */
export const immunityQueue = () =>
  db.immunity.findMany({
    where: { status: { in: [...WAITING] } },
    orderBy: { createdAt: "asc" },
    take: 50,
    include: { character: { select: { id: true, name: true, alias: true, portraitUrl: true, backstory: true, userId: true, weaknesses: true, resistances: true, user: { select: { username: true } } } }, grantedBy: { select: { id: true, username: true } } },
  });


