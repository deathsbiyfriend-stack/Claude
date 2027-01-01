import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "../roles";
import { closeSchema, threadSchema } from "../schemas";
import type { Turn } from "./turns";

/**
 * Who is in which thread, whose turn it is, and closing a story, against a real database:
 *   THREADS_TEST_DB=postgresql://… npx vitest run lib/threads
 * The database needs the migrations and nothing else.
 */
const TEST_DB = process.env.THREADS_TEST_DB;
if (TEST_DB) process.env.DATABASE_URL = TEST_DB;
vi.mock("../realtime", async (original) => ({ ...(await original<object>()), getIO: () => null, endSessions: () => undefined }));

const NAMES = ["dick", "kory", "vic", "mod"] as const;
type Name = (typeof NAMES)[number];
const SAID = "They have been on this roof since midnight, and the rain has not let up once.";
const HOUR = 3_600_000;

describe.skipIf(!TEST_DB)("The thread tracker", { timeout: 20_000 }, () => {
  let db: typeof import("../db").db;
  let forum: typeof import("../forum");
  let track: typeof import("./tracker");
  let closing: typeof import("./closing");
  let scene: typeof import("./scene");
  let combat: typeof import("../combat");
  let moderation: typeof import("../moderation");
  let jobs: typeof import("../jobs");
  const people = {} as Record<Name, Viewer>;
  const cast = {} as Record<"nightwing" | "robin" | "starfire" | "cyborg" | "gordon", string>;
  let ours = false;

  const refused = async (work: Promise<unknown>, status: number, message?: RegExp) => {
    const error = (await work.then(() => null, (e) => e)) as { status?: number; message: string } | null;
    expect(error, "it went through").not.toBeNull();
    if (message) expect(error!.message).toMatch(message);
    expect(error!.status ?? null, error!.message).toBe(status);
  };
  const even = { strength: 20, speed: 20, intelligence: 20, durability: 20, energy: 20, combat: 20, total: 120, rank: "Legendary" };
  const person = async (who: Name, alias: string, more: object = {}) =>
    (await db.character.create({ data: { userId: people[who].id, name: `${alias} (name)`, alias, kind: "CANON", backstory: SAID, moderationStatus: "APPROVED", approved: true, stats: { create: even }, ...more } })).id;

  const begin = async (who: Name = "dick", as: keyof typeof cast | null = "nightwing", more: object = {}) => (await forum.createThread(people[who], { title: "The Long Night", category: as ? "gotham" : "lounge", content: SAID, characterId: as && cast[as], ...more })).id;
  const say = async (who: Name, as: keyof typeof cast | null, threadId: string, content = SAID) => (await forum.createPost(people[who], { threadId, content, characterId: as && cast[as] })).id;
  const part = (threadId: string, as: keyof typeof cast) => db.threadParticipant.findUnique({ where: { threadId_characterId: { threadId, characterId: cast[as] } } });
  const turnIn = async (who: Name, as: keyof typeof cast, threadId: string): Promise<Turn | null> => (await track.tracker(people[who])).threads.find((t) => t.threadId === threadId && t.characterId === cast[as])?.status ?? null;
  const sceneIn = async (who: Name, as: keyof typeof cast, threadId: string) => (await track.tracker(people[who])).threads.find((t) => t.threadId === threadId && t.characterId === cast[as])!;
  const notes = async (who: Name) => (await db.notification.findMany({ where: { userId: people[who].id }, orderBy: { createdAt: "asc" } })).map((n) => `${n.type}|${n.title}|${n.body ?? ""}`);
  const did = (threadId: string) => db.moderationAction.findMany({ where: { targetId: threadId }, orderBy: { createdAt: "asc" } }).then((a) => a.map((x) => x.action));
  /** Moves everything in a thread back in time. */
  const earlier = (threadId: string, hours: number) => db.$executeRaw`UPDATE posts SET "createdAt" = "createdAt" - ${hours} * interval '1 hour' WHERE "threadId" = ${threadId}::uuid`;

  beforeAll(async () => {
    ({ db } = await import("../db"));
    if (await db.user.count({ where: { NOT: { email: { endsWith: "@threads.example.com" } } } })) throw new Error("THREADS_TEST_DB is in use. Give this test an empty one.");
    ours = true;
    [forum, track, closing, scene, combat, moderation, jobs] = await Promise.all([import("../forum"), import("./tracker"), import("./closing"), import("./scene"), import("../combat"), import("../moderation"), import("../jobs")]);
  });
  const sweep = async () => {
    await db.moderationAction.deleteMany();
    await db.thread.deleteMany();
    await db.user.deleteMany();
  };
  beforeEach(async () => {
    (globalThis as unknown as { rateBuckets?: Map<string, unknown> }).rateBuckets?.clear();
    await sweep();
    for (const [slug, name, inCharacter] of [["gotham", "Gotham", true], ["lounge", "Lounge", false]] as const) await db.board.upsert({ where: { slug }, update: {}, create: { slug, name, about: "Rain.", art: "/art/x.webp", section: "Earth", order: 1, inCharacter } });
    if ((await db.rankThreshold.count()) === 0) await db.rankThreshold.create({ data: { order: 1, rankName: "Legendary", minTotal: 0, maxTotal: null, hpBonus: 0, attackBonus: 0 } as never });
    for (const name of NAMES) people[name] = { ...(await db.user.create({ data: { email: `${name}@threads.example.com`, username: name, passwordHash: "none", role: name === "mod" ? "MODERATOR" : "USER" } })), settings: {}, needsConfirm: false } as unknown as Viewer;
    [cast.nightwing, cast.robin, cast.starfire, cast.cyborg, cast.gordon] = [await person("dick", "Nightwing"), await person("dick", "Robin"), await person("kory", "Starfire"), await person("vic", "Cyborg"), await person("mod", "Gordon", { isNpc: true, isSystemNpc: true, kind: "ORIGINAL" })];
  });
  afterAll(async () => {
    if (ours) await sweep();
  });

  describe("who is in a thread", () => {
    it("writes somebody down with their first post, and moves them along with the next", async () => {
      const t = await begin();
      const first = await part(t, "nightwing");
      expect(first).toMatchObject({ posts: 1, leftAt: null, lastById: people.dick.id });
      await say("dick", "nightwing", t);
      const second = await part(t, "nightwing");
      expect(second).toMatchObject({ posts: 2, joinedAt: first!.joinedAt });
      expect(second!.lastPostAt > first!.lastPostAt).toBe(true);
      await say("kory", "starfire", t);
      expect(await db.threadParticipant.count({ where: { threadId: t } })).toBe(2);
      // The board sorts by this one, as before.
      expect((await db.thread.findUniqueOrThrow({ where: { id: t } })).lastPostAt >= (await part(t, "starfire"))!.lastPostAt).toBe(true);
    });
    it("leaves words out of character alone", async () => {
      const t = await begin("dick", null);
      await say("kory", null, t);
      expect(await db.threadParticipant.count()).toBe(0);
      expect((await track.tracker(people.dick)).threads).toEqual([]);
    });
    it("goes back to the post before when the last one is deleted", async () => {
      const t = await begin();
      await say("kory", "starfire", t);
      const before = (await part(t, "starfire"))!;
      const id = await say("kory", "starfire", t);
      await forum.deletePost(people.kory, id, null);
      expect(await part(t, "starfire")).toEqual(before);
    });
    it("lets go of whoever deleted their only post, until they write again", async () => {
      const t = await begin();
      const id = await say("kory", "starfire", t);
      await forum.deletePost(people.kory, id, null);
      expect(await part(t, "starfire")).toBeNull();
      expect((await track.castOf(t)).map((m) => m.name)).toEqual(["Nightwing"]);
      expect(await turnIn("kory", "starfire", t)).toBeNull();
      expect(await turnIn("dick", "nightwing", t)).toBe("caught_up");
      await say("kory", "starfire", t);
      expect(await turnIn("dick", "nightwing", t)).toBe("needs_response");
    });
    it("does not count a post that was sent back, and counts it again once it is up", async () => {
      const t = await begin();
      const id = await say("kory", "starfire", t);
      await moderation.review(people.mod, { targetType: "POST", targetId: id, action: "DENY", comment: "Not like this, please." } as never);
      expect(await part(t, "starfire")).toBeNull();
      expect(await turnIn("dick", "nightwing", t)).toBe("caught_up");
      await forum.editPost(people.kory, id, `${SAID} Better now.`);
      expect(await part(t, "starfire")).toMatchObject({ posts: 1 });
      expect(await turnIn("dick", "nightwing", t)).toBe("needs_response");
    });
    it("does not move for an edit", async () => {
      const t = await begin();
      const id = await say("kory", "starfire", t);
      await say("dick", "nightwing", t);
      const before = await part(t, "starfire");
      await forum.editPost(people.kory, id, `${SAID} One more word.`);
      expect(await part(t, "starfire")).toEqual(before);
      expect(await turnIn("kory", "starfire", t)).toBe("needs_response");
    });
    it("goes along when a thread, a character or an account goes", async () => {
      const [t, u] = [await begin(), await begin("vic", "cyborg")];
      await say("kory", "starfire", t);
      await say("kory", "starfire", u);
      await db.thread.delete({ where: { id: t } });
      expect(await db.threadParticipant.count({ where: { threadId: t } })).toBe(0);
      await db.character.delete({ where: { id: cast.starfire } });
      expect((await track.castOf(u)).map((m) => m.name)).toEqual(["Cyborg"]);
      await db.user.delete({ where: { id: people.vic.id } });
      expect(await db.threadParticipant.count()).toBe(0);
    });
    it("counts right when somebody sends two posts at the same moment", async () => {
      const t = await begin();
      await Promise.all(Array.from({ length: 6 }, () => say("kory", "starfire", t)));
      const newest = await db.post.findFirstOrThrow({ where: { threadId: t, characterId: cast.starfire }, orderBy: { createdAt: "desc" } });
      expect(await part(t, "starfire")).toMatchObject({ posts: 6, lastPostAt: newest.createdAt });
    });
    it("knows turns in a fight, whoever writes them down", async () => {
      const t = await begin();
      await say("kory", "starfire", t);
      const { id } = await combat.challenge(people.dick, { threadId: t, attackerId: cast.nightwing, defenderId: cast.starfire });
      await combat.respond(people.kory, { encounterId: id, accept: true });
      await db.encounter.update({ where: { id }, data: { turnCharacterId: cast.nightwing } });
      await combat.resolve(people.dick, { encounterId: id, attackerId: cast.nightwing, defenderId: cast.starfire, action: { type: "strike" }, narration: "" } as never);
      expect(await part(t, "nightwing")).toMatchObject({ posts: 2 });
      expect(await sceneIn("kory", "starfire", t)).toMatchObject({ status: "needs_response", newPosts: 1, fight: "DUEL" });
    });
  });

  describe("whose turn it is", () => {
    it("goes back and forth", async () => {
      const t = await begin();
      const now = async () => [await turnIn("dick", "nightwing", t), await turnIn("kory", "starfire", t)];
      expect(await turnIn("dick", "nightwing", t)).toBe("caught_up");
      await say("kory", "starfire", t);
      expect(await now()).toEqual(["needs_response", "waiting_on"]);
      await say("dick", "nightwing", t);
      expect(await now()).toEqual(["waiting_on", "needs_response"]);
      await say("kory", "starfire", t);
      expect(await now()).toEqual(["needs_response", "waiting_on"]);
    });
    it("counts what is new, and says who is being waited for", async () => {
      const t = await begin();
      const first = await say("kory", "starfire", t);
      await say("vic", "cyborg", t);
      await say("kory", "starfire", t);
      await say("vic", null, t); // not in character, so it moves nothing
      expect(await sceneIn("dick", "nightwing", t)).toMatchObject({ status: "needs_response", newPosts: 3, firstNew: first, waitingOn: [], last: { name: "Starfire", mine: false } });
      await say("dick", "nightwing", t);
      expect(await sceneIn("dick", "nightwing", t)).toMatchObject({ status: "waiting_on", newPosts: 0, firstNew: null, waitingOn: [{ name: "Starfire" }, { name: "Cyborg" }], last: { mine: true } });
    });
    it("never has somebody wait for themselves", async () => {
      const t = await begin();
      await say("dick", "robin", t);
      expect([await turnIn("dick", "nightwing", t), await turnIn("dick", "robin", t)]).toEqual(["caught_up", "caught_up"]);
      await say("kory", "starfire", t);
      const { totals, characters } = await track.tracker(people.dick);
      expect(totals.needs_response, "one thread, whoever answers it").toBe(1);
      expect(characters.map((c) => [c.name, c.needsResponse])).toEqual([["Nightwing", 1], ["Robin", 1]]);
      expect((await sceneIn("kory", "starfire", t)).waitingOn).toHaveLength(2);
    });
    it("gives a forum NPC to whoever wrote as them last", async () => {
      const t = await begin();
      await say("kory", "gordon", t);
      expect(await turnIn("kory", "gordon", t)).toBe("waiting_on");
      expect((await track.tracker(people.kory)).characters.map((c) => c.name)).toEqual(["Starfire", "Gordon"]);
      await say("vic", "gordon", t);
      expect(await turnIn("kory", "gordon", t)).toBeNull();
      expect(await turnIn("vic", "gordon", t)).toBe("waiting_on");
      expect((await track.tracker(people.mod)).threads).toEqual([]);
    });
    it("stops waiting for a character nobody plays any more", async () => {
      const t = await begin();
      await say("kory", "starfire", t);
      await say("dick", "nightwing", t);
      await db.character.update({ where: { id: cast.starfire }, data: { droppedAt: new Date() } });
      expect(await turnIn("dick", "nightwing", t)).toBe("caught_up");
      expect((await track.tracker(people.kory)).characters).toEqual([]);
      expect((await track.castOf(t)).map((m) => [m.name, m.out, m.gone])).toEqual([["Nightwing", false, false], ["Starfire", true, true]]);
    });
    it("lets somebody step out, and come back by writing", async () => {
      const t = await begin();
      await say("kory", "starfire", t);
      await say("dick", "nightwing", t);
      await refused(scene.stepOut(people.vic, t, cast.starfire, true), 403);
      await refused(scene.stepOut(people.vic, t, cast.cyborg, true), 404);
      await scene.stepOut(people.kory, t, cast.starfire, true);
      expect([await turnIn("kory", "starfire", t), await turnIn("dick", "nightwing", t)]).toEqual([null, "caught_up"]);
      await scene.stepOut(people.kory, t, cast.starfire, false);
      expect(await turnIn("kory", "starfire", t)).toBe("needs_response");
      await scene.stepOut(people.kory, t, cast.starfire, true);
      await say("kory", "starfire", t);
      expect([await turnIn("kory", "starfire", t), await turnIn("dick", "nightwing", t)]).toEqual(["waiting_on", "needs_response"]);
    });
    it("keeps out threads whose first post was sent back", async () => {
      const t = await begin();
      await say("kory", "starfire", t);
      await say("dick", "nightwing", t);
      await db.post.updateMany({ where: { threadId: t, isOpening: true }, data: { moderationStatus: "DENIED" } });
      expect(await turnIn("kory", "starfire", t)).toBeNull();
      expect((await track.yourTurns(people.kory)).total).toBe(0);
      expect(await turnIn("dick", "nightwing", t)).toBe("waiting_on");
    });
  });

  describe("the tracker", () => {
    it("adds up per character and can be narrowed down", async () => {
      const [a, b, c, d] = [await begin(), await begin(), await begin("dick", "robin"), await begin()];
      await say("kory", "starfire", a);
      await say("kory", "starfire", b);
      await say("dick", "nightwing", b);
      await say("vic", "cyborg", c);
      await closing.lockThread(people.dick, d);
      const all = await track.tracker(people.dick);
      expect(all.totals).toEqual({ needs_response: 2, waiting_on: 1, caught_up: 0, locked: 1 });
      expect(all.characters.map(({ name, needsResponse, waitingOn, caughtUp, locked }) => [name, needsResponse, waitingOn, caughtUp, locked])).toEqual([["Nightwing", 1, 1, 0, 1], ["Robin", 1, 0, 0, 0]]);
      const robin = await track.tracker(people.dick, { characterId: cast.robin });
      expect([robin.characters.map((x) => x.name), robin.threads.map((t) => t.threadId)]).toEqual([["Robin"], [c]]);
      const mine = await track.tracker(people.dick, { status: "needs_response" });
      expect(mine.threads.map((t) => [t.threadId, t.status])).toEqual([[c, "needs_response"], [a, "needs_response"]]);
      expect((await track.tracker(people.dick, { characterId: cast.starfire })).threads, "somebody else’s").toEqual([]);
      const home = await track.yourTurns(people.dick, 1);
      expect([home.total, home.scenes.map((s) => s.threadId)]).toEqual([2, [c]]);
    });
    it("has room for somebody with no threads, and for somebody with no characters", async () => {
      expect((await track.tracker(people.kory)).characters).toMatchObject([{ name: "Starfire", needsResponse: 0 }]);
      expect(await track.tracker(people.mod)).toMatchObject({ characters: [], threads: [] });
      expect(await track.yourTurns(people.mod)).toEqual({ scenes: [], total: 0 });
    });
    it("lists the cast in the order they came in", async () => {
      const t = await begin("vic", "cyborg");
      await say("kory", "starfire", t);
      await say("dick", "nightwing", t);
      await say("vic", "cyborg", t);
      expect((await track.castOf(t, people.kory.id)).map((m) => [m.name, m.status, m.newPosts, m.mine, m.player])).toEqual([["Cyborg", "waiting_on", 0, false, "vic"], ["Starfire", "needs_response", 2, true, "kory"], ["Nightwing", "needs_response", 1, false, "dick"]]);
    });
    it("knows who shares the most threads", async () => {
      for (let i = 0; i < 3; i++) {
        const t = await begin();
        await say("kory", "starfire", t);
        if (i === 0) await say("vic", "cyborg", t);
        if (i === 1) await scene.stepOut(people.kory, t, cast.starfire, true);
      }
      expect((await track.coStars(cast.nightwing)).map((c) => [c.name, c.shared])).toEqual([["Starfire", 3], ["Cyborg", 1]]);
      for (let i = 0; i < 11; i++) {
        const t = await begin();
        cast.robin = await person("dick", `Robin ${i}`);
        await say("dick", "robin", t);
      }
      expect(await track.coStars(cast.nightwing)).toHaveLength(10);
    });
    it("says more on a character’s page to whoever plays them", async () => {
      const [a] = [await begin(), await begin()];
      await say("kory", "starfire", a);
      const own = await track.scenesOf(people.dick, cast.nightwing, true);
      expect([own.total, own.going, own.threads.find((t) => t.threadId === a)!.status]).toEqual([2, 2, "needs_response"]);
      expect(own.stars.map((s) => s.name)).toEqual(["Starfire"]);
      await closing.lockThread(people.dick, a);
      expect(await track.scenesOf(null, cast.nightwing, false)).toMatchObject({ total: 2, going: 1 });
    });
  });

  describe("telling people", () => {
    it("tells the others once that it is their turn, and not for every post", async () => {
      const t = await begin();
      await say("kory", "starfire", t);
      await say("vic", "cyborg", t);
      expect(await notes("kory")).toEqual(['REPLY|Your turn, Starfire|Cyborg wrote in "The Long Night".']);
      await say("dick", "nightwing", t);
      expect(await notes("kory"), "still the same turn").toHaveLength(1);
      expect(await notes("vic")).toEqual(['REPLY|Your turn, Cyborg|Nightwing wrote in "The Long Night".']);
      await say("kory", "starfire", t);
      await say("vic", "cyborg", t);
      expect(await notes("kory")).toHaveLength(2);
    });
    it("says it once however many characters somebody has there, and not at all if they switched it off", async () => {
      const t = await begin("kory", "starfire");
      await say("dick", "nightwing", t);
      await say("dick", "robin", t);
      await say("vic", "cyborg", t);
      expect(await notes("dick")).toEqual(['REPLY|Your turn, Nightwing and Robin|Cyborg wrote in "The Long Night".']);
      await db.user.update({ where: { id: people.vic.id }, data: { settings: { notifications: { modApproval: true, mentions: true, turns: false } } } });
      await say("dick", "nightwing", t);
      expect(await notes("vic")).toEqual([]);
    });
    it("leaves out whoever stepped out, words out of character, and locked threads", async () => {
      const t = await begin();
      await say("kory", "starfire", t);
      await say("vic", "cyborg", t);
      await db.notification.deleteMany();
      await say("dick", null, t);
      expect([await notes("kory"), await notes("vic")]).toEqual([[], []]);
      await scene.stepOut(people.vic, t, cast.cyborg, true);
      await say("dick", "nightwing", t);
      expect(await notes("vic")).toEqual([]);
      await say("kory", "starfire", t);
      await closing.lockThread(people.mod, t);
      await db.notification.deleteMany();
      await say("mod", "gordon", t); // moderators can write in a locked thread
      expect([await notes("kory"), await notes("vic")]).toEqual([[], []]);
    });
    it("lets somebody ask the others to go on, now and then", async () => {
      const t = await begin();
      await say("kory", "starfire", t);
      await refused(scene.nudge(people.dick, t, cast.nightwing), 409, /not waiting/);
      await say("dick", "nightwing", t);
      await refused(scene.nudge(people.dick, t, cast.nightwing), 409, /little time/);
      await earlier(t, 50);
      await db.notification.deleteMany();
      expect(await scene.nudge(people.dick, t, cast.nightwing)).toEqual({ asked: 1 });
      expect(await notes("kory")).toEqual([expect.stringMatching(/^THREAD\|Nightwing is waiting for Starfire\|dick would love/)]);
      await refused(scene.nudge(people.dick, t, cast.nightwing), 409, /already/);
      await refused(scene.nudge(people.kory, t, cast.nightwing), 403);
      await say("dick", "nightwing", t);
      expect((await part(t, "nightwing"))!.nudgedAt, "a new post starts over").toBeNull();
    });
  });

  describe("closing a story", () => {
    it("lets whoever started it lock it, and tells everybody still in it", async () => {
      const t = await begin();
      await say("kory", "starfire", t);
      await say("vic", "cyborg", t);
      await scene.stepOut(people.vic, t, cast.cyborg, true);
      await db.notification.deleteMany();
      await closing.lockThread(people.dick, t, { ending: "CONTINUED", closing: "  The sun comes up.  " });
      expect(await db.thread.findUnique({ where: { id: t } })).toMatchObject({ locked: true, lockedHow: "AUTHOR", lockedById: people.dick.id, lockedAt: expect.any(Date), ending: "CONTINUED", closing: "The sun comes up." });
      expect(await did(t)).toEqual(["THREAD_SELF_LOCK"]);
      expect(await notes("kory")).toEqual(['THREAD|"The Long Night" is locked|dick closed the story: to be continued.\n\n“The sun comes up.”']);
      expect([await notes("vic"), await notes("dick")]).toEqual([[], []]);
      await refused(closing.lockThread(people.dick, t), 409, /already/);
    });
    it("is not for anybody else, except a moderator", async () => {
      const t = await begin();
      await say("kory", "starfire", t);
      await refused(closing.lockThread(people.kory, t), 403);
      await db.notification.deleteMany();
      await closing.lockThread(people.mod, t, { closing: "This one is over." });
      expect(await did(t)).toEqual(["THREAD_MOD_LOCK"]);
      expect([await notes("dick"), await notes("kory")].map((n) => n.length)).toEqual([1, 1]);
      await refused(closing.unlockThread(people.dick, t), 403, /A moderator locked/);
      await closing.unlockThread(people.mod, t);
      expect(await did(t)).toEqual(["THREAD_MOD_LOCK", "THREAD_UNLOCK"]);
    });
    it("can be taken back for a day, and after that by a moderator", async () => {
      const t = await begin();
      await say("kory", "starfire", t);
      await closing.lockThread(people.dick, t, { ending: "THE_END" });
      await refused(closing.unlockThread(people.kory, t), 403);
      await closing.unlockThread(people.dick, t);
      expect(await db.thread.findUnique({ where: { id: t } })).toMatchObject({ locked: false, lockedHow: null, lockedById: null, lockedAt: null, ending: null, closing: null });
      expect((await notes("kory")).at(-1)).toMatch(/is open again/);
      await refused(closing.unlockThread(people.dick, t), 409);
      await closing.lockThread(people.dick, t);
      await db.thread.update({ where: { id: t }, data: { lockedAt: new Date(Date.now() - 25 * HOUR) } });
      await refused(closing.unlockThread(people.dick, t), 403, /time has passed/);
      await closing.unlockThread(people.mod, t);
      expect(await did(t)).toEqual(["THREAD_SELF_LOCK", "THREAD_UNLOCK", "THREAD_SELF_LOCK", "THREAD_UNLOCK"]);
    });
    it("takes no more posts, and moves between the lists", async () => {
      const t = await begin();
      await say("kory", "starfire", t);
      await closing.lockThread(people.dick, t);
      await refused(say("kory", "starfire", t), 409, /locked/);
      expect([await turnIn("dick", "nightwing", t), await turnIn("kory", "starfire", t)]).toEqual(["locked", "locked"]);
      expect((await track.yourTurns(people.dick)).total).toBe(0);
      await closing.unlockThread(people.dick, t);
      expect([await turnIn("dick", "nightwing", t), await turnIn("kory", "starfire", t)]).toEqual(["needs_response", "waiting_on"]);
    });
    it("is no way out of a fight", async () => {
      const t = await begin();
      await say("kory", "starfire", t);
      const { id } = await combat.challenge(people.dick, { threadId: t, attackerId: cast.nightwing, defenderId: cast.starfire });
      await refused(closing.lockThread(people.dick, t), 409, /fight/);
      await combat.respond(people.kory, { encounterId: id, accept: true });
      await refused(closing.lockThread(people.dick, t), 409, /fight/);
      await closing.lockThread(people.mod, t);
    });
    it("lets an author open a thread that only went quiet, and does not lock it again at once", async () => {
      const t = await begin();
      await db.thread.update({ where: { id: t }, data: { lastPostAt: new Date(Date.now() - 8 * 24 * HOUR) } });
      expect(await jobs.lockQuietThreads()).toBe(1);
      expect(await db.thread.findUnique({ where: { id: t } })).toMatchObject({ locked: true, lockedHow: "QUIET", lockedById: null });
      expect(await did(t), "nobody did it").toEqual([]);
      await db.thread.update({ where: { id: t }, data: { lockedAt: new Date(Date.now() - 90 * HOUR) } });
      await closing.unlockThread(people.dick, t);
      expect(await jobs.lockQuietThreads()).toBe(0);
      expect(await jobs.lockQuietThreads(new Date(Date.now() + 8 * 24 * HOUR))).toBe(1);
    });
    it("checks what somebody writes at the end", () => {
      expect(closeSchema.safeParse({ ending: "HAPPILY" }).success).toBe(false);
      expect(closeSchema.safeParse({ closing: "x".repeat(201) }).success).toBe(false);
      expect(closeSchema.parse({})).toEqual({});
    });
  });

  describe("the next part", () => {
    it("ties two threads together and tells the cast", async () => {
      const t = await begin();
      await say("kory", "starfire", t);
      await closing.lockThread(people.dick, t, { ending: "CONTINUED" });
      await db.notification.deleteMany();
      await refused(begin("kory", "starfire", { continues: t }), 403);
      const next = await begin("dick", "nightwing", { title: "The Long Night, part 2", continues: t });
      expect((await db.thread.findUnique({ where: { id: t } }))!.nextId).toBe(next);
      expect(await notes("kory")).toEqual(['THREAD|The story goes on|"The Long Night" continues in "The Long Night, part 2".']);
      await refused(begin("dick", "nightwing", { continues: t }), 409, /already/);
      await closing.unlockThread(people.dick, t);
      expect((await db.thread.findUnique({ where: { id: t } }))!.nextId, "opening it again does not undo that").toBe(next);
      await db.thread.delete({ where: { id: next } });
      expect((await db.thread.findUnique({ where: { id: t } }))!.nextId).toBeNull();
    });
    it("takes the earlier thread from the form", () => expect(threadSchema.parse({ title: "Part two", category: "gotham", content: SAID, themeSongUrl: "", continues: "0190a5c0-0000-7000-8000-000000000001" }).continues).toBeTruthy());
  });
});
