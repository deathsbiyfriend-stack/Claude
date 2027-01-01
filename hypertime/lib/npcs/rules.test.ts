import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "../roles";
import type { CombatLog } from "../combat-engine";

/**
 * The rules for NPCs against a real database, so it only runs when it is given one it may fill:
 *   NPC_TEST_DB=postgresql://… npx vitest run lib/npcs
 * The database needs the migrations and nothing else.
 */
const TEST_DB = process.env.NPC_TEST_DB;
if (TEST_DB) process.env.DATABASE_URL = TEST_DB;
vi.mock("../realtime", async (original) => ({ ...(await original<object>()), getIO: () => null, endSessions: () => undefined }));

const NAMES = ["bruce", "clark", "diana", "mod", "admin"] as const;
type Name = (typeof NAMES)[number];
const DAY = 86_400_000;
const LONG = "They have been around for longer than anybody can remember, and they know more than they say.";

describe.skipIf(!TEST_DB)("NPCs", { timeout: 20_000 }, () => {
  let db: typeof import("../db").db;
  let cast: typeof import("./cast");
  let office: typeof import("./office");
  let forum: typeof import("../forum");
  let combat: typeof import("../combat");
  let characters: typeof import("../characters");
  let moderation: typeof import("../moderation");
  let claims: typeof import("../claims");
  let cards: typeof import("../cards/cards");
  let economy: typeof import("../economy");
  let queue: typeof import("../moderation-queue");
  let profile: typeof import("../profile");
  let home: typeof import("../home");
  let schemas: typeof import("../schemas");
  let plain: object;
  const people = {} as Record<Name, Viewer>;
  const heroes = {} as Record<Name, string>;
  let ours = false;

  const refused = async (work: Promise<unknown>, status: number, message?: RegExp) => {
    const error = (await work.then(() => null, (e) => e)) as { status?: number; message: string } | null;
    expect(error, "it went through").not.toBeNull();
    expect(error!.status, error!.message).toBe(status);
    if (message) expect(error!.message).toMatch(message);
  };
  /** Six attributes that add up to this, as even as they can be. */
  const spread = (total: number) => {
    const base = Math.floor(total / 6);
    const keys = ["strength", "speed", "intelligence", "durability", "energy", "combat"];
    return Object.fromEntries(keys.map((k, i) => [k, base + (i < total % 6 ? 1 : 0)]));
  };
  const sheet = (name: string, total: number, more: object = {}) =>
    schemas.npcSchema.parse({ name, backstory: LONG, portraitUrl: null, abilities: [], cosmetics: [], stats: spread(total), weaknesses: [{ kind: "broad", type: "heat", why: "Fire hurts, and there is a lot of it in this city." }], ...more });
  const make = (who: Name, name: string, total = 100, more: object = {}) => cast.createNpc(people[who], sheet(name, total, more));
  const hero = async (who: Name, name: string, total: number, alias: string | null = null) => {
    const c = await db.character.create({ data: { userId: people[who].id, name, alias, kind: "CANON", backstory: LONG, moderationStatus: "PENDING", approved: false, stats: { create: { ...spread(total), total, rank: "Epic" } } } });
    await moderation.review(people.admin, { targetType: "CHARACTER", targetId: c.id, action: "APPROVE" });
    return c.id;
  };
  const strength = (id: string, total: number) => db.characterStats.update({ where: { characterId: id }, data: { ...spread(total), total } });
  const look = (more: object = {}) => cards.lookSchema.parse({ name: "Main", use: "MAIN", design: { ...plain, ...more } });
  const tier = async (who: Name, boosterTier: number) => {
    await db.user.update({ where: { id: people[who].id }, data: { boosterTier } });
    people[who] = { ...people[who], boosterTier };
  };
  const thread = async (who: Name, characterId: string | null = null) => (await forum.createThread(people[who], { title: `A thread of ${who}`, category: "gotham", content: LONG, characterId: characterId ?? heroes[who] })).id;
  const approve = (id: string, action: "APPROVE" | "DENY" = "APPROVE", comment?: string) => moderation.review(people.mod, { targetType: "CHARACTER", targetId: id, action, comment });
  const row = (id: string) => db.character.findUnique({ where: { id }, include: { stats: true, phone: true } });
  const deletedAgo = (id: string, days: number) => db.character.update({ where: { id }, data: { droppedAt: new Date(Date.now() - days * DAY) } });
  const notesOf = async (who: Name) => (await db.notification.findMany({ where: { userId: people[who].id }, orderBy: { createdAt: "asc" } })).map((n) => `${n.title}|${n.body ?? ""}`);

  beforeAll(async () => {
    ({ db } = await import("../db"));
    if (await db.user.count({ where: { NOT: { email: { endsWith: "@npc.example.com" } } } })) throw new Error("NPC_TEST_DB is in use. Give this test an empty one.");
    ours = true;
    [cast, office, forum, combat, characters, moderation, claims, cards, economy, queue, profile, home, schemas] = await Promise.all([import("./cast"), import("./office"), import("../forum"), import("../combat"), import("../characters"), import("../moderation"), import("../claims"), import("../cards/cards"), import("../economy"), import("../moderation-queue"), import("../profile"), import("../home"), import("../schemas")]);
    plain = (await import("../cards/design")).DEFAULT_DESIGN;
  });
  beforeEach(async () => {
    (globalThis as unknown as { rateBuckets?: Map<string, unknown> }).rateBuckets?.clear();
    await db.moderationAction.deleteMany();
    await db.thread.deleteMany();
    await db.user.deleteMany();
    await db.board.upsert({ where: { slug: "gotham" }, update: {}, create: { slug: "gotham", name: "Gotham", about: "Rain.", art: "/art/x.webp", section: "Earth", order: 1 } });
    if ((await db.rankThreshold.count()) === 0) for (const [order, rankName, minTotal, maxTotal] of [[1, "Epic", 0, 99], [2, "Legendary", 100, 199], [3, "Mythological", 200, 299], [4, "Veteran", 300, null]] as const) await db.rankThreshold.create({ data: { order, rankName, minTotal, maxTotal, hpBonus: 0, attackBonus: 0 } as never });
    for (const name of NAMES) {
      const user = await db.user.create({ data: { email: `${name}@npc.example.com`, username: name, passwordHash: "none", role: name === "mod" ? "MODERATOR" : name === "admin" ? "ADMIN" : "USER" } });
      people[name] = { ...user, settings: {} as Viewer["settings"], needsConfirm: false } as unknown as Viewer;
    }
    heroes.bruce = await hero("bruce", "Bruce Wayne", 200, "Batman");
    heroes.clark = await hero("clark", "Clark Kent", 200, "Superman");
  });
  afterAll(async () => {
    if (!ours) return;
    await db.moderationAction.deleteMany();
    await db.thread.deleteMany();
    await db.user.deleteMany();
    await db.$disconnect();
  });

  describe("making one", () => {
    it("needs an approved character first", async () => {
      await refused(make("diana", "Etta Candy", 50), 409, /at least one approved character first/);
    });
    it("holds them to half of the strongest character, and to a least", async () => {
      await strength(heroes.bruce, 80);
      await refused(make("bruce", "Alfred", 50), 422, /exactly 40, because your strongest character, Batman, has 80/);
      await refused(make("bruce", "Alfred", 39), 422);
      await make("bruce", "Alfred", 40);
      await strength(heroes.bruce, 200);
      await refused(make("bruce", "Lucius", 40), 422, /between 50 and 100/);
      await refused(make("bruce", "Lucius", 101), 422);
      await make("bruce", "Lucius", 100);
      await strength(heroes.bruce, 400);
      await refused(make("bruce", "Leslie", 160), 422, /between 50 and 150/);
      await make("bruce", "Leslie", 150);
    });
    it("does not let one attribute take it all", async () => {
      await refused(make("bruce", "Ace", 100, { stats: { ...spread(100), strength: 45, speed: 5, intelligence: 14, durability: 12, energy: 12, combat: 12 } }), 422, /Strength can be at most 40/);
    });
    it("looks only at characters in play, and never at other NPCs", async () => {
      await make("bruce", "Big one", 100, {});
      await strength(heroes.bruce, 80);
      expect((await cast.npcRoom(db, people.bruce.id)).range).toEqual({ cap: 40, floor: 40 });
      await db.character.update({ where: { id: heroes.bruce }, data: { approved: false } });
      await refused(make("bruce", "Another", 40), 409, /approved character first/);
    });
    it("has room for five, and for more with a boost", async () => {
      for (let i = 1; i <= 5; i++) await make("bruce", `Guard ${i}`);
      await refused(make("bruce", "Guard 6"), 409, /5 NPCs, and that is all/);
      await tier("bruce", 1);
      for (let i = 6; i <= 8; i++) await make("bruce", `Guard ${i}`);
      await refused(make("bruce", "Guard 9"), 409);
      await tier("bruce", 3);
      for (let i = 9; i <= 15; i++) await make("bruce", `Guard ${i}`);
      await refused(make("bruce", "Guard 16"), 409, /all you have room for\. Delete one first\.$/);
      // The boost ends: nobody is taken away, and there is only no room for more.
      await tier("bruce", 0);
      expect(await cast.npcRoom(db, people.bruce.id)).toMatchObject({ count: 15, cap: 5 });
    });
    it("keeps two tabs from sharing the last place", async () => {
      for (let i = 1; i <= 4; i++) await make("bruce", `Guard ${i}`);
      const done = await Promise.allSettled([make("bruce", "One"), make("bruce", "Two"), make("bruce", "Three")]);
      expect(done.filter((d) => d.status === "fulfilled")).toHaveLength(1);
    });
    it("gives each of a player's NPCs a name of its own", async () => {
      await make("bruce", "Alfred");
      await refused(make("bruce", "alfred"), 409, /already is an NPC called Alfred/);
      await make("clark", "Alfred");
      // Two at the same moment: the database has the last word.
      const twice = await Promise.allSettled([make("bruce", "Lucius"), make("bruce", "Lucius")]);
      expect(twice.filter((d) => d.status === "fulfilled")).toHaveLength(1);
    });
    it("is no way around a claim", async () => {
      await refused(make("bruce", "Clark Kent"), 409, /Superman is played by clark/);
      await refused(make("bruce", "Superman"), 409);
      await refused(make("bruce", "Somebody", 100, { alias: "clark kent" }), 409);
      await refused(make("clark", "Clark Kent"), 409, /You play Superman yourself/);
      // Another holder of the same mantle is somebody else.
      await make("bruce", "Azrael", 100, { alias: "Batman" });
    });
    it("waits for a moderator, unless its player is trusted or staff", async () => {
      expect(await make("bruce", "Alfred")).toMatchObject({ status: "PENDING" });
      const t = await thread("clark");
      await db.post.createMany({ data: Array.from({ length: 20 }, () => ({ threadId: t, authorId: people.clark.id, content: "Up, up and away.", moderationStatus: "APPROVED" as const })) });
      expect(await make("clark", "Jimmy Olsen")).toMatchObject({ status: "APPROVED" });
      expect((await queue.getQueue()).npcs.map((n) => n.name)).toEqual(["Alfred"]);
      expect(await moderation.pendingCounts()).toMatchObject({ npcs: 1, characters: 0 });
      // One that is turned down starts the count again.
      const { id } = await make("clark", "Perry White");
      await claims.rejectCharacter(people.mod, id, "Not like this.");
      expect(await make("clark", "Lana Lang")).toMatchObject({ status: "PENDING" });
    });
    it("shows a moderator whether it fits", async () => {
      await make("bruce", "Alfred", 100);
      expect((await queue.getQueue()).npcs[0]).toMatchObject({ fits: true, strongest: { name: "Batman", total: 200 }, range: { floor: 50, cap: 100 } });
      await strength(heroes.bruce, 100);
      expect((await queue.getQueue()).npcs[0]).toMatchObject({ fits: false });
    });
    it("reads the NPCs of boosters first", async () => {
      await make("clark", "Jimmy");
      await make("bruce", "Alfred");
      await tier("bruce", 1);
      expect((await queue.getQueue()).npcs.map((n) => n.name)).toEqual(["Alfred", "Jimmy"]);
    });
  });

  describe("what a moderator decides", () => {
    it("brings no phone, no claim and no coins", async () => {
      const { id } = await make("bruce", "Alfred");
      const before = await db.user.findUniqueOrThrow({ where: { id: people.bruce.id } });
      await approve(id);
      expect(await row(id)).toMatchObject({ approved: true, claimedAs: null, phone: null, weakTo: null });
      expect((await db.user.findUniqueOrThrow({ where: { id: people.bruce.id } })).coins).toBe(before.coins);
      const { settlePhones, minePhones } = await import("../phone/accounts");
      await settlePhones();
      expect((await row(id))!.phone).toBeNull();
      expect((await minePhones(people.bruce)).map((p) => p.name)).toEqual(["Batman"]);
    });
    it("can be tried again after a no", async () => {
      const { id } = await make("bruce", "Alfred");
      await approve(id, "DENY", "He is British.");
      expect((await notesOf("bruce")).at(-1)).toBe("Needs changes: Alfred|He is British.");
      expect((await home.deskFor(people.bruce)).tasks.map((t) => t.title)).toEqual(["Alfred needs changes"]);
      expect(await cast.updateNpc(people.bruce, id, sheet("Alfred Pennyworth", 100))).toMatchObject({ status: "PENDING" });
      expect((await queue.getQueue()).npcs[0]).toMatchObject({ name: "Alfred Pennyworth", lastRequest: "He is British." });
      await approve(id);
      expect((await characters.listRoster({ cast: "only" })).map((c) => c.name)).toEqual(["Alfred Pennyworth"]);
    });
    it("can be taken back", async () => {
      const { id } = await make("bruce", "Alfred");
      await refused(claims.rejectCharacter(people.mod, id, "No."), 409);
      await approve(id);
      await claims.rejectCharacter(people.mod, id, "He keeps winning fights.");
      expect(await row(id)).toMatchObject({ approved: false, moderationStatus: "DENIED", modComment: "He keeps winning fights." });
      expect(await db.announcement.count({ where: { characterId: id } })).toBe(0);
    });
  });

  describe("changing one", () => {
    it("goes up at once, as long as it stays in range", async () => {
      const { id } = await make("bruce", "Alfred");
      await approve(id);
      expect(await cast.updateNpc(people.bruce, id, sheet("Alfred Pennyworth", 60))).toMatchObject({ status: "APPROVED" });
      expect(await row(id)).toMatchObject({ approved: true, name: "Alfred Pennyworth", stats: { total: 60 } });
      expect(await moderation.pendingCounts()).toMatchObject({ npcs: 0 });
      await refused(cast.updateNpc(people.bruce, id, sheet("Alfred", 101)), 422);
      await refused(cast.updateNpc(people.bruce, id, sheet("Alfred", 49)), 422);
    });
    it("leaves the points alone when only the words change", async () => {
      const { id } = await make("bruce", "Alfred", 100);
      await approve(id);
      await strength(heroes.bruce, 100);
      await cast.updateNpc(people.bruce, id, sheet("Alfred Pennyworth", 100));
      await refused(cast.updateNpc(people.bruce, id, sheet("Alfred Pennyworth", 90)), 422, /exactly 50/);
    });
    it("keeps the names apart", async () => {
      const { id } = await make("bruce", "Alfred");
      await make("bruce", "Lucius");
      await refused(cast.updateNpc(people.bruce, id, sheet("Lucius", 100)), 409);
      await refused(cast.updateNpc(people.bruce, id, sheet("Clark Kent", 100)), 409);
      await cast.updateNpc(people.bruce, id, sheet("ALFRED", 100));
    });
    it("is only for its player", async () => {
      const { id } = await make("bruce", "Alfred");
      await refused(cast.updateNpc(people.clark, id, sheet("Alfred", 100)), 404);
      await approve(id);
      await refused(cast.updateNpc(people.clark, id, sheet("Alfred", 100)), 403);
      await refused(cast.updateNpc(people.mod, id, sheet("Alfred", 100)), 403);
      await refused(cast.updateNpc(people.bruce, heroes.bruce, sheet("Alfred", 100)), 404);
      await refused(characters.updateCharacter(people.bruce, id, sheet("Alfred", 99)), 404);
    });
  });

  describe("deleting and bringing back", () => {
    it("takes them out of every list, and keeps old posts", async () => {
      const { id } = await make("bruce", "Alfred");
      await approve(id);
      const t = await thread("bruce", id);
      await cast.deleteNpc(people.bruce, id, "He retired.");
      expect(await row(id)).toMatchObject({ approved: false, moderationStatus: "APPROVED", deletionReason: "He retired.", deletedById: people.bruce.id });
      expect(await characters.listRoster({ cast: "only" })).toEqual([]);
      expect((await profile.getProfile("bruce", people.clark))!.npcs).toEqual([]);
      expect(await cast.myCast(people.bruce)).toMatchObject({ room: { count: 0 }, cast: [], deleted: [{ id }] });
      const view = await (await import("../thread-view")).getThread(t, people.clark);
      expect(view!.posts[0]).toMatchObject({ character: { name: "Alfred", isNpc: true, droppedAt: expect.any(Date) }, nobody: false });
      await refused(forum.createPost(people.bruce, { threadId: t, content: "I am back.", characterId: id }), 400, /has been deleted/);
      await refused(cast.deleteNpc(people.bruce, id, null), 409);
      // Everybody can still read who that was. Only their player reads why they are gone.
      expect((await characters.getCharacter(id, people.clark))!.deletion).toBeNull();
      expect((await characters.getCharacter(id, people.bruce))!.deletion).toEqual({ reason: "He retired.", byStaff: false });
    });
    it("comes back as it was, for thirty days", async () => {
      const [a, b] = [await make("bruce", "Alfred"), await make("bruce", "Lucius")];
      await approve(a.id);
      for (const { id } of [a, b]) await cast.deleteNpc(people.bruce, id, null);
      expect((await queue.getQueue()).npcs).toEqual([]);
      expect(await moderation.pendingCounts()).toMatchObject({ npcs: 0 });
      await refused(approve(b.id), 409);
      expect(await cast.restoreNpc(people.bruce, a.id)).toMatchObject({ live: true });
      expect(await cast.restoreNpc(people.bruce, b.id)).toMatchObject({ live: false });
      expect(await row(a.id)).toMatchObject({ approved: true, droppedAt: null, deletedById: null, deletionReason: null });
      expect((await queue.getQueue()).npcs.map((n) => n.id)).toEqual([b.id]);
      await cast.deleteNpc(people.bruce, a.id, null);
      await deletedAgo(a.id, 29.9);
      await refused(cast.restoreNpc(people.clark, a.id), 403);
      await deletedAgo(a.id, 30);
      await refused(cast.restoreNpc(people.bruce, a.id), 410, /cannot be brought back any more/);
    });
    it("needs a free name and a free place again", async () => {
      const { id } = await make("bruce", "Alfred");
      await cast.deleteNpc(people.bruce, id, null);
      const second = await make("bruce", "Alfred");
      await refused(cast.restoreNpc(people.bruce, id), 409, /called Alfred/);
      await cast.deleteNpc(people.bruce, second.id, null);
      for (let i = 1; i <= 5; i++) await make("bruce", `Guard ${i}`);
      await refused(cast.restoreNpc(people.bruce, id), 409, /5 of 5 places/);
    });
    it("lets an admin delete anybody's, and then only staff bring them back", async () => {
      const { id } = await make("bruce", "Alfred");
      await refused(cast.deleteNpc(people.clark, id, null), 404);
      await refused(cast.deleteNpc(people.mod, id, null), 403);
      await cast.deleteNpc(people.admin, id, "Too much.");
      expect((await notesOf("bruce")).at(-1)).toMatch(/^Alfred was deleted\|Too much\./);
      await refused(cast.restoreNpc(people.bruce, id), 403, /An admin deleted Alfred/);
      await cast.restoreNpc(people.admin, id);
    });
    it("is erased by an admin once nobody can bring them back, and posts say so", async () => {
      const { id } = await make("bruce", "Alfred");
      await approve(id);
      const t = await thread("bruce", id);
      await db.cardLook.create({ data: { characterId: id, name: "Main", use: "MAIN", design: {} } });
      await refused(office.eraseNpc(people.admin, id), 409, /Delete Alfred first/);
      await cast.deleteNpc(people.bruce, id, null);
      await refused(office.eraseNpc(people.admin, id), 409, /30 more days/);
      await deletedAgo(id, 31);
      await refused(office.eraseNpc(people.mod, id), 403);
      await office.eraseNpc(people.admin, id);
      expect(await row(id)).toBeNull();
      expect(await db.characterStats.count({ where: { characterId: id } })).toBe(0);
      expect(await db.cardLook.count({ where: { characterId: id } })).toBe(0);
      expect((await (await import("../thread-view")).getThread(t, null))!.posts[0]).toMatchObject({ character: null, nobody: true });
      expect(await db.moderationAction.findFirst({ where: { action: "NPC_HARD_DELETE" } })).toMatchObject({ comment: "Alfred, of bruce" });
      await refused(office.eraseNpc(people.admin, heroes.bruce), 404);
    });
    it("sweeps away whoever never did anything", async () => {
      const [idle, busy, fresh] = [await make("bruce", "Idle"), await make("bruce", "Busy"), await make("bruce", "Fresh")];
      await approve(busy.id);
      await thread("bruce", busy.id);
      for (const { id } of [idle, busy, fresh]) await cast.deleteNpc(people.bruce, id, null);
      for (const { id } of [idle, busy]) await deletedAgo(id, 31);
      expect(await office.sweepNpcs()).toBe(1);
      expect([await row(idle.id), await row(busy.id), await row(fresh.id)].map(Boolean)).toEqual([false, true, true]);
    });
  });

  describe("writing", () => {
    it("is for their player, in threads and in posts", async () => {
      const { id } = await make("bruce", "Alfred");
      await refused(thread("bruce", id), 409, /not approved for play/);
      await approve(id);
      const t = await thread("bruce", id);
      await forum.createPost(people.bruce, { threadId: t, content: "Dinner is served, sir.", characterId: id });
      await refused(forum.createPost(people.clark, { threadId: t, content: "Hello.", characterId: id }), 403, /somebody else’s NPC/);
      await refused(forum.createPost(people.clark, { threadId: t, content: "Hello.", characterId: heroes.bruce }), 404);
      const { speakersFor } = await import("./speakers");
      expect((await speakersFor(people.bruce)).map((s) => s.name)).toEqual(["Bruce Wayne", "Alfred"]);
      expect((await speakersFor(people.clark)).map((s) => s.name)).toEqual(["Clark Kent"]);
    });
    it("leaves the rankings, the slots and the immunities to the characters people play", async () => {
      const { id } = await make("bruce", "Alfred", 100);
      await approve(id);
      expect((await characters.listRoster({ ranked: true })).map((c) => c.name).sort()).toEqual(["Bruce Wayne", "Clark Kent"]);
      expect((await characters.listRoster()).map((c) => c.name)).toContain("Alfred");
      expect((await characters.listRoster({ cast: "without" })).map((c) => c.name)).not.toContain("Alfred");
      expect((await characters.getCharacter(id, null))!.place).toBeNull();
      expect(await characters.allowance(db, people.bruce.id)).toMatchObject({ canon: 1, freeOriginals: 1 });
      const { askImmunity } = await import("../immunity");
      await refused(askImmunity(people.bruce, id, { kind: "type", subject: "cold", reason: LONG, weakness: "Tea", weaknessReason: LONG }), 400, /no phone or Pulse/);
      const [rank, training, resistance] = await Promise.all((["RANK_UP", "ATTRIBUTE_UP", "RESISTANCE"] as const).map((type) => db.shopItem.create({ data: { sku: `test-${type}`, name: `Test ${type}`, description: "x", type, cost: 1, value: 1 } as never })));
      await db.user.update({ where: { id: people.bruce.id }, data: { coins: 10_000 } });
      await refused(economy.buyRank(people.bruce.id, { itemId: rank.id, characterId: id, to: "Legendary", price: 1 }), 400, /because they are an NPC/);
      await refused(economy.buyItem(people.bruce.id, { itemId: training.id, characterId: id, attribute: "combat" }), 400);
      await refused(economy.buyItem(people.bruce.id, { itemId: resistance.id, characterId: id, damageType: "cold" }), 400);
      await db.shopItem.deleteMany({ where: { name: { startsWith: "Test " } } });
    });
    it("lets an admin move anybody’s NPC out of the ranking and back", async () => {
      const { id } = await make("bruce", "Alfred", 100);
      await approve(id);
      const { id: mayor } = await make("mod", "The Mayor", 900, { forForum: true });
      const told = () => db.notification.findMany({ where: { title: { contains: "the ranking" } }, orderBy: { createdAt: "asc" }, select: { userId: true, title: true } });
      for (const npc of [id, mayor]) await characters.setRanked(people.admin, npc, false);
      const roster = await characters.listRoster();
      // Whoever is out comes after everybody who is in, however strong they are.
      expect(roster.filter((c) => c.unranked).map((c) => c.name)).toEqual(["The Mayor", "Alfred"]);
      expect(roster.slice(-2).map((c) => c.name)).toEqual(["The Mayor", "Alfred"]);
      expect((await characters.getCharacter(id, null))!.stats!.total).toBe(100);
      // Their player is told. Nobody is told about the forum's own.
      expect(await told()).toEqual([{ userId: people.bruce.id, title: "Alfred is now beyond the ranking" }]);
      await characters.setRanked(people.admin, id, true);
      expect((await characters.listRoster()).filter((c) => c.unranked).map((c) => c.name)).toEqual(["The Mayor"]);
      expect((await told()).map((n) => n.title)).toEqual(["Alfred is now beyond the ranking", "Alfred is back in the ranking"]);
      expect((await characters.listRoster({ ranked: true })).map((c) => c.name).sort()).toEqual(["Bruce Wayne", "Clark Kent"]);
    });
    it("counts on the Time Stream like anybody of theirs", async () => {
      const { id } = await make("bruce", "Alfred");
      await approve(id);
      const events = await import("../timeline/events");
      const read = await import("../timeline/read");
      const era = await db.timelineEra.findFirstOrThrow({ orderBy: { order: "asc" } });
      const event = (more: object) => schemas.eventSchema.parse({ title: "Dinner at the manor", description: LONG, eraId: era.id, ...more });
      const made = await events.addEvent(people.bruce, event({ characterIds: [id, heroes.bruce] }));
      await refused(events.addEvent(people.clark, event({ characterIds: [id] })), 422, /your own approved characters and NPCs/);
      expect((await read.getEvent(people.bruce, made.id))!.characters.map((c) => [c.name, c.npc ?? false])).toEqual([["Alfred", true], ["Batman", false]]);
      await cast.deleteNpc(people.bruce, id, null);
      expect((await read.getEvent(people.bruce, made.id))!.characters.map((c) => c.name)).toEqual(["Batman"]);
      await db.timelineEvent.deleteMany();
    });
  });

  describe("in a fight", () => {
    const turn = async (who: Name, encounterId: string, attackerId: string, defenderId: string, type: "strike" | "yield" = "strike") => (await combat.resolve(people[who], { encounterId, attackerId, defenderId, action: { type }, narration: "" })).log as CombatLog;
    it("stands up to another player, who has to say yes first", async () => {
      const { id } = await make("bruce", "Alfred");
      await approve(id);
      const t = await thread("bruce", id);
      const { id: fight, first } = await combat.challenge(people.clark, { threadId: t, attackerId: heroes.clark, defenderId: id });
      expect(first).toBeNull();
      expect((await notesOf("bruce")).at(-1)).toMatch(/^Superman challenged Alfred/);
      await refused(cast.deleteNpc(people.bruce, id, null), 409, /in a fight/);
      await refused(cast.updateNpc(people.bruce, id, sheet("Alfred", 100)), 409);
      await refused(office.moveNpc(people.admin, id, "clark"), 409);
      await combat.respond(people.bruce, { encounterId: fight, accept: true });
      const open = (await combat.getOpenEncounter(t))!;
      const alfredFirst = open.turnCharacterId === id;
      if (!alfredFirst) await turn("clark", fight, heroes.clark, id);
      await refused(turn("clark", fight, id, heroes.clark), 403);
      await turn("bruce", fight, id, heroes.clark);
      await turn("bruce", fight, id, heroes.clark, "yield");
      // Beating the butler is nothing to put on a record, and nothing for the news.
      expect((await characters.getCharacter(heroes.clark, null))!.record).toEqual({ wins: 0, losses: 0, upsets: 0 });
      expect((await characters.getCharacter(id, null))!.record).toEqual({ wins: 0, losses: 1, upsets: 0 });
      expect(await db.pulsePost.count({ where: { newsKey: `fight:${fight}` } })).toBe(0);
    });
    it("can be fought by their own player, who then plays both sides", async () => {
      const { id } = await make("bruce", "Alfred");
      await approve(id);
      const t = await thread("bruce", id);
      const told = (await notesOf("bruce")).length;
      const { id: fight, first } = await combat.challenge(people.bruce, { threadId: t, attackerId: heroes.bruce, defenderId: id });
      expect(["Batman", "Alfred"]).toContain(first);
      for (let i = 0; i < 4; i++) {
        const { turnCharacterId } = (await combat.getOpenEncounter(t))!;
        await turn("bruce", fight, turnCharacterId!, turnCharacterId === id ? heroes.bruce : id);
      }
      expect((await home.deskFor(people.bruce)).tasks).toHaveLength(1);
      expect((await notesOf("bruce")).length).toBe(told);
      const second = await hero("bruce", "Tim Drake", 99);
      await refused(combat.challenge(people.bruce, { threadId: await thread("bruce"), attackerId: heroes.bruce, defenderId: second }), 422, /has to be an NPC/);
    });
  });

  describe("the forum's own", () => {
    const joker = (who: Name = "mod") => make(who, "The Mayor", 900, { forForum: true });
    it("are made by staff, without limits", async () => {
      await refused(joker("bruce"), 403);
      const { id, status } = await joker();
      expect(status).toBe("APPROVED");
      expect(await row(id)).toMatchObject({ isSystemNpc: true, stats: { total: 900 } });
      expect(await cast.npcRoom(db, people.mod.id)).toMatchObject({ count: 0, strongest: null });
      await refused(make("mod", "My own", 50), 409, /approved character first/);
      expect((await profile.getProfile("mod", people.clark))!.npcs).toEqual([]);
    });
    it("can be written and fought as by everybody, and changed by staff", async () => {
      const { id } = await joker();
      const t = await thread("bruce", id);
      await forum.createPost(people.clark, { threadId: t, content: "No comment.", characterId: id });
      await refused(cast.updateNpc(people.bruce, id, sheet("The Mayor", 900)), 403, /Only staff/);
      await cast.updateNpc(people.admin, id, sheet("Mayor Hill", 901));
      await refused(cards.saveLook(people.bruce, id, null, look()), 404);
      await cards.saveLook(people.admin, id, null, look());
      const { id: fight, first } = await combat.challenge(people.clark, { threadId: t, attackerId: heroes.clark, defenderId: id });
      expect(first).not.toBeNull();
      const { turnCharacterId, fighters } = (await combat.getOpenEncounter(t))!;
      expect(fighters.map((f) => [f.player, f.cast])).toEqual([["clark", null], ["clark", "forum"]]);
      const other = turnCharacterId === id ? heroes.clark : id;
      await refused(combat.resolve(people.bruce, { encounterId: fight, attackerId: turnCharacterId!, defenderId: other, action: { type: "strike" }, narration: "" }), 403);
      await combat.resolve(people.clark, { encounterId: fight, attackerId: turnCharacterId!, defenderId: other, action: { type: "strike" }, narration: "" });
    });
  });

  describe("moving house", () => {
    it("goes to another player, who hears about it", async () => {
      const { id } = await make("bruce", "Alfred");
      await approve(id);
      await refused(office.moveNpc(people.mod, id, "clark"), 403);
      await refused(office.moveNpc(people.admin, id, "nobody"), 404);
      await refused(office.moveNpc(people.admin, id, "bruce"), 409);
      await office.moveNpc(people.admin, id, "Clark");
      expect((await cast.myCast(people.clark)).cast.map((c) => c.id)).toEqual([id]);
      expect((await cast.myCast(people.bruce)).cast).toEqual([]);
      expect((await notesOf("bruce")).at(-1)).toMatch(/^Alfred is now one of clark’s NPCs/);
      expect((await notesOf("clark")).at(-1)).toMatch(/^Alfred is yours now/);
      expect(await db.moderationAction.findFirst({ where: { action: "NPC_TRANSFER" } })).toMatchObject({ comment: "From bruce to clark" });
      await refused(cast.updateNpc(people.bruce, id, sheet("Alfred", 100)), 403);
      await office.moveNpc(people.admin, id, null);
      expect(await row(id)).toMatchObject({ isSystemNpc: true });
      await office.moveNpc(people.admin, id, "bruce");
      expect(await row(id)).toMatchObject({ isSystemNpc: false, userId: people.bruce.id });
      await make("clark", "Alfred");
      await refused(office.moveNpc(people.admin, id, "clark"), 409, /already has an NPC called Alfred/);
    });
    it("takes off what the new player does not have", async () => {
      const { id } = await make("bruce", "Alfred");
      await approve(id);
      const { PIECES } = await import("../cards/catalog");
      const frame = PIECES.find((p) => p.part === "frame" && p.price !== undefined)!;
      const item = await db.shopItem.upsert({ where: { sku: frame.sku }, update: {}, create: { sku: frame.sku, name: "A frame", description: "x", type: "COSMETIC", cosmeticType: "CARD", cost: 1, value: 0 } as never });
      const framed = look({ frame: frame.key });
      await refused(cards.saveLook(people.bruce, id, null, framed), 403);
      await db.inventory.create({ data: { userId: people.bruce.id, itemId: item.id } });
      await cards.saveLook(people.bruce, id, null, framed);
      expect(await db.inventory.count({ where: { userId: people.bruce.id } })).toBe(1);
      await office.moveNpc(people.admin, id, "clark");
      expect((await cards.cardsFor([id], null))[id].design.frame).not.toBe(frame.key);
    });
    it("finds whoever is left without a player, and hides them until somebody takes over", async () => {
      const { id } = await make("bruce", "Alfred");
      await approve(id);
      const { banUser, liftBan } = await import("../bans");
      await banUser(people.admin, { userId: people.bruce.id, days: 7, reason: "Shouting." });
      expect((await office.npcOffice()).adrift).toEqual([]);
      await banUser(people.admin, { userId: people.bruce.id, days: null, reason: "Shouting." });
      expect((await office.npcOffice()).adrift.map((n) => n.name)).toEqual(["Alfred"]);
      expect((await characters.listRoster()).map((c) => c.name)).not.toContain("Alfred");
      expect((await profile.getProfile("bruce", people.clark))!.npcs).toEqual([]);
      await liftBan(people.admin, people.bruce.id);
      expect((await characters.listRoster()).map((c) => c.name)).toContain("Alfred");
      await banUser(people.admin, { userId: people.bruce.id, days: null, reason: "Shouting." });
      await office.moveNpc(people.admin, id, "clark");
      expect((await office.npcOffice()).adrift).toEqual([]);
      expect(await db.moderationAction.count({ where: { action: "NPC_ADOPT" } })).toBe(1);
      expect((await characters.listRoster()).map((c) => c.name)).toContain("Alfred");
    });
  });

  describe("what a moderator earns", () => {
    const purse = async (who: Name) => (await db.user.findUniqueOrThrow({ where: { id: people[who].id } })).coins;
    const waiting = (id: string) => db.character.update({ where: { id }, data: { moderationStatus: "PENDING" } });
    const fresh = (who: Name, name: string) => db.character.create({ data: { userId: people[who].id, name, kind: "CANON", backstory: LONG, moderationStatus: "PENDING", approved: false, stats: { create: { ...spread(100), total: 100, rank: "Epic" } } } });

    it("is 20 for something new and 5 for something that comes back, whatever they decide", async () => {
      const { id } = await fresh("clark", "Kara Zor-El");
      expect(await approve(id, "DENY", "Say more.")).toMatchObject({ status: "DENIED", coins: 20 });
      await waiting(id);
      expect(await approve(id)).toMatchObject({ status: "APPROVED", coins: 5 });
      await waiting(id);
      expect(await moderation.review(people.admin, { targetType: "CHARACTER", targetId: id, action: "APPROVE" })).toMatchObject({ coins: 5 });
      expect(await purse("mod")).toBe(25);
      expect((await db.coinTransaction.findMany({ where: { userId: people.mod.id }, orderBy: { createdAt: "asc" } })).map((t) => `${t.amount} ${t.reason}`)).toEqual(["20 Reviewed a submission", "5 Reviewed an edit"]);
    });
    it("is paid once, to whoever was first", async () => {
      const { id } = await fresh("clark", "Kara Zor-El");
      const before = await purse("admin");
      const both = await Promise.allSettled([approve(id), moderation.review(people.admin, { targetType: "CHARACTER", targetId: id, action: "APPROVE" })]);
      expect(both.filter((b) => b.status === "fulfilled")).toHaveLength(1);
      expect((await purse("mod")) + (await purse("admin")) - before).toBe(20);
    });
    it("is nothing for their own work, and nothing for a post", async () => {
      const mine = await fresh("admin", "Barbara Gordon");
      const before = await purse("admin");
      expect(await moderation.review(people.admin, { targetType: "CHARACTER", targetId: mine.id, action: "DENY", comment: "Not yet." })).toMatchObject({ coins: 0 });
      expect(await purse("admin")).toBe(before);
      const id = await thread("clark");
      const post = await db.post.findFirstOrThrow({ where: { threadId: id } });
      expect(await moderation.review(people.mod, { targetType: "POST", targetId: post.id, action: "DENY", comment: "Not here." })).toMatchObject({ coins: 0 });
      expect(await purse("mod")).toBe(0);
    });
  });

  it("wears its card without the marks of its player", async () => {
    const { id } = await make("bruce", "Alfred");
    await approve(id);
    await tier("bruce", 2);
    const views = await cards.cardsFor([id, heroes.bruce], null);
    expect(views[id]).toMatchObject({ cast: "npc", booster: 0, immune: null, handle: null });
    expect(views[heroes.bruce]).toMatchObject({ cast: null, booster: 2 });
  });
});
