import { z } from "zod";
import { ApiError } from "../api";
import { db, type Tx } from "../db";
import { takeToken } from "../rate-limit";
import type { Me } from "./accounts";
import { messageInclude, mine, toMessage, type Seat } from "./chats";
import { dropImages, usePhotos } from "./images";
import { normalizeHandle } from "./handles";
import { notBlocked } from "./pulse";
import { push } from "./push";
import type { PhoneEvent } from "./view";
import { GROUP, LIMITS } from "./words";

/** Groups: who is in, who runs it, and the small grey lines that say what changed. */
type SystemEvent = "GROUP_CREATED" | "MEMBER_ADDED" | "MEMBER_REMOVED" | "MEMBER_LEFT" | "OWNERSHIP_TRANSFERRED" | "NAME_CHANGED" | "AVATAR_CHANGED" | "UPGRADED_TO_GROUP";
const LIVE = { MEMBER_ADDED: "dm:member_added", MEMBER_REMOVED: "dm:member_removed", MEMBER_LEFT: "dm:member_left", OWNERSHIP_TRANSFERRED: "dm:ownership_transferred", NAME_CHANGED: "dm:name_changed", AVATAR_CHANGED: "dm:avatar_changed", UPGRADED_TO_GROUP: "dm:upgraded_to_group", GROUP_CREATED: "dm:member_added" } as const satisfies Record<SystemEvent, PhoneEvent["type"]>;

const list = (names: string[]) => new Intl.ListFormat("en-GB", { type: "conjunction" }).format(names);
/** Writes one grey line. The words are saved with it, so it reads the same after somebody changes their name. */
async function say(tx: Tx, threadId: string, actorId: string, event: SystemEvent, content: string, more: object = {}) {
  const m = await tx.phoneMessage.create({ data: { threadId, senderId: actorId, type: "SYSTEM", content, systemEvent: { event, ...more } }, include: messageInclude });
  await tx.phoneDMThread.update({ where: { id: threadId }, data: { lastMessageAt: m.createdAt } });
  return { type: LIVE[event], message: toMessage(m) };
}
type Said = Awaited<ReturnType<typeof say>>;
async function tell(threadId: string, said: Said[], out: string[] = []) {
  const here = (await db.phoneDMThreadParticipant.findMany({ where: { threadId, leftAt: null }, select: { accountId: true } })).map((p) => p.accountId);
  for (const { type, message } of said) await push(here, { type, threadId, message });
  // Whoever is out hears that much and no more.
  if (out.length > 0) await push(out, { type: said[0].type, threadId, out: true });
}

/** Holds everybody else who wants to change this group, so that two of them cannot make it one too many. */
const lock = (tx: Tx, threadId: string) => tx.$queryRaw`SELECT 1 FROM phone_dm_threads WHERE id = ${threadId}::uuid FOR UPDATE`;
const owned = (seat: Seat, what: string) => {
  if (seat.role !== "OWNER") throw new ApiError(403, `Only the owner of the group can ${what}.`);
};

/** The characters behind these handles. All of them have to be there and reachable, or nobody is added. */
async function people(me: Me, handles: string[]) {
  const norms = [...new Set(handles.map(normalizeHandle).filter((h) => h !== null))];
  const found = await db.phoneAccount.findMany({ where: { handleNorm: { in: norms }, closedAt: null, id: { not: me.id }, characterId: { not: null }, AND: [notBlocked(me.userId)] }, select: { id: true, handle: true, displayName: true } });
  const missing = norms.find((h) => !found.some((f) => f.handle === h) && h !== me.handle);
  if (missing) throw new ApiError(422, `@${missing} cannot be added to a group.`);
  // In the order they were chosen, because that is who is next in line to run the group.
  return found.sort((a, b) => norms.indexOf(a.handle) - norms.indexOf(b.handle));
}
const tooMany = () => new ApiError(400, `A group can have at most ${GROUP.max} people.`);

const handles = z.array(z.string().max(60)).max(60);
export const groupSchema = z.object({ participantHandles: handles, name: z.string().trim().max(LIMITS.group, `The name can be at most ${LIMITS.group} characters.`).nullish(), avatarImageId: z.uuid().nullish() });
export const membersSchema = z.object({ participantHandles: handles.min(1, "Choose somebody to add.") });
export const groupPatch = z.object({ name: z.string().trim().max(LIMITS.group, `The name can be at most ${LIMITS.group} characters.`).nullish(), avatarImageId: z.uuid().nullish(), muted: z.boolean().optional() });

export async function createGroup(me: Me, input: z.output<typeof groupSchema>) {
  const others = await people(me, input.participantHandles);
  if (others.length + 1 < GROUP.min) throw new ApiError(400, "A group needs at least three people: you and two others.");
  if (others.length + 1 > GROUP.max) throw tooMany();
  if (!takeToken(`phone-group:${me.userId}`, 10, 60 * 60_000)) throw new ApiError(429, "That is a lot of groups in one hour. Give it a while.");
  const { id, said } = await db.$transaction(async (tx) => {
    const { id } = await tx.phoneDMThread.create({ data: { kind: "GROUP", name: input.name || null, createdById: me.id } });
    // One after the other, so that who has been here longest is never a guess.
    const now = Date.now();
    await tx.phoneDMThreadParticipant.createMany({ data: [me, ...others].map((a, i) => ({ threadId: id, accountId: a.id, role: i === 0 ? "OWNER" : "MEMBER", joinedAt: new Date(now + i) })) });
    if (input.avatarImageId) await usePhotos(tx, me, [{ id: input.avatarImageId }], { threadId: id });
    return { id, said: [await say(tx, id, me.id, "GROUP_CREATED", `${me.name} started the group with ${list(others.map((o) => o.displayName))}.`, { added: others.map((o) => o.id) })] };
  });
  await tell(id, said);
  return { id };
}

/** Seats people in a group. Somebody who was here before gets their old seat back. Returns whoever was not in it yet. */
async function seat(tx: Tx, me: Me, threadId: string, wanted: Awaited<ReturnType<typeof people>>) {
  const seats = await tx.phoneDMThreadParticipant.findMany({ where: { threadId } });
  const here = seats.filter((s) => s.leftAt === null);
  const added = wanted.filter((p) => !here.some((s) => s.accountId === p.id));
  if (here.length + added.length > GROUP.max) throw tooMany();
  const now = Date.now();
  for (const [i, p] of added.entries())
    await tx.phoneDMThreadParticipant.upsert({ where: { threadId_accountId: { threadId, accountId: p.id } }, create: { threadId, accountId: p.id, joinedAt: new Date(now + i), lastReadAt: new Date(now) }, update: { leftAt: null, role: "MEMBER", lastReadAt: new Date(now) } });
  return added;
}

export async function addMembers(me: Me, threadId: string, wanted: string[]) {
  const { chat } = await mine(me, threadId);
  if (chat.kind !== "GROUP") throw new ApiError(400, "This is a chat between two people. Turn it into a group first.");
  const who = await people(me, wanted);
  const said = await db.$transaction(async (tx) => {
    await lock(tx, threadId);
    const added = await seat(tx, me, threadId, who);
    return added.length === 0 ? [] : [await say(tx, threadId, me.id, "MEMBER_ADDED", `${me.name} added ${list(added.map((a) => a.displayName))}.`, { added: added.map((a) => a.id) })];
  });
  await tell(threadId, said);
  return { added: said.length > 0 };
}

/** Turns a chat between two into a group. Everything they wrote stays, and the new people can read it: the phone says so first. */
export async function upgradeChat(me: Me, threadId: string, wanted: string[]) {
  const { chat } = await mine(me, threadId);
  if (chat.kind !== "DIRECT") throw new ApiError(400, "This is a group already.");
  if (chat.participants.some((p) => !p.account.characterId)) throw new ApiError(400, "A chat with a news desk stays between the two of you.");
  const who = (await people(me, wanted)).filter((p) => !chat.participants.some((s) => s.accountId === p.id));
  if (who.length === 0) throw new ApiError(400, "Choose somebody to add.");
  const said = await db.$transaction(async (tx) => {
    await lock(tx, threadId);
    // The pair goes, so the two of them can start a chat of their own again.
    const { count } = await tx.phoneDMThread.updateMany({ where: { id: threadId, kind: "DIRECT" }, data: { kind: "GROUP", pair: null, createdById: me.id } });
    if (count === 0) throw new ApiError(409, "This is a group already.");
    await tx.phoneDMThreadParticipant.updateMany({ where: { threadId, accountId: me.id }, data: { role: "OWNER" } });
    const added = await seat(tx, me, threadId, who);
    return [await say(tx, threadId, me.id, "UPGRADED_TO_GROUP", `${me.name} turned this into a group and added ${list(added.map((a) => a.displayName))}. They can read everything above.`, { added: added.map((a) => a.id) })];
  });
  await tell(threadId, said);
  return { id: threadId };
}

export async function changeGroup(me: Me, threadId: string, patch: { name?: string | null; avatarImageId?: string | null }) {
  const { chat, seat: own } = await mine(me, threadId);
  if (chat.kind !== "GROUP") throw new ApiError(400, "Only a group has a name and a picture.");
  owned(own, "change its name or picture");
  const before = chat.picture?.id;
  const said = await db.$transaction(async (tx) => {
    await lock(tx, threadId);
    const out: Said[] = [];
    if (patch.name !== undefined && (patch.name || null) !== chat.name) {
      const name = patch.name || null;
      await tx.phoneDMThread.update({ where: { id: threadId }, data: { name } });
      out.push(await say(tx, threadId, me.id, "NAME_CHANGED", name ? `${me.name} named the group “${name}”.` : `${me.name} took the name off the group.`, { name }));
    }
    if (patch.avatarImageId !== undefined && patch.avatarImageId !== before) {
      if (before) await tx.pulseImage.update({ where: { id: before }, data: { threadId: null } });
      if (patch.avatarImageId) await usePhotos(tx, me, [{ id: patch.avatarImageId }], { threadId });
      out.push(await say(tx, threadId, me.id, "AVATAR_CHANGED", `${me.name} ${patch.avatarImageId ? "changed the picture of the group" : "took the picture off the group"}.`));
    }
    return out;
  });
  if (before && said.some((s) => s.type === "dm:avatar_changed")) await dropImages([before]);
  await tell(threadId, said);
}

/** Leaves, inside a transaction that holds the group. The one who has been here longest takes over from an owner. */
async function stepOut(tx: Tx, threadId: string, who: { id: string; name: string }) {
  const seats = await tx.phoneDMThreadParticipant.findMany({ where: { threadId, leftAt: null }, orderBy: [{ joinedAt: "asc" }, { id: "asc" }], include: { account: { select: { displayName: true } } } });
  const own = seats.find((s) => s.accountId === who.id);
  if (!own) return null;
  const rest = seats.filter((s) => s !== own);
  await tx.phoneDMThreadParticipant.update({ where: { id: own.id }, data: { leftAt: new Date(), role: "MEMBER" } });
  const said: Said[] = [];
  if (own.role === "OWNER" && rest.length > 0) {
    await tx.phoneDMThreadParticipant.update({ where: { id: rest[0].id }, data: { role: "OWNER" } });
    said.push(await say(tx, threadId, who.id, "OWNERSHIP_TRANSFERRED", `${rest[0].account.displayName} runs the group now.`, { to: rest[0].accountId }));
  }
  said.push(await say(tx, threadId, who.id, "MEMBER_LEFT", `${who.name} left.`));
  if (rest.length === 0) await tx.phoneDMThread.update({ where: { id: threadId }, data: { archivedAt: new Date() } });
  return said;
}

/** The owner takes somebody out, or anybody takes themselves out. */
export async function removeMember(me: Me, threadId: string, accountId: string) {
  const { chat, seat: own, here } = await mine(me, threadId);
  if (chat.kind !== "GROUP") throw new ApiError(400, "You cannot leave a chat between two people. Mute it, or block them.");
  if (accountId === me.id) {
    const said = await db.$transaction(async (tx) => {
      await lock(tx, threadId);
      return stepOut(tx, threadId, me);
    });
    if (said) await tell(threadId, said, [me.id]);
    return;
  }
  owned(own, "take somebody out");
  const them = here.find((p) => p.accountId === accountId);
  if (!them) throw new ApiError(404, "They are not in this group.");
  const said = await db.$transaction(async (tx) => {
    await lock(tx, threadId);
    const { count } = await tx.phoneDMThreadParticipant.updateMany({ where: { threadId, accountId, leftAt: null }, data: { leftAt: new Date(), role: "MEMBER" } });
    return count === 0 ? null : [await say(tx, threadId, me.id, "MEMBER_REMOVED", `${me.name} removed ${them.account.displayName}.`, { removed: accountId })];
  });
  if (said) await tell(threadId, said, [accountId]);
}

/** For a character who has left the story. */
export async function leaveEveryGroup(accountId: string) {
  const seats = await db.phoneDMThreadParticipant.findMany({ where: { accountId, leftAt: null, thread: { kind: "GROUP", archivedAt: null } }, select: { threadId: true, account: { select: { displayName: true } } } });
  for (const { threadId, account } of seats) {
    const said = await db.$transaction(async (tx) => {
      await lock(tx, threadId);
      return stepOut(tx, threadId, { id: accountId, name: account.displayName });
    });
    if (said) await tell(threadId, said);
  }
}
