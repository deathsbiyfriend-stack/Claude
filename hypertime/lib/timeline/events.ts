import type { z } from "zod";
import type { Prisma } from "../../generated/prisma/client";
import type { TimelineEventType } from "../../generated/prisma/enums";
import { ApiError } from "../api";
import { checkPlace } from "../atlas/places";
import { bareText } from "../bare-text";
import { db, type Tx } from "../db";
import { finishDraft } from "../drafts";
import { assertFonts } from "../font-shop";
import { visibleThreads } from "../forum";
import { audit } from "../moderation";
import { mayPlay } from "../npcs/filters";
import { notify, queueChanged } from "../notify";
import { fixedPoint } from "../phone/newsroom";
import { takeToken } from "../rate-limit";
import { isMod, type Viewer } from "../roles";
import { eventSchema, type branchSchema, type eraPatchSchema, type eventPatchSchema, type threadPlaceSchema } from "../schemas";
import { wakeSkeets } from "../skeets/handle";
import { branchesAwake } from "./flag";
import { computeSortOrder } from "./placement";
import { rightsOver } from "./read";
import { eventLink, tellCause } from "./tell";

type EventInput = z.output<typeof eventSchema>;
type EventPatch = z.output<typeof eventPatchSchema>;

const gone = () => new ApiError(404, "That event is not on the Time Stream any more.");

/** Admins only, and only while branches are awake. */
export function assertAwake(viewer: Viewer) {
  if (viewer.role !== "ADMIN") throw new ApiError(403, "Only admins can do that.");
  if (!branchesAwake()) throw new ApiError(403, "Flashpoints and branches are switched off.");
}

/** Everything an event points at has to be there, and be something this person may point at. `known` are characters already in it. */
async function checkLinks(viewer: Viewer, input: Pick<EventPatch, "description" | "characterIds" | "faction" | "threadId" | "locationRegionId">, known: string[] = [], anybody = false) {
  if (input.description) await assertFonts(viewer.id, input.description);
  await checkPlace(input.locationRegionId);
  const added = (input.characterIds ?? []).filter((id) => !known.includes(id));
  if (added.length > 0) {
    const found = await db.character.count({ where: { id: { in: added }, approved: true, ...(anybody ? {} : mayPlay(viewer.id)) } });
    if (found !== added.length) throw new ApiError(422, anybody ? "Choose approved characters." : "Choose your own approved characters and NPCs.", { characterIds: "Choose your own approved characters and NPCs." });
  }
  if (input.faction && !(await db.faction.count({ where: { slug: input.faction } }))) throw new ApiError(422, "Choose a team from the list.", { faction: "Choose a team from the list." });
  if (input.threadId && !(await db.thread.count({ where: { id: input.threadId, ...visibleThreads(viewer) } }))) throw new ApiError(422, "That thread does not exist.", { threadId: "That thread does not exist." });
}

/** A cause comes before what it leads to. Kept true on both sides, so nothing can end up causing itself. */
async function checkCauses(tx: Tx, event: { id?: string; eraId: string; branchId: string | null; sortOrder: number; causedByEventId: string | null }) {
  const era = await tx.timelineEra.findUniqueOrThrow({ where: { id: event.eraId } });
  const at = { sortOrder: true, eraId: true, branchId: true, title: true, era: { select: { order: true } } } as const;
  type Spot = { sortOrder: number; eraId: string; branchId: string | null; era: { order: number } };
  const comesFirst = (a: Spot, b: Spot) => (a.eraId === b.eraId ? (a.branchId === b.branchId ? a.sortOrder < b.sortOrder : a.branchId === null) : a.era.order < b.era.order);
  const here = { ...event, era };
  if (event.causedByEventId) {
    const cause = await tx.timelineEvent.findFirst({ where: { id: event.causedByEventId, moderationStatus: "APPROVED" }, select: at });
    if (!cause || event.causedByEventId === event.id) throw new ApiError(422, "Choose an approved event as the cause.", { causedByEventId: "Choose an approved event." });
    if (!comesFirst(cause, here)) throw new ApiError(422, `“${cause.title}” happens later. A cause has to come before what it leads to.`, { causedByEventId: "This happens later than your event." });
  }
  if (event.id) {
    const effects = await tx.timelineEvent.findMany({ where: { causedByEventId: event.id }, select: at });
    const early = effects.find((e) => !comesFirst(here, e));
    if (early) throw new ApiError(422, `This led to “${early.title}”, so it has to stay before it.`, { reference: "Choose a place before what it led to." });
  }
}

/** The thread's own link back. Only its writer or a moderator can set it, and the first event keeps it. */
const linkThread = (tx: Tx, viewer: Viewer, threadId: string, eventId: string) =>
  tx.thread.updateMany({ where: { id: threadId, timelineEventId: null, ...(isMod(viewer) ? {} : { authorId: viewer.id }) }, data: { timelineEventId: eventId } });

const LOGGED = { EVENT: "TIMELINE_EVENT_CREATE", RUN_EVENT: "TIMELINE_EVENT_CREATE", FIXED_POINT: "TIMELINE_FIXED_POINT_CREATE", FLASHPOINT: "TIMELINE_FLASHPOINT_CREATE" } as const;

async function create(viewer: Viewer, input: EventInput, type: Exclude<TimelineEventType, "RUN_EVENT">) {
  const staff = isMod(viewer);
  if (input.branchId) {
    assertAwake(viewer);
    const branch = await db.timelineBranch.findFirst({ where: { id: input.branchId, archived: false }, select: { splitEvent: { select: { era: { select: { order: true } } } } } });
    if (!branch) throw new ApiError(422, "That branch is not open.");
    if (await db.timelineEra.count({ where: { id: input.eraId, order: { lt: branch.splitEvent.era.order } } })) throw new ApiError(422, "That is before this branch split off. Choose a later era.", { eraId: "Choose a later era." });
  }
  if (!takeToken(`timeline:${viewer.id}`, staff ? 60 : 10, 10 * 60_000)) throw new ApiError(429, "You are writing history very quickly. Take a breath and try again in a few minutes.");
  await checkLinks(viewer, input, [], type !== "EVENT");
  const { reference, direction, ...rest } = input;
  const scene = input.locationRegionId === undefined && input.threadId ? await db.thread.findUnique({ where: { id: input.threadId }, select: { locationRegionId: true } }) : null;
  const event = await db.$transaction(async (tx) => {
    if (!(await tx.timelineEra.count({ where: { id: input.eraId } }))) throw new ApiError(422, "Choose an era.", { eraId: "Choose an era." });
    const sortOrder = await computeSortOrder(input.eraId, input.branchId ?? null, reference, direction, tx);
    await checkCauses(tx, { eraId: input.eraId, branchId: input.branchId ?? null, sortOrder, causedByEventId: input.causedByEventId ?? null });
    const made = await tx.timelineEvent.create({
      data: { ...rest, ...(scene && { locationRegionId: scene.locationRegionId }), sortOrder, type, pinned: type === "FIXED_POINT", authorId: viewer.id, moderationStatus: staff ? "APPROVED" : "PENDING" },
      include: { era: { select: { name: true } } },
    });
    if (input.threadId) await linkThread(tx, viewer, input.threadId, made.id);
    return made;
  });
  if (staff) {
    await audit(viewer.id, { targetType: "TIMELINE_EVENT", targetId: event.id, action: LOGGED[type] });
    await tellCause(event);
    if (type === "FIXED_POINT") await fixedPoint(event.id);
    wakeSkeets();
  } else queueChanged();
  return { id: event.id, status: event.moderationStatus, era: event.era.name };
}

/** A player's event waits for a moderator. One from the staff is there at once. */
export async function addEvent(viewer: Viewer, input: EventInput) {
  const made = await create(viewer, input, "EVENT");
  await finishDraft(viewer.id, "new-event");
  return made;
}

/** The event a new thread tells, from the form that started it. Without a summary, the opening post speaks for itself. */
export function placeThread(viewer: Viewer, thread: { id: string; title: string; content: string; characterId: string | null }, place: z.output<typeof threadPlaceSchema>) {
  const { summary, ...spot } = place;
  const opening = bareText(thread.content);
  const description = summary || (opening.length > 400 ? `${opening.slice(0, 398).replace(/\s+\S*$/, "")}…` : opening);
  return create(viewer, eventSchema.parse({ title: thread.title, description: description.length < 10 ? `${description} (${thread.title})` : description, ...spot, threadId: thread.id, characterIds: thread.characterId ? [thread.characterId] : [] }), "EVENT");
}

/** Any change to an approved event sends it back to the moderators, unless its writer is one. */
export async function editEvent(viewer: Viewer, id: string, patch: EventPatch) {
  const event = await db.timelineEvent.findUnique({ where: { id } });
  if (!event || (!branchesAwake() && (event.branchId || event.type === "FLASHPOINT"))) throw gone();
  if (!rightsOver(viewer, event).edit) throw new ApiError(403, event.type === "FIXED_POINT" ? "Only an admin can change a Fixed Point." : "You can only change your own events.");
  const fixed = event.type === "FIXED_POINT";
  if (patch.unfix && !rightsOver(viewer, event).unfix) throw new ApiError(403, "Only an admin can do that, and only to a Fixed Point.");
  // What a run is about comes from the run. Its owner can say it better, and nothing else.
  const { unfix, reference, direction, ...changes }: EventPatch = event.type === "RUN_EVENT" ? { title: patch.title, description: patch.description } : patch;
  await checkLinks(viewer, changes, event.characterIds, event.type !== "EVENT");

  const eraId = changes.eraId ?? event.eraId;
  const moved = eraId !== event.eraId || reference !== undefined;
  const changed = moved || (Object.keys(changes) as (keyof typeof changes)[]).some((key) => changes[key] !== undefined && JSON.stringify(changes[key] || null) !== JSON.stringify(event[key] || null));
  const status = isMod(viewer) ? ("APPROVED" as const) : event.moderationStatus !== "APPROVED" || changed ? ("PENDING" as const) : ("APPROVED" as const);

  const saved = await db.$transaction(async (tx) => {
    if (!(await tx.timelineEra.count({ where: { id: eraId } }))) throw new ApiError(422, "Choose an era.", { eraId: "Choose an era." });
    const sortOrder = moved ? await computeSortOrder(eraId, event.branchId, reference ?? "end", direction ?? "after", tx, id) : event.sortOrder;
    await checkCauses(tx, { id, eraId, branchId: event.branchId, sortOrder, causedByEventId: changes.causedByEventId === undefined ? event.causedByEventId : changes.causedByEventId });
    const next = await tx.timelineEvent.update({
      where: { id },
      data: { ...changes, eraId, sortOrder, moderationStatus: status, modComment: status === event.moderationStatus ? undefined : null, ...(unfix && { type: "EVENT", pinned: false }) },
      include: { era: { select: { name: true } } },
    });
    if (changes.threadId !== undefined && changes.threadId !== event.threadId) {
      await tx.thread.updateMany({ where: { timelineEventId: id }, data: { timelineEventId: null } });
      if (changes.threadId) await linkThread(tx, viewer, changes.threadId, id);
    }
    return next;
  });
  if (fixed) await audit(viewer.id, { targetType: "TIMELINE_EVENT", targetId: id, action: "TIMELINE_FIXED_POINT_EDIT", comment: unfix ? "It is an ordinary event now." : null });
  if (status === "PENDING" || event.moderationStatus === "PENDING") queueChanged();
  return { id, status, era: saved.era.name };
}

export async function deleteEvent(viewer: Viewer, id: string) {
  const event = await db.timelineEvent.findUnique({ where: { id }, include: { spawnedBranch: { select: { name: true } } } });
  if (!event) throw gone();
  if (!rightsOver(viewer, event).remove)
    throw new ApiError(403, event.type === "FIXED_POINT" ? "Only an admin can delete a Fixed Point." : event.authorId === viewer.id ? "This is part of the story now. Ask a moderator to take it down." : "You can only delete your own events.");
  if (event.spawnedBranch) throw new ApiError(409, `The branch “${event.spawnedBranch.name}” starts here. Archive it instead.`);
  await db.$transaction([db.thread.updateMany({ where: { timelineEventId: id }, data: { timelineEventId: null } }), db.timelineEvent.delete({ where: { id } })]);
  // The event is gone by the time anybody reads the log, so its name goes in.
  if (isMod(viewer)) await audit(viewer.id, { targetType: "TIMELINE_EVENT", targetId: id, action: "TIMELINE_EVENT_DELETE", comment: event.title });
  if (event.authorId !== viewer.id) await notify(event.authorId, { type: "MODERATION", title: `Taken off the Time Stream: ${event.title}`, body: "A moderator removed this event. Ask them if you want to know why." });
  queueChanged();
  return { id };
}

/** Something that always happened. Moderators make them, sparingly, and only an admin can change one afterwards. */
export async function addFixedPoint(viewer: Viewer, input: EventInput) {
  if (!isMod(viewer)) throw new ApiError(403, "Only moderators can add a Fixed Point.");
  return create(viewer, input, "FIXED_POINT");
}

export async function fixEvent(viewer: Viewer, id: string) {
  if (!isMod(viewer)) throw new ApiError(403, "Only moderators can add a Fixed Point.");
  const event = await db.timelineEvent.findUnique({ where: { id }, include: { era: { select: { name: true } } } });
  if (!event) throw gone();
  if (!rightsOver(viewer, event).fix) throw new ApiError(409, "That is one already.");
  await db.timelineEvent.update({ where: { id }, data: { type: "FIXED_POINT", pinned: true, moderationStatus: "APPROVED", modComment: null } });
  await audit(viewer.id, { targetType: "TIMELINE_EVENT", targetId: id, action: "TIMELINE_FIXED_POINT_CREATE" });
  await fixedPoint(id);
  if (event.authorId !== viewer.id) await notify(event.authorId, { type: "MODERATION", title: `“${event.title}” is a Fixed Point now`, body: "Whatever else is written, this always happened.", href: eventLink(id) });
  queueChanged();
  return { id, status: "APPROVED" as const, era: event.era.name };
}

/** Tells every moderator that somebody thinks an event does not belong. */
export async function reportEvent(viewer: Viewer, id: string, reason: string) {
  const event = await db.timelineEvent.findFirst({ where: { id, moderationStatus: "APPROVED" }, select: { title: true } });
  if (!event) throw gone();
  if (!takeToken(`report:${viewer.id}`, 5, 60 * 60_000)) throw new ApiError(429, "That is a lot of reports in one hour. Message a moderator instead.");
  const staff = await db.user.findMany({ where: { role: { in: ["MODERATOR", "ADMIN"] } }, select: { id: true } });
  for (const { id: to } of staff) await notify(to, { type: "MODERATION", title: `Reported: ${event.title}`, body: `${viewer.username} says: ${reason}`, href: eventLink(id) });
  return { ok: true };
}

export async function editEra(viewer: Viewer, id: string, patch: z.output<typeof eraPatchSchema>) {
  if (viewer.role !== "ADMIN") throw new ApiError(403, "Only admins can do that.");
  const era = await db.timelineEra.findUnique({ where: { id } });
  if (!era) throw new ApiError(404, "There is no such era.");
  if (era.protected) throw new ApiError(403, "The present is fixed.");
  const saved = await db.timelineEra.update({ where: { id }, data: patch });
  await audit(viewer.id, { targetType: "TIMELINE_ERA", targetId: id, action: "TIMELINE_ERA_EDIT", comment: patch.name && patch.name !== era.name ? `It was “${era.name}” before.` : null });
  return saved;
}

// ---- Asleep until FEATURE_TIMELINE_BRANCHES is on

export async function addFlashpoint(viewer: Viewer, input: EventInput) {
  assertAwake(viewer);
  return create(viewer, input, "FLASHPOINT");
}

/** A second course of history that leaves from a Flashpoint. A branch can have branches, and those cannot. */
export async function addBranch(viewer: Viewer, input: z.output<typeof branchSchema>) {
  assertAwake(viewer);
  const split = await db.timelineEvent.findUnique({ where: { id: input.splitEventId }, include: { branch: true, spawnedBranch: true } });
  if (!split || split.type !== "FLASHPOINT") throw new ApiError(422, "A branch starts at a Flashpoint.");
  if (split.spawnedBranch) throw new ApiError(409, "This Flashpoint has a branch already.");
  if (split.branch?.parentBranchId) throw new ApiError(422, "Branches go two deep at most.");
  const branch = await db.timelineBranch.create({ data: { ...input, parentBranchId: split.branchId, createdById: viewer.id } });
  await audit(viewer.id, { targetType: "TIMELINE_BRANCH", targetId: branch.id, action: "TIMELINE_BRANCH_CREATE" });
  return branch;
}

export async function archiveBranch(viewer: Viewer, id: string) {
  assertAwake(viewer);
  const { count } = await db.timelineBranch.updateMany({ where: { id, archived: false }, data: { archived: true } });
  if (count === 0) throw new ApiError(404, "There is no open branch by that name.");
  await audit(viewer.id, { targetType: "TIMELINE_BRANCH", targetId: id, action: "TIMELINE_BRANCH_ARCHIVE" });
  return { id };
}

// ---- For Collected Editions, once the forum has them

/** A finished run takes its place on the Time Stream by itself, once. Nobody can make one of these by hand. */
export async function addRunEvent(run: { id: string; ownerId: string; eraId: string; title: string; description: string; dateLabel?: string; characterIds?: string[]; faction?: string; locationRegionId?: string | null }) {
  const known = await db.timelineEvent.findFirst({ where: { runId: run.id }, select: { id: true } });
  if (known) return known;
  const { id: runId, ownerId: authorId, ...rest } = run;
  return db.$transaction(async (tx) => {
    const sortOrder = await computeSortOrder(run.eraId, null, "end", "after", tx);
    const data: Prisma.TimelineEventUncheckedCreateInput = { ...rest, runId, authorId, sortOrder, type: "RUN_EVENT", moderationStatus: "APPROVED" };
    return tx.timelineEvent.create({ data, select: { id: true } });
  });
}
