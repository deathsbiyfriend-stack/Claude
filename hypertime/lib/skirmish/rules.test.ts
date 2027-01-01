import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "../roles";
import type { SkirmishLog } from "./engine";
import type { ActInput } from "./schemas";

/**
 * Skirmishes against a real database, so it only runs when it is given one it may fill:
 *   SKIRMISH_TEST_DB=postgresql://… npx vitest run lib/skirmish
 * The database needs the migrations and nothing else.
 */
const TEST_DB = process.env.SKIRMISH_TEST_DB;
if (TEST_DB) process.env.DATABASE_URL = TEST_DB;
vi.mock("../realtime", async (original) => ({ ...(await original<object>()), getIO: () => null, endSessions: () => undefined }));

const NAMES = ["dick", "jason", "barbara", "tim", "roy", "mod"] as const;
type Name = (typeof NAMES)[number];
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const LONG = "They have been around for longer than anybody can remember, and they know more than they say.";

describe.skipIf(!TEST_DB)("Skirmishes", { timeout: 30_000 }, () => {
  let db: typeof import("../db").db;
  let fights: typeof import("./fights");
  let rewards: typeof import("./rewards");
  let read: typeof import("./read");
  let combat: typeof import("../combat");
  let claims: typeof import("../claims");
  let cast: typeof import("../npcs/cast");
  let bans: typeof import("../bans");
  let home: typeof import("../home");
  let jobs: typeof import("../jobs");
  const people = {} as Record<Name, Viewer>;
  const own = {} as Record<Name, string>;
  let ours = false;

  const refused = async (work: Promise<unknown>, /** Null for a move that the rules refuse. */ status: number | null, message?: RegExp) => {
    const error = (await work.then(() => null, (e) => e)) as { status?: number; message: string } | null;
    expect(error, "it went through").not.toBeNull();
    if (message) expect(error!.message).toMatch(message);
    expect(error!.status ?? null, error!.message).toBe(status);
  };
  const ability = (name: string, over: object = {}) => ({ name, type: "ACTIVE" as const, description: "It hurts.", attribute: "STRENGTH", cost: 10, cooldown: 1, damageType: "kinetic", extra: null, origin: "innate", sources: [], ...over });
  const mend = { ...ability("Patch up", { attribute: "INTELLIGENCE", cooldown: 2, damageType: null }), type: "SUPPORT" as const, support: "mend", reach: "ally" };
  const person = async (who: Name, name: string, more: { alias?: string; n?: number; speed?: number; isNpc?: boolean; approved?: boolean; abilities?: object[] } = {}) => {
    const block = { strength: more.n ?? 30, speed: more.speed ?? 20, intelligence: 30, durability: 30, energy: 60, combat: 20 };
    const c = await db.character.create({
      data: { userId: people[who].id, name, alias: more.alias ?? null, kind: "ORIGINAL", isNpc: more.isNpc ?? false, claimedAs: more.isNpc || more.approved === false ? null : name, backstory: LONG, moderationStatus: "APPROVED", approved: more.approved ?? true, stats: { create: { ...block, total: Object.values(block).reduce((a, b) => a + b, 0), rank: "Legendary" } }, abilities: { create: (more.abilities ?? [ability("Escrima"), mend]) as never } },
    });
    return c.id;
  };
  const settings = (over: object = {}) => ({ nameA: "Nightwing’s side", nameB: "Red Hood’s side", roomA: 4, roomB: 4, join: "OPEN" as const, allReady: false, hours: 24, limit: null, friendlyFire: false, ...over });
  const open = (over: object = {}, who: Name = "dick") =>
    fights.openSkirmish(people[who], { ...settings(), place: { title: "", category: "gotham", content: LONG }, characterId: own[who], npcs: [], invites: [], ...over } as never);
  const join = (who: Name, id: string, side: "A" | "B" = "B", characterId = own[who]) => fights.joinSkirmish(people[who], id, { characterId, side });
  /** One against one unless it says otherwise, and begun. */
  const started = async (over: object = {}, sides: [Name, "A" | "B"][] = [["jason", "B"]]) => {
    const { id } = await open(over);
    for (const [who, side] of sides) await join(who, id, side);
    await fights.beginSkirmish(people.dick, id);
    return id;
  };
  const rowOf = (id: string) => db.skirmish.findUniqueOrThrow({ where: { id }, include: { seats: { orderBy: { createdAt: "asc" } }, encounter: { include: { combatants: true } } } });
  const view = async (id: string, who: Name | null = null) => (await read.getSkirmish((await rowOf(id)).encounter.threadId, who && people[who]))!;
  const go = async (who: Name, id: string, action: object = { type: "defend" }, narration = "", characterId = own[who]) => {
    const { s } = (await view(id)).battle!;
    return fights.act(people[who], id, { characterId, action, round: s.round, side: s.side, narration } as ActInput);
  };
  const strike = (on: Name | string) => ({ type: "strike", on: own[on as Name] ?? on });
  const hurt = (id: string, characterId: string, hp: number) => db.combatant.updateMany({ where: { characterId, encounter: { skirmish: { id } } }, data: { hp } });
  /** Lets the clock run out. */
  const late = async (id: string, times = 1) => {
    for (let i = 0; i < times; i++) {
      await db.skirmish.update({ where: { id }, data: { deadline: new Date(Date.now() - 1000) } });
      await fights.sweepSkirmishes();
    }
  };
  const logs = async (id: string) => (await db.post.findMany({ where: { kind: "COMBAT", thread: { encounters: { some: { skirmish: { id } } } } }, orderBy: { createdAt: "asc" } })).map((p) => ({ ...p, log: p.combatLog as unknown as SkirmishLog }));
  const notes = async (who: Name) => (await db.notification.findMany({ where: { userId: people[who].id }, orderBy: { createdAt: "asc" } })).map((n) => n.title);
  const hush = () => db.notification.deleteMany();
  const user = (who: Name) => db.user.findUniqueOrThrow({ where: { id: people[who].id } });
  const wl = async (id: string) => db.character.findUniqueOrThrow({ where: { id }, select: { skirmishWins: true, skirmishLosses: true } }).then((c) => [c.skirmishWins, c.skirmishLosses]);
  /** Three rounds in, and then the other side goes down. */
  const winFor = async (id: string, who: Name, loser: Name, rounds = 3) => {
    await db.$executeRaw`UPDATE skirmishes SET state = jsonb_set(state, '{s,round}', ${String(rounds)}::jsonb) WHERE id = ${id}::uuid`;
    await hurt(id, own[loser], 1);
    return go(who, id, strike(loser));
  };

  beforeAll(async () => {
    ({ db } = await import("../db"));
    if (await db.user.count({ where: { NOT: { email: { endsWith: "@ski.example.com" } } } })) throw new Error("SKIRMISH_TEST_DB is in use. Give this test an empty one.");
    ours = true;
    [fights, rewards, read, combat, claims, cast, bans, home, jobs] = await Promise.all([import("./fights"), import("./rewards"), import("./read"), import("../combat"), import("../claims"), import("../npcs/cast"), import("../bans"), import("../home"), import("../jobs")]);
  });
  beforeEach(async () => {
    (globalThis as unknown as { rateBuckets?: Map<string, unknown> }).rateBuckets?.clear();
    await db.moderationAction.deleteMany();
    await db.thread.deleteMany();
    await db.user.deleteMany();
    await db.board.upsert({ where: { slug: "gotham" }, update: {}, create: { slug: "gotham", name: "Gotham", about: "Rain.", art: "/art/x.webp", section: "Earth", order: 1, inCharacter: true } });
    if ((await db.rankThreshold.count()) === 0) for (const [order, rankName, minTotal, maxTotal] of [[1, "Epic", 0, 99], [2, "Legendary", 100, 199], [3, "Mythological", 200, null]] as const) await db.rankThreshold.create({ data: { order, rankName, minTotal, maxTotal, hpBonus: 0, attackBonus: 0 } as never });
    for (const name of NAMES) {
      const row = await db.user.create({ data: { email: `${name}@ski.example.com`, username: name, passwordHash: "none", role: name === "mod" ? "MODERATOR" : "USER" } });
      people[name] = { ...row, settings: {} as Viewer["settings"], needsConfirm: false } as unknown as Viewer;
    }
    own.dick = await person("dick", "Dick Grayson", { alias: "Nightwing", speed: 30 });
    own.jason = await person("jason", "Jason Todd", { alias: "Red Hood" });
    own.barbara = await person("barbara", "Barbara Gordon", { alias: "Batgirl" });
    own.tim = await person("tim", "Tim Drake", { alias: "Red Robin" });
    own.roy = await person("roy", "Roy Harper", { alias: "Arsenal" });
    own.mod = await person("mod", "Alfred Pennyworth");
  });
  afterAll(async () => {
    if (!ours) return;
    await db.moderationAction.deleteMany();
    await db.thread.deleteMany();
    await db.user.deleteMany();
  });

  describe("opening one", () => {
    it("begins a thread named after the two sides, with whoever opened it on side A", async () => {
      const { id, threadId, coins } = await open();
      expect(coins).toBeGreaterThan(0);
      const row = await rowOf(id);
      expect(row).toMatchObject({ nameA: "Nightwing’s side", hours: 24, roundLimit: null, startedAt: null, encounter: { kind: "SKIRMISH", status: "CHALLENGED", threadId } });
      expect(row.seats).toMatchObject([{ characterId: own.dick, side: "A", status: "IN" }]);
      expect((await db.thread.findUniqueOrThrow({ where: { id: threadId } })).title).toBe("Nightwing’s side vs Red Hood’s side");
      expect((await view(id)).stage).toBe("LOBBY");
    });
    it("can happen in a thread that is there already, as long as it has no other fight", async () => {
      const first = await open();
      await refused(open({ place: { threadId: first.threadId } }, "jason"), 409, /already has a fight/);
      await fights.endSkirmish(people.dick, first.id);
      const second = await open({ place: { threadId: first.threadId } }, "jason");
      expect(second).toMatchObject({ threadId: first.threadId, coins: 0 });
      // The one that never began leaves nothing behind.
      expect((await read.getSkirmish(first.threadId, null))!.id).toBe(second.id);
      await refused(combat.challenge(people.tim, { threadId: first.threadId, attackerId: own.tim, defenderId: own.roy }), 409);
      await db.thread.update({ where: { id: first.threadId }, data: { locked: true } });
      await refused(open({ place: { threadId: first.threadId } }, "tim"), 409, /locked/);
    });
    it("only takes characters of their own that are approved", async () => {
      await refused(open({ characterId: own.jason }), 404);
      const raw = await person("dick", "Somebody new", { approved: false });
      await refused(open({ characterId: raw }), 409, /not approved/);
      expect(await db.thread.count()).toBe(0);
    });
    it("brings NPCs along, and only one character they play", async () => {
      const npc = await person("dick", "A cadet", { isNpc: true });
      const second = await person("dick", "John Blake");
      const { id } = await open({ npcs: [npc] });
      expect((await rowOf(id)).seats.map((s) => s.side)).toEqual(["A", "A"]);
      await refused(open({ npcs: [second] }), 400, /one character they play/);
      await refused(open({ npcs: [npc], roomA: 1 }), 400, /room for 1/);
      // Somebody can also send just an NPC.
      expect((await rowOf((await open({ characterId: npc })).id)).seats).toHaveLength(1);
    });
    it("leaves the forum’s NPCs out of it", async () => {
      const npc = await person("mod", "The Joker", { isNpc: true });
      await db.character.update({ where: { id: npc }, data: { isSystemNpc: true } });
      await refused(open({ npcs: [npc] }), 400, /stay out of skirmishes/);
    });
  });

  describe("choosing a side", () => {
    it("lets anybody take either side of an open one, until it is full", async () => {
      const { id } = await open({ roomB: 1 });
      await join("jason", id, "B");
      await join("barbara", id, "A");
      await refused(join("tim", id, "B"), 409, /Red Hood’s side is full/);
      expect((await rowOf(id)).seats.map((s) => s.side)).toEqual(["A", "B", "A"]);
      expect(await notes("dick")).toEqual(["Red Hood stands with Red Hood’s side", "Batgirl stands with Nightwing’s side"]);
      await refused(join("jason", id, "B"), 409, /there already/);
    });
    it("keeps everybody of one player on one side", async () => {
      const npc = await person("jason", "A henchman", { isNpc: true });
      const { id } = await open();
      await join("jason", id, "B");
      await refused(join("jason", id, "A", npc), 400, /everybody you bring stands there/);
      await join("jason", id, "B", npc);
      expect((await rowOf(id)).seats.filter((s) => s.side === "B")).toHaveLength(2);
    });
    it("swaps one character for another of the same player, even on a full side", async () => {
      const other = await person("jason", "Jay", { alias: "Arkham Knight" });
      const { id } = await open({ roomB: 1 });
      await join("jason", id);
      await join("jason", id, "B", other);
      expect((await rowOf(id)).seats.map((s) => s.characterId)).toEqual([own.dick, other]);
    });
    it("only lets in whoever was asked when it is by invitation, and only on the side they were asked to", async () => {
      const { id } = await open({ join: "INVITE", invites: [{ characterId: own.jason, side: "B" }] });
      await refused(join("tim", id), 403, /by invitation/);
      expect((await rowOf(id)).seats.find((s) => s.userId === people.jason.id)).toMatchObject({ status: "INVITED", side: "B" });
      expect(await notes("jason")).toEqual(["dick wants Red Hood in a skirmish"]);
      expect((await home.deskFor(people.jason)).tasks.map((t) => t.title)).toEqual(["Red Hood is wanted in a skirmish"]);
      await refused(join("jason", id, "A"), 400, /asked to stand with Red Hood’s side/);
      await join("jason", id, "B");
      expect((await rowOf(id)).seats.find((s) => s.userId === people.jason.id)).toMatchObject({ status: "IN" });
    });
    it("lets people turn an invitation down, and back out again before it begins", async () => {
      const { id } = await open({ invites: [{ characterId: own.jason, side: "B" }] });
      await fights.leaveSkirmish(people.jason, id);
      expect((await rowOf(id)).seats).toHaveLength(1);
      await join("jason", id);
      await fights.leaveSkirmish(people.jason, id);
      expect((await notes("dick")).filter((n) => !n.includes("stands"))).toEqual(["Red Hood turned you down", "Red Hood backed out"]);
      await refused(fights.leaveSkirmish(people.dick, id), 409, /somebody of yours has to be there/);
      await refused(fights.leaveSkirmish(people.tim, id), 409);
    });
    it("gives the list to whoever opened it, and to nobody else", async () => {
      const { id } = await open();
      await join("jason", id);
      const seat = (await rowOf(id)).seats[1].id;
      await refused(fights.invite(people.jason, id, { characterId: own.tim, side: "A" }), 403);
      await refused(fights.removeSeat(people.jason, id, seat), 403);
      await refused(fights.invite(people.dick, id, { characterId: own.jason, side: "A" }), 409, /there already/);
      await refused(fights.invite(people.dick, id, { characterId: own.dick, side: "A" }), 400);
      await fights.removeSeat(people.dick, id, seat);
      expect((await rowOf(id)).seats).toHaveLength(1);
      expect(await notes("jason")).toEqual(["No place for Red Hood this time"]);
    });
    it("can be changed before it begins, but not to less room than there are people", async () => {
      const { id } = await open();
      await join("jason", id);
      await fights.setReady(people.jason, id, true);
      await refused(fights.changeSkirmish(people.jason, id, settings()), 403);
      await fights.changeSkirmish(people.dick, id, settings({ nameB: "The Outlaws" }));
      expect(await rowOf(id)).toMatchObject({ nameB: "The Outlaws", seats: [{}, { ready: true }] });
      // Other rules are something to say yes to again.
      await fights.changeSkirmish(people.dick, id, settings({ hours: 6, limit: 10 }));
      expect(await rowOf(id)).toMatchObject({ hours: 6, roundLimit: 10, seats: [{ ready: true }, { ready: false }] });
      const npc = await person("jason", "A henchman", { isNpc: true });
      await join("jason", id, "B", npc);
      await refused(fights.changeSkirmish(people.dick, id, settings({ roomB: 1 })), 409, /already has 2/);
    });
  });

  describe("beginning", () => {
    it("needs somebody on both sides, and whoever opened it to say so", async () => {
      const { id, threadId } = await open();
      await refused(fights.beginSkirmish(people.dick, id), 400, /still needs somebody/);
      await join("jason", id);
      await refused(fights.beginSkirmish(people.jason, id), 403);
      await hush();
      await fights.beginSkirmish(people.dick, id);
      const row = await rowOf(id);
      expect(row.encounter).toMatchObject({ status: "ACTIVE", round: 1 });
      expect(row.encounter.combatants).toHaveLength(2);
      expect(row.deadline!.getTime() - Date.now()).toBeGreaterThan(23.9 * HOUR);
      const [first] = await logs(id);
      expect(first.log).toMatchObject({ version: 3, action: "start", round: 1, names: { A: "Nightwing’s side" }, teams: { A: ["Nightwing"], B: ["Red Hood"] } });
      // Nightwing is faster, and began it, so the only one to tell is the other side.
      expect(await notes("dick")).toEqual([]);
      expect(await notes("jason")).toEqual(["Nightwing’s side vs Red Hood’s side has begun"]);
      await refused(join("tim", id), 409, /It has begun/);
      await refused(fights.changeSkirmish(people.dick, id, settings()), 409);
      expect((await read.inSkirmish(own.jason, null))).toMatchObject({ threadId, round: 1 });
    });
    it("begins by itself once everybody is ready, when it was opened that way", async () => {
      const { id } = await open({ allReady: true });
      await join("jason", id);
      await join("tim", id, "A");
      expect(await fights.setReady(people.jason, id, true)).toEqual({ started: false });
      expect(await fights.setReady(people.tim, id, true)).toEqual({ started: true });
      expect((await view(id)).stage).toBe("LIVE");
    });
    it("also begins when the only one who was not ready leaves", async () => {
      const { id } = await open({ allReady: true });
      await join("jason", id);
      await join("tim", id);
      await fights.setReady(people.jason, id, true);
      await fights.leaveSkirmish(people.tim, id);
      expect((await view(id)).stage).toBe("LIVE");
    });
    it("asks everybody who has not said so, and not again right away", async () => {
      const { id } = await open();
      await refused(fights.askReady(people.dick, id), 409, /Both sides/);
      await join("jason", id);
      await refused(fights.askReady(people.tim, id), 403);
      await fights.askReady(people.dick, id);
      expect(await notes("jason")).toEqual(["Are you ready?"]);
      expect((await home.deskFor(people.jason)).tasks.map((t) => t.title)).toEqual(["Are you ready for Nightwing’s side vs Red Hood’s side?"]);
      await refused(fights.askReady(people.dick, id), 409, /just been asked/);
      await fights.setReady(people.jason, id, true);
      expect((await home.deskFor(people.dick)).tasks.map((t) => t.title)).toEqual(["Everybody is ready for Nightwing’s side vs Red Hood’s side"]);
    });
    it("works for every size, up to four against four", async () => {
      const id = await started({}, [["barbara", "A"], ["jason", "B"], ["tim", "B"], ["roy", "B"]]);
      const b = (await view(id)).battle!;
      expect(b.fighters.map((f) => f.side).join("")).toBe("AABBB");
      const npcs = await Promise.all([1, 2, 3].map((n) => person("dick", `Cadet ${n}`, { isNpc: true })));
      const big = await open({ npcs });
      await refused(join("barbara", big.id, "A"), 409, /full/);
      for (const who of ["jason", "tim", "roy", "barbara"] as const) await join(who, big.id);
      await fights.beginSkirmish(people.dick, big.id);
      expect((await view(big.id)).battle!.fighters).toHaveLength(8);
    });
    it("says who is not approved any more", async () => {
      const { id } = await open();
      await join("jason", id);
      await db.character.update({ where: { id: own.jason }, data: { approved: false } });
      await refused(fights.beginSkirmish(people.dick, id), 409, /Red Hood is not approved/);
      expect((await rowOf(id)).encounter.combatants).toHaveLength(0);
    });
  });

  describe("the fight itself", () => {
    it("posts every move to the thread, with what somebody wrote, and pays for the writing", async () => {
      const id = await started();
      await refused(go("jason", id, strike("dick")), null, /Nightwing’s side’s move/);
      const before = (await user("dick")).coins;
      const { coins, log } = await go("dick", id, strike("jason"), LONG.repeat(4));
      expect(coins).toBeGreaterThan(0);
      expect((await user("dick")).coins).toBe(before + coins);
      expect(log.hits[0].damage).toBeGreaterThan(0);
      const [, post] = await logs(id);
      expect(post).toMatchObject({ characterId: own.dick, authorId: people.dick.id, moderationStatus: "APPROVED" });
      const row = await rowOf(id);
      const jason = row.encounter.combatants.find((c) => c.characterId === own.jason)!;
      expect(jason.hp).toBe(jason.maxHp - log.hits[0].damage);
      expect((await view(id)).battle!.s.side).toBe("B");
    });
    it("only lets people move their own, and only while nothing has changed", async () => {
      const id = await started();
      await refused(fights.act(people.jason, id, { characterId: own.dick, action: { type: "defend" }, round: 1, side: "A", narration: "" } as ActInput), 403);
      await refused(fights.act(people.dick, id, { characterId: own.dick, action: { type: "defend" }, round: 2, side: "A", narration: "" } as ActInput), 409, /moved on/);
      await refused(fights.act(people.tim, id, { characterId: own.tim, action: { type: "defend" }, round: 1, side: "A", narration: "" } as ActInput), 403);
    });
    it("heals somebody on the same side, and remembers it between moves", async () => {
      const id = await started({}, [["barbara", "A"], ["jason", "B"]]);
      await hurt(id, own.barbara, 50);
      const spell = (await db.ability.findFirstOrThrow({ where: { characterId: own.dick, name: "Patch up" } })).id;
      const { log } = await go("dick", id, { type: "ability", abilityId: spell, on: [own.barbara] });
      expect(log.support).toMatchObject({ kind: "mend", on: [{ target: { name: "Batgirl" }, healed: log.healed }] });
      expect(log.healed).toBeGreaterThan(10);
      const b = (await view(id)).battle!;
      expect(b.fighters.find((f) => f.characterId === own.barbara)!.hp).toBe(50 + log.healed);
      expect(b.fighters.find((f) => f.characterId === own.dick)!.tally).toMatchObject({ healed: log.healed, moves: 1 });
      // Nobody heals somebody on the other side.
      await go("jason", id);
      await refused(go("barbara", id, { type: "ability", abilityId: (await db.ability.findFirstOrThrow({ where: { characterId: own.barbara, name: "Patch up" } })).id, on: [own.jason] }), null);
    });
    it("tells a side once a round that it can move, and the last one of them again", async () => {
      const id = await started({}, [["barbara", "A"], ["jason", "B"], ["tim", "B"]]);
      await hush();
      await go("dick", id);
      expect([await notes("jason"), await notes("tim"), await notes("barbara")]).toEqual([["Your move: Red Hood"], ["Your move: Red Robin"], []]);
      await hush();
      await go("jason", id);
      // Batgirl is the only one left on her side.
      expect([await notes("barbara"), await notes("tim"), await notes("dick")]).toEqual([["Your move: Batgirl"], [], []]);
    });
    it("uses a health pack from the bag, on anybody on the side", async () => {
      const item = await db.shopItem.create({ data: { sku: "test-kit", name: "Field kit", description: "Bandages.", cost: 10, type: "CONSUMABLE", value: 40 } as never });
      await db.inventory.create({ data: { userId: people.dick.id, itemId: item.id, quantity: 1 } });
      const id = await started({}, [["barbara", "A"], ["jason", "B"]]);
      await hurt(id, own.barbara, 50);
      await go("dick", id, { type: "item", itemId: item.id, on: own.barbara });
      expect((await rowOf(id)).encounter.combatants.find((c) => c.characterId === own.barbara)!.hp).toBe(90);
      expect(await db.inventory.count({ where: { userId: people.dick.id } })).toBe(0);
      await db.shopItem.delete({ where: { id: item.id } });
    });
    it("keeps a sheet as it is while they are in it, and lets go of somebody who gave up", async () => {
      const id = await started({}, [["barbara", "A"], ["jason", "B"]]);
      await refused(claims.dropCharacter(people.barbara, own.barbara), 409, /in a fight/);
      // It is not her move, and giving up needs none.
      await go("dick", id);
      await fights.act(people.barbara, id, { characterId: own.barbara, action: { type: "yield" }, round: 1, side: "B", narration: "" } as ActInput);
      expect((await rowOf(id)).seats.find((s) => s.characterId === own.barbara)!.status).toBe("OUT");
      expect((await view(id)).stage).toBe("LIVE");
      await claims.dropCharacter(people.barbara, own.barbara);
      // The others can finish without her.
      await go("jason", id);
      expect((await view(id)).battle!.s).toMatchObject({ round: 2, side: "A" });
    });
  });

  describe("the clock", () => {
    it("guards for whoever lets it run out, and the third time in a row they are down", async () => {
      const id = await started({}, [["jason", "B"], ["tim", "B"]]);
      await go("dick", id);
      await late(id);
      const b = (await view(id)).battle!;
      expect(b.s).toMatchObject({ round: 2, side: "A" });
      expect(b.fighters.filter((f) => f.side === "B").map((f) => f.missed)).toEqual([1, 1]);
      await go("dick", id);
      await late(id);
      await go("dick", id);
      await hush();
      await late(id);
      const row = await rowOf(id);
      expect(row).toMatchObject({ outcome: "A", how: "downed" });
      // What the clock did is in the last post, so the thread says how it ended.
      const { log } = (await logs(id)).at(-1)!;
      expect(log).toMatchObject({ action: "end", outcome: { winner: "A" }, coins: 90 });
      expect(log.events.filter((e) => e.type === "left")).toHaveLength(2);
      expect((await notes("jason")).at(-1)).toBe("Victory: Nightwing’s side");
    });
    it("has no winner when both sides stay away", async () => {
      const id = await started();
      await late(id, 5);
      expect(await rowOf(id)).toMatchObject({ outcome: "DRAW", how: "silence", coins: 0 });
      expect((await user("jason")).skirmishWins).toBe(0);
    });
    it("reminds people halfway and when a tenth is left, and not in between", async () => {
      const id = await started();
      await hush();
      const at = async (left: number) => {
        await db.skirmish.update({ where: { id }, data: { deadline: new Date(Date.now() + left * HOUR) } });
        await fights.sweepSkirmishes();
        return notes("dick");
      };
      expect(await at(13)).toEqual([]);
      expect(await at(11.9)).toEqual(["12 hours left to move"]);
      expect(await at(5)).toHaveLength(1);
      expect(await at(2)).toEqual(["12 hours left to move", "2 hours left to move"]);
      expect(await at(1)).toHaveLength(2);
      expect(await notes("jason")).toEqual([]);
      // A new move is a new clock.
      await go("dick", id);
      expect(await rowOf(id)).toMatchObject({ nudges: 0 });
    });
    it("can be left out, and then nobody is hurried, but a fight everybody forgot is called off in the end", async () => {
      const id = await started({ hours: null });
      expect((await view(id)).deadline).toBeNull();
      await refused(fights.pauseSkirmish(people.dick, id, true), 409, /no clock/);
      const { deadline } = await rowOf(id);
      expect(Math.round((deadline!.getTime() - Date.now()) / DAY)).toBe(30);
      await late(id);
      expect(await rowOf(id)).toMatchObject({ outcome: "CANCELLED" });
    });
    it("stands still while the fight is paused", async () => {
      const id = await started();
      await refused(fights.pauseSkirmish(people.jason, id, true), 403);
      await fights.pauseSkirmish(people.dick, id, true);
      await refused(go("dick", id), 409, /paused/);
      await late(id);
      await db.skirmish.update({ where: { id }, data: { deadline: null } });
      expect((await view(id)).battle!.s.round).toBe(1);
      await fights.pauseSkirmish(people.dick, id, false);
      expect((await rowOf(id)).deadline!.getTime() - Date.now()).toBeGreaterThan(23.9 * HOUR);
      await fights.pauseSkirmish(people.dick, id, true);
      await fights.pauseSkirmish(people.dick, id, false);
      await refused(fights.pauseSkirmish(people.dick, id, true), 409, /2 times/);
      await fights.pauseSkirmish(people.mod, id, true);
      // After a week it goes on by itself.
      await db.skirmish.update({ where: { id }, data: { pausedAt: new Date(Date.now() - 8 * DAY) } });
      await fights.sweepSkirmishes();
      expect((await rowOf(id)).pausedAt).toBeNull();
    });
    it("waits while a moderator has locked the thread", async () => {
      const id = await started();
      await db.thread.updateMany({ data: { locked: true } });
      await late(id);
      expect((await view(id)).battle!.s.round).toBe(1);
      await refused(go("dick", id), 409, /locked/);
    });
    it("clears away what nobody began, and never locks the thread of one that is open", async () => {
      const { id, threadId } = await open();
      await db.thread.update({ where: { id: threadId }, data: { lastPostAt: new Date(Date.now() - 9 * DAY) } });
      await jobs.lockQuietThreads();
      expect((await db.thread.findUniqueOrThrow({ where: { id: threadId } })).locked).toBe(false);
      await db.skirmish.update({ where: { id }, data: { createdAt: new Date(Date.now() - 15 * DAY) } });
      await fights.sweepSkirmishes();
      expect(await rowOf(id)).toMatchObject({ outcome: "CANCELLED", encounter: { status: "DECLINED" } });
    });
  });

  describe("how it ends", () => {
    it("pays every winner once, keeps the record, and can be settled again without paying twice", async () => {
      const id = await started({}, [["barbara", "A"], ["jason", "B"]]);
      await hurt(id, own.jason, 290);
      await go("dick", id);
      await go("jason", id);
      await go("barbara", id);
      const [dick, barbara] = [(await user("dick")).coins, (await user("barbara")).coins];
      const { log } = await winFor(id, "dick", "jason");
      // Three players took part.
      expect(log).toMatchObject({ outcome: { winner: "A", how: "downed" }, coins: 90 });
      expect(log.summary!.map((r) => r.name)).toContain("Red Hood");
      expect([(await user("dick")).coins - dick, (await user("barbara")).coins - barbara, (await user("jason")).coins]).toEqual([90, 90, 0]);
      expect([await wl(own.dick), await wl(own.barbara), await wl(own.jason)]).toEqual([[1, 0], [1, 0], [0, 1]]);
      expect(await user("jason")).toMatchObject({ skirmishWins: 0, skirmishLosses: 1 });
      await db.skirmish.update({ where: { id }, data: { settledAt: null } });
      await rewards.settle(id);
      expect((await user("dick")).coins - dick).toBe(90);
      const over = await view(id, "dick");
      expect(over).toMatchObject({ stage: "OVER", outcome: "A", coins: 90, battle: null, me: { was: true } });
      expect(over.summary!.filter((r) => r.best)).toHaveLength(1);
      expect((await rowOf(id)).encounter.status).toBe("ENDED");
      await refused(go2(id), 409, /over/);
    });
    const go2 = (id: string) => fights.act(people.dick, id, { characterId: own.dick, action: { type: "defend" }, round: 1, side: "A", narration: "" } as ActInput);

    it("counts somebody with an NPC as one player, for the coins and for their own record", async () => {
      const npc = await person("dick", "A cadet", { isNpc: true });
      const id = await started({ npcs: [npc] });
      const before = (await user("dick")).coins;
      await winFor(id, "dick", "jason");
      expect((await user("dick")).coins - before).toBe(60);
      expect(await user("dick")).toMatchObject({ skirmishWins: 1 });
      expect([await wl(own.dick), await wl(npc)]).toEqual([[1, 0], [1, 0]]);
    });
    it("pays less for a fight that was over at once, and nothing for beating the same player again within a week", async () => {
      const first = await started();
      await winFor(first, "dick", "jason", 1);
      expect((await rowOf(first)).coins).toBe(20);
      const second = await started();
      const before = (await user("dick")).coins;
      await winFor(second, "dick", "jason");
      expect([(await user("dick")).coins - before, (await rowOf(second)).coins]).toEqual([0, 0]);
      expect((await user("dick")).skirmishWins).toBe(2);
      // Somebody new on the other side counts.
      const third = await started({}, [["jason", "B"], ["tim", "B"]]);
      await hurt(third, own.tim, 1);
      await go("dick", third, strike("tim"));
      await winFor(third, "dick", "jason").catch(() => undefined);
      await db.skirmish.updateMany({ data: { endedAt: new Date(Date.now() - 8 * DAY) } });
      const fourth = await started();
      await winFor(fourth, "dick", "jason");
      expect((await rowOf(fourth)).coins).toBe(60);
    });
    it("goes to whoever has more left when the rounds are over, and to nobody when it is the same", async () => {
      const even = await started({ limit: 5 });
      for (let i = 0; i < 5; i++) {
        await go("dick", even);
        await go("jason", even);
      }
      expect(await rowOf(even)).toMatchObject({ outcome: "DRAW", how: "rounds", coins: 0 });
      const id = await started({ limit: 5 });
      await hurt(id, own.jason, 100);
      for (let i = 0; i < 5; i++) {
        await go("dick", id);
        await go("jason", id);
      }
      expect(await rowOf(id)).toMatchObject({ outcome: "A", how: "rounds", coins: 60 });
    });
    it("is over when everybody on one side gives up, and they share in nothing", async () => {
      const id = await started({}, [["barbara", "A"], ["jason", "B"]]);
      await go("dick", id);
      const before = (await user("barbara")).coins;
      await fights.act(people.barbara, id, { characterId: own.barbara, action: { type: "yield" }, round: 1, side: "A", narration: "" } as ActInput);
      const { log } = await go("jason", id, { type: "yield" });
      expect(log.outcome).toEqual({ winner: "A", how: "downed" });
      // She had given up before that: no coins, and nothing on her record.
      expect((await user("barbara")).coins).toBe(before);
      expect([await wl(own.barbara), await wl(own.jason), await wl(own.dick)]).toEqual([[0, 0], [0, 1], [1, 0]]);
    });
    it("can be ended by a moderator, without a winner", async () => {
      const id = await started();
      await refused(fights.endSkirmish(people.dick, id), 403, /Only a moderator/);
      await fights.endSkirmish(people.mod, id);
      expect(await rowOf(id)).toMatchObject({ outcome: "CANCELLED", settledAt: expect.any(Date) });
      expect(await db.moderationAction.count({ where: { action: "END_FIGHT" } })).toBe(1);
      expect(await user("dick")).toMatchObject({ skirmishWins: 0, skirmishLosses: 0 });
      expect((await logs(id)).at(-1)!.log).toMatchObject({ action: "end", outcome: { winner: null, how: "called" } });
      await refused(fights.endSkirmish(people.mod, id), 409);
    });
    it("can be fought again, with everybody asked to come back", async () => {
      const id = await started({}, [["jason", "B"], ["tim", "B"]]);
      await hurt(id, own.tim, 1);
      await go("dick", id, strike("tim"));
      await winFor(id, "dick", "jason").catch(() => undefined);
      await fights.endSkirmish(people.mod, id).catch(() => undefined);
      const again = (await read.rematchOf(people.jason, id))!;
      // Whoever opens it stands on side A now.
      expect(again).toMatchObject({ names: { A: "Red Hood’s side", B: "Nightwing’s side" }, characterId: own.jason });
      expect(again.invites.map((i) => [i.name, i.side])).toEqual([["Nightwing", "B"], ["Red Robin", "A"]]);
      expect(await read.rematchOf(people.roy, id)).toBeNull();
      const next = await open({ rematchOf: id, place: { threadId: again.threadId }, invites: again.invites.map(({ characterId, side }) => ({ characterId, side })) }, "jason");
      expect((await rowOf(next.id)).seats.filter((s) => s.status === "INVITED")).toHaveLength(2);
      await refused(open({ rematchOf: id }, "tim"), 409, /a rematch of that one already/);
      await refused(open({ rematchOf: id }, "roy"), 404);
    });
  });

  describe("leaving play", () => {
    it("takes a dropped character off the list, and calls it off when it was theirs", async () => {
      const { id } = await open();
      await join("jason", id);
      await claims.dropCharacter(people.jason, own.jason);
      expect((await rowOf(id)).seats).toHaveLength(1);
      await claims.dropCharacter(people.dick, own.dick);
      expect(await rowOf(id)).toMatchObject({ outcome: "CANCELLED" });
    });
    it("goes on without somebody who is banned or rejected, and ends when nobody is left", async () => {
      const id = await started({}, [["jason", "B"], ["tim", "B"]]);
      await bans.banUser(people.mod, { userId: people.tim.id, days: 3, reason: "Spam." });
      const b = (await view(id)).battle!;
      expect(b.fighters.find((f) => f.characterId === own.tim)!.state).toBe("OUT");
      await go("dick", id);
      // What happened in between is told with the next move.
      expect((await logs(id)).at(-1)!.log.before).toMatchObject([{ type: "left", who: "Red Robin" }]);
      await claims.rejectCharacter(people.mod, own.jason, "That is not how he talks.");
      expect(await rowOf(id)).toMatchObject({ outcome: "A" });
    });
    it("lets an NPC go who is only waiting for it to begin", async () => {
      const npc = await person("jason", "A henchman", { isNpc: true });
      const { id } = await open();
      await join("jason", id, "B", npc);
      await cast.deleteNpc(people.jason, npc, null);
      expect((await rowOf(id)).seats).toHaveLength(1);
    });
  });

  describe("the pages", () => {
    it("lists what somebody can join, what goes on, and what is over", async () => {
      const lobby = await open();
      const closed = await open({ join: "INVITE", nameB: "The Court of Owls" }, "tim");
      const live = await started();
      const over = await started();
      await winFor(over, "dick", "jason");
      const hub = (filter: Parameters<typeof read.skirmishHub>[1]["filter"], who: Name | null = null) => read.skirmishHub(who && people[who], { filter, page: 1 });
      const ids = (rows: { id: string }[]) => rows.map((r) => r.id).sort();
      const all = await hub(null);
      expect([ids(all.lobbies), ids(all.live), ids(all.history)]).toEqual([[lobby.id, closed.id].sort(), [live], [over]]);
      expect(ids((await hub("join")).lobbies)).toEqual([lobby.id]);
      expect(await hub("over")).toMatchObject({ lobbies: [], live: [], total: 1 });
      expect(ids((await hub("mine", "jason")).live)).toEqual([live]);
      expect(ids((await hub("mine", "tim")).lobbies)).toEqual([closed.id]);
      expect(all.history[0]).toMatchObject({ outcome: "A", A: { people: [{ name: "Nightwing" }] } });
      expect((await read.skirmishesNow(null, 3))[0].id).toBe(lobby.id);
    });
    it("keeps one in a hidden thread to whoever may read it", async () => {
      const { id, threadId } = await open();
      await db.post.updateMany({ where: { threadId }, data: { moderationStatus: "DENIED" } });
      expect((await read.skirmishHub(people.jason, { filter: null, page: 1 })).lobbies).toEqual([]);
      expect((await read.skirmishHub(people.dick, { filter: null, page: 1 })).lobbies).toHaveLength(1);
      await refused(join("jason", id), 404);
    });
    it("offers people what they can bring, and where they can stand", async () => {
      const npc = await person("jason", "A henchman", { isNpc: true });
      const { id } = await open({ roomA: 1 });
      const me = async (who: Name | null) => (await view(id, who)).me;
      expect(await me("jason")).toMatchObject({ sides: ["B"], there: [], bring: [{ id: own.jason, isNpc: false }, { id: npc, isNpc: true }] });
      expect(await me(null)).toMatchObject({ bring: [] });
      await join("jason", id);
      expect(await me("jason")).toMatchObject({ sides: ["B"], there: [{ characterId: own.jason }], bring: [{ id: npc }] });
    });
  });
});
