import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Viewer } from "../roles";

/**
 * The rules of the Time Stream against a real database, so it only runs when it is given one it may fill:
 *   TIMELINE_TEST_DB=postgresql://… npx vitest run lib/timeline
 * The database needs the migrations and nothing else.
 */
const TEST_DB = process.env.TIMELINE_TEST_DB;
if (TEST_DB) process.env.DATABASE_URL = TEST_DB;

describe.skipIf(!TEST_DB)("the Time Stream", () => {
  let db: typeof import("../db").db;
  let events: typeof import("./events");
  let read: typeof import("./read");
  let review: typeof import("../moderation").review;
  let getQueue: typeof import("../moderation-queue").getQueue;
  let clearTokens: typeof import("../rate-limit").clearTokens;
  const people = {} as Record<"player" | "other" | "mod" | "admin", Viewer>;
  const heroes = {} as Record<"player" | "other", string>;
  let ours = false;
  let eras: Awaited<ReturnType<typeof read.listEras>>;

  const refused = async (work: Promise<unknown>, status: number, message?: string | RegExp) => {
    const error = (await work.then(
      () => null,
      (e) => e,
    )) as { status?: number; message: string } | null;
    expect(error, "it went through").not.toBeNull();
    expect(error!.status, error!.message).toBe(status);
    if (message) expect(error!.message).toMatch(message);
  };
  const words = (title: string, more: object = {}) => ({ title, description: `What happened: ${title}.`, characterIds: [], eraId: eras[1].id, dateLabel: null, reference: "end", direction: "after" as const, ...more });
  const titles = async (viewer: Viewer | null, era = 1) => (await read.getStream(viewer)).events.filter((e) => e.eraId === eras[era].id).map((e) => e.title);
  const logged = (action: string, targetId: string) => db.moderationAction.count({ where: { action, targetId } });

  beforeAll(async () => {
    ({ db } = await import("../db"));
    events = await import("./events");
    read = await import("./read");
    ({ review } = await import("../moderation"));
    ({ getQueue } = await import("../moderation-queue"));
    ({ clearTokens } = await import("../rate-limit"));
    // Never fill, or empty, a database with real people in it.
    if (await db.user.count({ where: { NOT: { email: { in: ["player", "other", "mod", "admin"].map((n) => `${n}@example.com`) } } } })) throw new Error("TIMELINE_TEST_DB is in use. Give this test an empty one.");
    ours = true;
    await db.user.deleteMany();
    for (const [name, role] of [["player", "USER"], ["other", "USER"], ["mod", "MODERATOR"], ["admin", "ADMIN"]] as const) {
      const user = await db.user.create({ data: { email: `${name}@example.com`, username: name, passwordHash: "none", role, boosterTier: name === "other" ? 1 : 0 } });
      people[name] = { ...user, settings: {} as Viewer["settings"], needsConfirm: false } as unknown as Viewer;
    }
    const titans = await db.faction.findUniqueOrThrow({ where: { slug: "gotham-knights" } });
    for (const name of ["player", "other"] as const) {
      const made = await db.character.create({ data: { userId: people[name].id, name: `Hero of ${name}`, backstory: "Long.", approved: true, moderationStatus: "APPROVED", memberships: name === "player" ? { create: { factionId: titans.id } } : undefined } });
      heroes[name] = made.id;
    }
    eras = await read.listEras();
  });
  afterAll(async () => {
    if (ours) await db.user.deleteMany();
    await db.$disconnect();
  });

  it("starts with five eras and nothing in them", async () => {
    expect(eras.map(({ order, startYear, endYear, name, description, protected: kept }) => [order, startYear, endYear, name, description, kept])).toEqual([
      [1, 0, 3, "The Early Days", "Before anyone called them heroes. Scattered names, no teams.", false],
      [2, 4, 7, "The First Age", "The first teams form. The public notices. A new normal.", false],
      [3, 8, 10, "The Turning", "Something changed. Records are thin and contradictory.", false],
      [4, 11, 13, "The Rebuilding", "New rosters, new names, old wounds. The world adjusts.", false],
      [5, 14, 15, "Now", "The present. Ongoing threads, current status quo.", true],
    ]);
    expect(await db.timelineEvent.count()).toBe(0);
    expect(await db.timelineBranch.count()).toBe(0);
  });

  let first: string;
  it("keeps a player's event for a moderator, and lets only them see it", async () => {
    const made = await events.addEvent(people.player, words("The first patrol", { characterIds: [heroes.player] }));
    first = made.id;
    expect(made.status).toBe("PENDING");
    expect(await titles(null)).toEqual([]);
    expect(await titles(people.other)).toEqual([]);
    expect(await titles(people.player)).toEqual(["The first patrol"]);
    expect(await read.getEvent(people.other, first)).toBeNull();
    expect((await read.getEvent(people.mod, first))?.title).toBe("The first patrol");
    expect((await getQueue()).events.map((e) => e.title)).toEqual(["The first patrol"]);
  });

  it("takes only their own approved characters", async () => {
    await refused(events.addEvent(people.player, words("Somebody else's story", { characterIds: [heroes.other] })), 422, /your own/);
    await refused(events.addEvent(people.player, words("An unknown team", { faction: "nobody" })), 422, /team/);
  });

  it("sends one back with a comment, and takes it again once it is changed", async () => {
    await refused(review(people.player, { targetType: "TIMELINE_EVENT", targetId: randomUUID(), action: "DENY", comment: "x" }), 404);
    await review(people.mod, { targetType: "TIMELINE_EVENT", targetId: first, action: "DENY", comment: "Say who was there." });
    const seen = await read.getEvent(people.player, first);
    expect([seen?.status, seen?.modComment]).toEqual(["DENIED", "Say who was there."]);
    expect(await logged("TIMELINE_EVENT_DENY", first)).toBe(1);
    expect((await events.editEvent(people.player, first, { description: "Three of them, on a roof, in the rain." })).status).toBe("PENDING");
    expect((await getQueue()).events[0].lastRequest).toBe("Say who was there.");
  });

  it("shows it to everybody once it is approved", async () => {
    await review(people.mod, { targetType: "TIMELINE_EVENT", targetId: first, action: "APPROVE" });
    expect(await titles(null)).toEqual(["The first patrol"]);
    expect(await logged("TIMELINE_EVENT_APPROVE", first)).toBe(1);
    const [event] = (await read.getStream(null)).events;
    expect(event.faction).toBe("gotham-knights"); // from the first character's main team
    await refused(review(people.mod, { targetType: "TIMELINE_EVENT", targetId: first, action: "APPROVE" }), 409);
  });

  it("puts events where their writer said", async () => {
    const add = (title: string, more: object) => events.addEvent(people.mod, words(title, more));
    await add("Before it", { reference: first, direction: "before" });
    await add("Right after it", { reference: first });
    const last = await add("Last", {});
    await add("Second to last", { reference: last.id, direction: "before" });
    await add("Tight squeeze", { reference: first });
    expect(await titles(null)).toEqual(["Before it", "The first patrol", "Tight squeeze", "Right after it", "Second to last", "Last"]);
    await refused(add("Lost", { eraId: eras[2].id, reference: first }), 422, /not in that era/);
    expect(await logged("TIMELINE_EVENT_CREATE", last.id)).toBe(1);
  });

  it("does not lose anybody's place when several people add at once", async () => {
    await Promise.all(Array.from({ length: 12 }, (_, i) => events.addEvent(people.admin, words(`At once ${i}`, { eraId: eras[0].id }))));
    const rows = await db.timelineEvent.findMany({ where: { eraId: eras[0].id }, orderBy: { sortOrder: "asc" } });
    expect(new Set(rows.map((r) => r.sortOrder)).size).toBe(12);
    await db.timelineEvent.deleteMany({ where: { eraId: eras[0].id } });
  });

  it("sends an approved event back for review when anything about it changes", async () => {
    const same = await db.timelineEvent.findUniqueOrThrow({ where: { id: first } });
    expect((await events.editEvent(people.player, first, { title: same.title, characterIds: same.characterIds })).status).toBe("APPROVED");
    expect((await events.editEvent(people.player, first, { characterIds: [], dateLabel: "Year 5" })).status).toBe("PENDING");
    await review(people.mod, { targetType: "TIMELINE_EVENT", targetId: first, action: "APPROVE" });
    expect((await events.editEvent(people.player, first, { title: "The very first patrol" })).status).toBe("PENDING");
    expect(await titles(null)).not.toContain("The very first patrol");
    await review(people.mod, { targetType: "TIMELINE_EVENT", targetId: first, action: "APPROVE" });
    expect((await events.editEvent(people.player, first, { reference: "end" })).status).toBe("PENDING");
    expect((await titles(people.player)).at(-1)).toBe("The very first patrol");
    await review(people.admin, { targetType: "TIMELINE_EVENT", targetId: first, action: "APPROVE" });
    await refused(events.editEvent(people.other, first, { title: "Mine now" }), 403);
    await refused(events.editEvent(people.mod, first, { title: "Mine now" }), 403);
  });

  it("lets a player take back only what is not part of the story yet", async () => {
    const mine = await events.addEvent(people.player, words("A mistake"));
    await refused(events.deleteEvent(people.other, mine.id), 403);
    await events.deleteEvent(people.player, mine.id);
    await refused(events.deleteEvent(people.player, first), 403, /part of the story/);
    const theirs = await events.addEvent(people.player, words("Does not belong"));
    await events.deleteEvent(people.mod, theirs.id);
    expect(await logged("TIMELINE_EVENT_DELETE", theirs.id)).toBe(1);
  });

  it("keeps Fixed Points to the staff, and changes to them to admins", async () => {
    await refused(events.addFixedPoint(people.player, words("Mine is special")), 403);
    await refused(events.fixEvent(people.player, first), 403);
    const { id } = await events.addFixedPoint(people.mod, words("The night the lights went out", { characterIds: [heroes.other] }));
    const row = await db.timelineEvent.findUniqueOrThrow({ where: { id } });
    expect([row.type, row.pinned, row.moderationStatus]).toEqual(["FIXED_POINT", true, "APPROVED"]);
    expect(await logged("TIMELINE_FIXED_POINT_CREATE", id)).toBe(1);
    await refused(events.editEvent(people.mod, id, { title: "Changed" }), 403, /Only an admin/);
    await refused(events.deleteEvent(people.mod, id), 403, /Only an admin/);
    await events.editEvent(people.admin, id, { title: "The night every light went out" });
    expect(await logged("TIMELINE_FIXED_POINT_EDIT", id)).toBe(1);
    expect((await getQueue()).events).toEqual([]);
    const waiting = await events.addEvent(people.player, words("A quiet evening"));
    expect((await getQueue()).events[0].fixedPoints).toEqual(["The night every light went out"]);
    await events.deleteEvent(people.player, waiting.id);
    await events.editEvent(people.admin, id, { unfix: true });
    expect((await read.getEvent(null, id))?.type).toBe("EVENT");
    await events.fixEvent(people.mod, id);
    expect((await read.getEvent(null, id))?.type).toBe("FIXED_POINT");
  });

  it("links causes both ways and keeps them in order", async () => {
    const [cause] = (await read.getStream(null)).events;
    const { id } = await events.addEvent(people.mod, words("What it led to", { eraId: eras[2].id, causedByEventId: cause.id }));
    expect((await read.getEvent(null, id))?.causedBy?.id).toBe(cause.id);
    expect((await read.getEvent(null, cause.id))?.ledTo.map((e) => e.id)).toEqual([id]);
    await refused(events.addEvent(people.mod, words("Too early", { eraId: eras[0].id, causedByEventId: id })), 422, /happens later/);
    await refused(events.addEvent(people.mod, words("Too early here", { reference: cause.id, direction: "before", causedByEventId: cause.id })), 422, /happens later/);
    await refused(events.editEvent(people.mod, cause.id, { eraId: eras[3].id }), 422, /has to stay before it/);
    await refused(events.editEvent(people.mod, cause.id, { causedByEventId: cause.id }), 422);
    const pending = await events.addEvent(people.player, words("Not seen yet"));
    await refused(events.addEvent(people.mod, words("Built on sand", { eraId: eras[2].id, causedByEventId: pending.id })), 422, /approved/);
    await events.deleteEvent(people.player, pending.id);
    await events.deleteEvent(people.mod, cause.id);
    expect((await read.getEvent(null, id))?.causedBy).toBeNull();
  });

  it("tells whoever wrote the cause once the next event is up", async () => {
    clearTokens(`timeline:${people.other.id}`);
    await db.notification.deleteMany();
    const next = await events.addEvent(people.other, words("Because of that", { eraId: eras[3].id, causedByEventId: first }));
    expect(await db.notification.count({ where: { userId: people.player.id, type: "THREAD" } })).toBe(0);
    await review(people.mod, { targetType: "TIMELINE_EVENT", targetId: next.id, action: "APPROVE" });
    expect(await db.notification.count({ where: { userId: people.player.id, type: "THREAD" } })).toBe(1);
  });

  it("reads boosters first in the queue", async () => {
    clearTokens(`timeline:${people.player.id}`);
    const a = await events.addEvent(people.player, words("Sent in first"));
    const b = await events.addEvent(people.other, words("Sent in second"));
    expect((await getQueue()).events.map((e) => e.id)).toEqual([b.id, a.id]);
    await db.timelineEvent.deleteMany({ where: { id: { in: [a.id, b.id] } } });
  });

  it("lets an admin describe an era, and nobody the present", async () => {
    const before = await titles(null);
    await refused(events.editEra(people.mod, eras[1].id, { name: "Mine" }), 403);
    await events.editEra(people.admin, eras[1].id, { name: "The Golden Years" });
    expect(await titles(null)).toEqual(before);
    expect(await logged("TIMELINE_ERA_EDIT", eras[1].id)).toBe(1);
    await refused(events.editEra(people.admin, eras[4].id, { name: "Later" }), 403, "The present is fixed.");
    await refused(events.editEra(people.admin, eras[4].id, { color: "#ffffff" }), 403, "The present is fixed.");
    await events.editEra(people.admin, eras[1].id, { name: "The First Age" });
  });

  it("starts an event with a thread, linked both ways", async () => {
    clearTokens(`timeline:${people.player.id}`);
    const thread = await db.thread.create({ data: { title: "Rooftops at midnight", category: "gotham", authorId: people.player.id, posts: { create: { authorId: people.player.id, content: "It rained **all night**.", isOpening: true } } } });
    const made = await events.placeThread(people.player, { id: thread.id, title: thread.title, content: "It rained **all night**.", characterId: heroes.player }, { eraId: eras[4].id, reference: "end", direction: "after", summary: "" });
    expect(made.status).toBe("PENDING");
    expect((await db.thread.findUniqueOrThrow({ where: { id: thread.id } })).timelineEventId).toBe(made.id);
    const event = await read.getEvent(people.player, made.id);
    expect([event?.thread?.id, event?.description, event?.characters[0].id]).toEqual([thread.id, "It rained all night.", heroes.player]);
    await events.deleteEvent(people.player, made.id);
    expect((await db.thread.findUniqueOrThrow({ where: { id: thread.id } })).timelineEventId).toBeNull();
  });

  it("knows where a character, a team and a Codex entry appear", async () => {
    const { id } = await events.addEvent(people.admin, words("A storm over Oa", { faction: "gotham-knights" }));
    await db.timelineEvent.update({ where: { id: first }, data: { characterIds: [heroes.player] } });
    expect((await read.appearancesOf(heroes.player)).map((e) => e.id)).toEqual([first]);
    expect((await read.historyOfTeam("gotham-knights")).map((e) => e.id).sort()).toEqual([first, id].sort());
    expect((await read.eventsNaming("Oa")).map((e) => e.id)).toEqual([id]);
    expect((await read.eventsNaming("hero of player")).map((e) => e.id)).toEqual([first]);
    expect(await read.eventsNaming("Storm Over")).toHaveLength(1);
    expect(await read.eventsNaming("orm")).toEqual([]);
  });

  it("gives a finished run its place once", async () => {
    const run = { id: randomUUID(), ownerId: people.player.id, eraId: eras[4].id, title: "Six issues of trouble", description: "The whole run.", dateLabel: "Year 14 to Year 15" };
    const { id } = await events.addRunEvent(run);
    expect((await events.addRunEvent(run)).id).toBe(id);
    expect((await read.getEvent(null, id))?.type).toBe("RUN_EVENT");
    await events.editEvent(people.player, id, { title: "Seven issues of trouble", eraId: eras[0].id });
    const row = await db.timelineEvent.findUniqueOrThrow({ where: { id } });
    expect([row.title, row.eraId, row.type, row.runId]).toEqual(["Seven issues of trouble", eras[4].id, "RUN_EVENT", run.id]);
  });

  it("keeps Flashpoints and branches asleep, and lets only admins at them once they wake", async () => {
    await refused(events.addFlashpoint(people.admin, words("A crack")), 403);
    await refused(events.addBranch(people.admin, { name: "Elsewhere", description: "Not here.", splitEventId: randomUUID() }), 403);
    vi.stubEnv("FEATURE_TIMELINE_BRANCHES", "true");
    await refused(events.addFlashpoint(people.mod, words("A crack")), 403);
    const { id } = await events.addFlashpoint(people.admin, words("A crack"));
    const branch = await events.addBranch(people.admin, { name: "Elsewhere", description: "Not here.", splitEventId: id });
    await refused(events.addBranch(people.admin, { name: "Again", description: "No.", splitEventId: id }), 409);
    const deeper = await events.addFlashpoint(people.admin, words("A crack in the crack", { branchId: branch.id }));
    const second = await events.addBranch(people.admin, { name: "Further", description: "Two deep.", splitEventId: deeper.id });
    expect(second.parentBranchId).toBe(branch.id);
    const third = await events.addFlashpoint(people.admin, words("One too many", { branchId: second.id }));
    await refused(events.addBranch(people.admin, { name: "No", description: "Three deep.", splitEventId: third.id }), 422, /two deep/);
    await refused(events.deleteEvent(people.admin, id), 409);
    await events.archiveBranch(people.admin, second.id);
    expect((await read.getStream(null)).branches).toHaveLength(2);
    vi.stubEnv("FEATURE_TIMELINE_BRANCHES", "false");
    const asleep = await read.getStream(people.admin);
    expect(asleep.branches).toBeNull();
    expect(asleep.events.some((e) => e.type === "FLASHPOINT" || e.branchId)).toBe(false);
    expect(await read.getEvent(people.admin, id)).toBeNull();
    await db.timelineEvent.updateMany({ data: { branchId: null } });
    await db.timelineBranch.deleteMany({ where: { parentBranchId: { not: null } } });
    await db.timelineBranch.deleteMany();
  });
});
