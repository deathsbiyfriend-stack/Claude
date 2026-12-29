import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "../roles";
import type { BossLog } from "./engine";
import type { ThreatFile } from "./file";
import type { ActInput } from "./schemas";

/**
 * Boss fights against a real database, so it only runs when it is given one it may fill:
 *   NEMESIS_TEST_DB=postgresql://… npx vitest run lib/nemesis
 * The database needs the migrations and nothing else.
 */
const TEST_DB = process.env.NEMESIS_TEST_DB;
if (TEST_DB) process.env.DATABASE_URL = TEST_DB;
vi.mock("../realtime", async (original) => ({ ...(await original<object>()), getIO: () => null, endSessions: () => undefined }));

const NAMES = ["lex", "bruce", "clark", "diana", "barry", "mod", "admin"] as const;
type Name = (typeof NAMES)[number];
const HOUR = 3_600_000;
const LONG = "They have been around for longer than anybody can remember, and they know more than they say.";

describe.skipIf(!TEST_DB)("Nemesis encounters", { timeout: 30_000 }, () => {
  let db: typeof import("../db").db;
  let getModerationLog: typeof import("../moderation-queue").getModerationLog;
  let nemesis: typeof import("./nemesis");
  let fights: typeof import("./fights");
  let read: typeof import("./read");
  let rewards: typeof import("./rewards");
  let arenas: typeof import("./arenas");
  let moderation: typeof import("../moderation");
  let claims: typeof import("../claims");
  let characters: typeof import("../characters");
  let combat: typeof import("../combat");
  let cast: typeof import("../npcs/cast");
  let office: typeof import("../npcs/office");
  let home: typeof import("../home");
  let bans: typeof import("../bans");
  let forum: typeof import("../forum");
  let jobs: typeof import("../jobs");
  const people = {} as Record<Name, Viewer>;
  const heroes = {} as Record<Name, string>;
  let ours = false;

  const refused = async (work: Promise<unknown>, status: number | null, message?: RegExp) => {
    const error = (await work.then(() => null, (e) => e)) as { status?: number; message: string } | null;
    expect(error, "it went through").not.toBeNull();
    if (status) expect(error!.status, error!.message).toBe(status);
    if (message) expect(error!.message).toMatch(message);
  };
  const stats = (n: number, over: object = {}) => ({ strength: n, speed: n, intelligence: n, durability: n, energy: n, combat: n, ...over });
  const attack = (name: string, over: object = {}) => ({ name, type: "ACTIVE" as const, description: "It hurts.", attribute: "STRENGTH", cost: 10, cooldown: 1, damageType: "heat", extra: null, origin: "innate", sources: [], ...over });
  const hero = async (who: Name, name: string, more: { alias?: string; n?: number; stats?: object; abilities?: object[]; weaknesses?: object[] } = {}) => {
    const block = stats(more.n ?? 30, more.stats);
    const c = await db.character.create({
      data: { userId: people[who].id, name, alias: more.alias ?? null, kind: "CANON", backstory: LONG, moderationStatus: "APPROVED", approved: true, claimedAs: more.alias ?? name, weaknesses: (more.weaknesses ?? []) as never, stats: { create: { ...block, total: Object.values(block).reduce((a, b) => a + b, 0), rank: "Legendary" } }, abilities: { create: (more.abilities ?? [attack("Blast"), attack("Shot", { damageType: "kinetic", extra: "precise" })]) as never } },
    });
    return c.id;
  };
  const file = (over: Partial<ThreatFile> = {}): ThreatFile => ({
    tier: "ELITE",
    intro: "You came all this way to lose. I am almost sorry for you.",
    defeat: "This is not how it was supposed to go.",
    arena: null,
    phases: [{ name: "Smiling", words: "", when: null, shift: null, moves: null }],
    telegraph: "Kryptonite Rain",
    legendary: ["Contempt"],
    weakPoints: [{ name: "The suit’s battery", type: "electric", leaves: "exposed", phase: 1 }],
    goals: [],
    ways: [{ how: "holdout", round: 10 }],
    rage: null,
    ...over,
  });
  const riddle = { how: "riddle" as const, question: "What walks on four legs, then two, then three?", answer: "A man\nhuman", clues: ["It was asked at Thebes.", "", ""] };
  const approve = async (who: Name = "lex", over: Partial<ThreatFile> = {}) => {
    const { characterId } = await nemesis.saveFile(people[who], file(over));
    await db.threatFile.update({ where: { characterId }, data: { moderationStatus: "APPROVED" } });
  };
  const ready = async (over: Partial<ThreatFile> = {}) => {
    await nemesis.designate(people.lex, { characterId: heroes.lex });
    await approve("lex", over);
  };
  const open = (over: object = {}) => fights.openFight(people.lex, { title: "The end of Metropolis", category: "gotham", content: LONG, join: "OPEN", seats: 3, hours: 24, invites: [], ...over });
  const started = async (over: Partial<ThreatFile> = {}, who: Name[] = ["bruce", "clark"], more: object = {}) => {
    await ready(over);
    const { id } = await open(more);
    for (const w of who) await fights.joinFight(people[w], id, heroes[w]);
    await fights.startFight(people.lex, id);
    return id;
  };
  const view = async (id: string, who: Name | null = null) => {
    const { encounter } = await db.bossFight.findUniqueOrThrow({ where: { id }, select: { encounter: { select: { threadId: true } } } });
    return (await read.getBossFight(encounter.threadId, who && people[who]))!;
  };
  type As = ActInput extends infer A ? (A extends unknown ? Omit<A, "round" | "side" | "narration"> : never) : never;
  const act = async (who: Name, id: string, input: As, narration = "") => {
    const { s } = (await view(id)).battle!;
    return fights.act(people[who], id, { ...input, round: s.round, side: s.side, narration } as ActInput);
  };
  const go = (who: Name, id: string, action: object = { type: "strike" }, narration = "") => act(who, id, { as: "hero", characterId: heroes[who], action } as As, narration);
  const boss = (id: string, action: object = { type: "defend" }) => act("lex", id, { as: "nemesis", action } as As);
  const spell = async (name: string) => (await db.ability.findFirstOrThrow({ where: { characterId: heroes.lex, name } })).id;
  /** Wears somebody down between two moves. */
  const hurt = (id: string, characterId: string, hp: number) => db.combatant.updateMany({ where: { characterId, encounter: { boss: { id } } }, data: { hp } });
  const late = (id: string) => db.bossFight.update({ where: { id }, data: { deadline: new Date(Date.now() - 1000) } });
  const fightOf = (id: string) => db.bossFight.findUniqueOrThrow({ where: { id }, include: { roster: true, encounter: { include: { combatants: true } } } });
  const logs = async (id: string) => (await db.post.findMany({ where: { kind: "COMBAT", thread: { encounters: { some: { boss: { id } } } } }, orderBy: { createdAt: "asc" } })).map((p) => ({ ...p, log: p.combatLog as unknown as BossLog }));
  const notesOf = async (who: Name) => (await db.notification.findMany({ where: { userId: people[who].id }, orderBy: { createdAt: "asc" } })).map((n) => `${n.title}|${n.body ?? ""}`);
  const coins = async (who: Name) => (await db.user.findUniqueOrThrow({ where: { id: people[who].id } })).coins;
  const row = (characterId: string) => db.character.findUniqueOrThrow({ where: { id: characterId } });
  const trusted = async (who: Name) => {
    const thread = await db.thread.create({ data: { title: "Old times", category: "gotham", authorId: people[who].id } });
    await db.post.createMany({ data: Array.from({ length: 25 }, () => ({ threadId: thread.id, authorId: people[who].id, content: LONG, moderationStatus: "APPROVED" as const })) });
  };

  beforeAll(async () => {
    ({ db } = await import("../db"));
    ({ getModerationLog } = await import("../moderation-queue"));
    if (await db.user.count({ where: { NOT: { email: { endsWith: "@nem.example.com" } } } })) throw new Error("NEMESIS_TEST_DB is in use. Give this test an empty one.");
    ours = true;
    [nemesis, fights, read, rewards, arenas, moderation, claims, characters, combat, cast, office, home, bans, forum, jobs] = await Promise.all([import("./nemesis"), import("./fights"), import("./read"), import("./rewards"), import("./arenas"), import("../moderation"), import("../claims"), import("../characters"), import("../combat"), import("../npcs/cast"), import("../npcs/office"), import("../home"), import("../bans"), import("../forum"), import("../jobs")]);
  });
  beforeEach(async () => {
    (globalThis as unknown as { rateBuckets?: Map<string, unknown> }).rateBuckets?.clear();
    await db.moderationAction.deleteMany();
    await db.pulsePost.deleteMany();
    await db.thread.deleteMany();
    await db.user.deleteMany();
    await db.board.upsert({ where: { slug: "gotham" }, update: {}, create: { slug: "gotham", name: "Gotham", about: "Rain.", art: "/art/x.webp", section: "Earth", order: 1 } });
    if ((await db.rankThreshold.count()) === 0) for (const [order, rankName, minTotal, maxTotal] of [[1, "Epic", 0, 99], [2, "Legendary", 100, 199], [3, "Mythological", 200, 299], [4, "Veteran", 300, null]] as const) await db.rankThreshold.create({ data: { order, rankName, minTotal, maxTotal, hpBonus: 0, attackBonus: 0 } as never });
    for (const name of NAMES) {
      const user = await db.user.create({ data: { email: `${name}@nem.example.com`, username: name, passwordHash: "none", role: name === "mod" ? "MODERATOR" : name === "admin" ? "ADMIN" : "USER" } });
      people[name] = { ...user, settings: {} as Viewer["settings"], needsConfirm: false } as unknown as Viewer;
    }
    heroes.lex = await hero("lex", "Lex Luthor", { n: 34, stats: { speed: 10 }, abilities: [attack("Kryptonite Rain", { damageType: "radiation", cost: 30, cooldown: 2 }), attack("Contempt", { damageType: "psychic", cost: 15 }), attack("Gauntlet", { damageType: "kinetic" })] });
    heroes.bruce = await hero("bruce", "Bruce Wayne", { alias: "Batman" });
    heroes.clark = await hero("clark", "Clark Kent", { alias: "Superman" });
    heroes.diana = await hero("diana", "Diana Prince", { alias: "Wonder Woman" });
    heroes.barry = await hero("barry", "Barry Allen", { alias: "The Flash" });
  });
  afterAll(async () => {
    if (!ours) return;
    await db.moderationAction.deleteMany();
    await db.thread.deleteMany();
    await db.user.deleteMany();
    await db.$disconnect();
  });

  describe("choosing a Nemesis", () => {
    it("takes one of their own characters (1)", async () => {
      expect(await nemesis.designate(people.lex, { characterId: heroes.lex })).toEqual({ characterId: heroes.lex, isNemesis: true });
      expect((await read.nemesisPart(heroes.lex, null))!.isNemesis).toBe(true);
      // Asking twice changes nothing.
      await nemesis.designate(people.lex, { characterId: heroes.lex });
    });
    it("takes one of their own NPCs (2)", async () => {
      const npc = await db.character.create({ data: { userId: people.lex.id, name: "Mercy Graves", kind: "ORIGINAL", isNpc: true, backstory: LONG, approved: true, moderationStatus: "APPROVED", stats: { create: { ...stats(20), total: 120, rank: "Legendary" } } } });
      await nemesis.designate(people.lex, { characterId: npc.id });
      expect((await row(npc.id)).isNemesis).toBe(true);
    });
    it("refuses the forum’s NPCs, other people’s characters, and whoever is not in play (3)", async () => {
      const npc = await db.character.create({ data: { userId: people.admin.id, name: "Darkseid", kind: "CANON", isNpc: true, isSystemNpc: true, backstory: LONG, approved: true, moderationStatus: "APPROVED" } });
      await refused(nemesis.designate(people.lex, { characterId: npc.id }), 400, /belongs to the forum/);
      await refused(nemesis.designate(people.lex, { characterId: heroes.bruce }), 404);
      await db.character.update({ where: { id: heroes.lex }, data: { approved: false, moderationStatus: "PENDING" } });
      await refused(nemesis.designate(people.lex, { characterId: heroes.lex }), 409, /approved first/);
    });
    it("keeps it to one, unless the other makes room (4, 5)", async () => {
      const second = await hero("lex", "Talia al Ghul");
      await nemesis.designate(people.lex, { characterId: heroes.lex });
      await refused(nemesis.designate(people.lex, { characterId: second }), 409, /Lex Luthor is your Nemesis/);
      await nemesis.designate(people.lex, { characterId: second, replaceCurrent: true });
      expect([(await row(heroes.lex)).isNemesis, (await row(second)).isNemesis]).toEqual([false, true]);
      // The database itself would not have it either.
      await expect(db.character.update({ where: { id: heroes.lex }, data: { isNemesis: true } })).rejects.toThrow();
    });
    it("keeps the file when they stand down, and has it again when they come back", async () => {
      await ready();
      await nemesis.standDown(people.lex);
      expect(await nemesis.nemesisOf(people.lex.id)).toBeNull();
      await refused(nemesis.standDown(people.lex), 409);
      await nemesis.designate(people.lex, { characterId: heroes.lex });
      expect((await nemesis.nemesisOf(people.lex.id))!.status).toBe("APPROVED");
    });
    it("writes every choice and every change to the staff log, and a string of saves once", async () => {
      const second = await hero("lex", "Talia al Ghul");
      await nemesis.designate(people.lex, { characterId: heroes.lex });
      await nemesis.saveFile(people.lex, file());
      await nemesis.saveFile(people.lex, file());
      await db.$executeRaw`UPDATE moderation_actions SET "createdAt" = "createdAt" - interval '2 hours'`;
      await nemesis.saveFile(people.lex, file());
      await nemesis.saveFile(people.lex, file());
      await nemesis.deleteFile(people.lex);
      await nemesis.designate(people.lex, { characterId: second, replaceCurrent: true });
      await nemesis.standDown(people.lex);
      const log = (await getModerationLog()).reverse();
      expect(log.every((l) => l.moderator === "lex")).toBe(true);
      expect(log.map((l) => `${l.action.slice(8)} ${l.target?.title}`)).toEqual([
        "DESIGNATE Lex Luthor",
        "FILE_CREATE Lex Luthor",
        "FILE_EDIT Lex Luthor",
        "FILE_DELETE Lex Luthor",
        "UNDESIGNATE Lex Luthor",
        "DESIGNATE Talia al Ghul",
        "UNDESIGNATE Talia al Ghul",
      ]);
    });
  });

  describe("the threat file", () => {
    beforeEach(() => nemesis.designate(people.lex, { characterId: heroes.lex }));
    it("is for a Nemesis only", async () => refused(nemesis.saveFile(people.bruce, file()), 409, /Choose your Nemesis first/));
    it("holds both tiers to their limits (6, 7, 9)", async () => {
      const phases = (n: number): ThreatFile["phases"] => Array.from({ length: n }, (_, i) => ({ name: `Phase ${i + 1}`, words: "", when: i === 0 ? null : { on: "hp" as const, at: 80 - i * 20 }, shift: null, moves: null }));
      await refused(nemesis.saveFile(people.lex, file({ phases: phases(3) })), 400, /An Elite has at most 2 phases/);
      await nemesis.saveFile(people.lex, file({ tier: "BOSS", phases: phases(3), ways: [{ how: "holdout", round: 11 }, riddle] }));
      await refused(nemesis.saveFile(people.lex, file({ tier: "BOSS", phases: phases(4) })), 400, /at most 3 phases/);
    });
    it("needs another way to win, and something to exploit (10, 11)", async () => {
      await refused(nemesis.saveFile(people.lex, file({ ways: [] })), 400, /at least one other way/);
      await refused(nemesis.saveFile(people.lex, file({ weakPoints: [] })), 400, /no weakness/);
      await db.character.update({ where: { id: heroes.lex }, data: { weaknesses: [{ kind: "broad", type: "sonic", why: "His hearing." }] } });
      await nemesis.saveFile(people.lex, file({ weakPoints: [] }));
    });
    it("waits for a moderator, and shows them the limits (12)", async () => {
      expect((await nemesis.saveFile(people.lex, file())).status).toBe("PENDING");
      const { files, total } = await nemesis.fileQueue();
      expect([total, files[0].character.name, files[0].checks.every((c) => c.ok)]).toEqual([1, "Lex Luthor", true]);
      expect((await moderation.pendingCounts()).files).toBe(1);
      // Nobody else can read it yet.
      expect((await read.nemesisPart(heroes.lex, people.bruce))!.file).toBeNull();
      expect((await read.nemesisPart(heroes.lex, people.lex))!.file).not.toBeNull();
    });
    it("is approved or sent back, and comes back again after a change (13, 14, 16)", async () => {
      await nemesis.saveFile(people.lex, file());
      const id = (await db.threatFile.findFirstOrThrow()).id;
      await refused(moderation.review(people.lex as never, { targetType: "THREAT_FILE", targetId: id, action: "APPROVE" }), 403);
      await moderation.review(people.mod, { targetType: "THREAT_FILE", targetId: id, action: "DENY", comment: "The telegraph needs more than a name." });
      let mine = (await nemesis.nemesisOf(people.lex.id))!;
      expect([mine.status, mine.modComment]).toEqual(["DENIED", "The telegraph needs more than a name."]);
      expect(await notesOf("lex")).toContain("Needs changes: The threat file of Lex Luthor|The telegraph needs more than a name.");
      expect((await home.deskFor(people.lex)).tasks.map((t) => t.title)).toContain("The threat file of Lex Luthor was sent back");
      await nemesis.saveFile(people.lex, file({ intro: "This time I mean it, and I have brought friends." }));
      expect((await nemesis.fileQueue()).files[0].lastRequest).toBe("The telegraph needs more than a name.");
      await moderation.review(people.mod, { targetType: "THREAT_FILE", targetId: id, action: "APPROVE" });
      await refused(moderation.review(people.admin, { targetType: "THREAT_FILE", targetId: id, action: "APPROVE" }), 409);
      expect((await nemesis.nemesisOf(people.lex.id))!.status).toBe("APPROVED");
      await nemesis.saveFile(people.lex, file({ defeat: "You will regret this for a very long time." }));
      mine = (await nemesis.nemesisOf(people.lex.id))!;
      expect(mine.status).toBe("PENDING");
    });
    it("goes up at once for somebody the forum trusts, until one is turned down (15)", async () => {
      await trusted("lex");
      expect((await nemesis.saveFile(people.lex, file())).status).toBe("APPROVED");
      expect((await nemesis.fileQueue()).total).toBe(0);
      await db.threatFile.updateMany({ data: { moderationStatus: "PENDING" } });
      await moderation.review(people.mod, { targetType: "THREAT_FILE", targetId: (await db.threatFile.findFirstOrThrow()).id, action: "DENY", comment: "Not like this." });
      expect((await nemesis.saveFile(people.lex, file())).status).toBe("PENDING");
    });
    it("spells attacks the way the sheet does, and knows only arenas that are on the list", async () => {
      await nemesis.saveFile(people.lex, file({ telegraph: "kryptonite rain", arena: "flooded" }));
      expect((await nemesis.nemesisOf(people.lex.id))!.file!.telegraph).toBe("Kryptonite Rain");
      await refused(nemesis.saveFile(people.lex, file({ arena: "nowhere" })), 400, /not on the list/);
      const place = (await arenas.arenaBy("flooded"))!;
      await arenas.changeArena("flooded", { ...place, hidden: true });
      // Whoever has it already keeps it.
      await nemesis.saveFile(people.lex, file({ arena: "flooded" }));
      await nemesis.saveFile(people.lex, file());
      await refused(nemesis.saveFile(people.lex, file({ arena: "flooded" })), 400);
      await arenas.changeArena("flooded", { ...place, hidden: false });
    });
    it("cannot be approved or used once the sheet no longer fits it", async () => {
      await nemesis.saveFile(people.lex, file());
      await db.ability.updateMany({ where: { characterId: heroes.lex, name: "Contempt" }, data: { name: "Scorn" } });
      const { id } = await db.threatFile.findFirstOrThrow();
      await refused(moderation.review(people.mod, { targetType: "THREAT_FILE", targetId: id, action: "APPROVE" }), 409, /no attack called Contempt/);
      await db.threatFile.updateMany({ data: { moderationStatus: "APPROVED" } });
      await refused(open(), 409, /no longer fits/);
    });
  });

  describe("opening a fight and joining it", () => {
    it("makes a thread with the Nemesis speaking first (17)", async () => {
      await ready();
      const { id, threadId } = await open();
      const v = await view(id);
      expect([v.stage, v.nemesis.name, v.owner.username, v.seats]).toEqual(["LOBBY", "Lex Luthor", "lex", 3]);
      expect((await db.post.findFirstOrThrow({ where: { threadId, isOpening: true } })).characterId).toBe(heroes.lex);
      await refused(open(), 409, /already has a fight open/);
      expect(await db.thread.count()).toBe(1);
    });
    it("needs an approved file, and no more heroes than the tier allows (18, 19)", async () => {
      await nemesis.designate(people.lex, { characterId: heroes.lex });
      await refused(open(), 400, /needs a threat file/);
      await nemesis.saveFile(people.lex, file());
      await refused(open(), 400, /still has to approve/);
      await approve();
      await refused(open({ seats: 4 }), 400, /2 to 3 heroes/);
      await refused(open({ seats: 1 }), 400);
      await approve("lex", { tier: "BOSS", ways: [{ how: "holdout", round: 11 }] });
      await open({ seats: 5 });
      expect(await db.thread.count()).toBe(1);
    });
    it("lets anybody in while it is open, once, with a character of their own (20, 21, 22)", async () => {
      await ready();
      const { id } = await open({ seats: 2 });
      expect((await fights.joinFight(people.bruce, id, heroes.bruce)).status).toBe("IN");
      await refused(fights.joinFight(people.bruce, id, heroes.bruce), 409, /one character/);
      const alfred = await db.character.create({ data: { userId: people.clark.id, name: "Krypto", kind: "CANON", isNpc: true, backstory: LONG, approved: true, moderationStatus: "APPROVED", stats: { create: { ...stats(9), total: 54, rank: "Epic" } } } });
      await refused(fights.joinFight(people.clark, id, alfred.id), 400, /NPCs cannot join/);
      const talia = await hero("lex", "Talia al Ghul");
      await refused(fights.joinFight(people.lex, id, talia), 400, /You play Lex Luthor/);
      await refused(fights.joinFight(people.clark, id, heroes.diana), 404);
      await fights.joinFight(people.clark, id, heroes.clark);
      await refused(fights.joinFight(people.diana, id, heroes.diana), 409, /places are taken/);
      expect((await view(id)).forecast).not.toBeNull();
      expect(await notesOf("lex")).toContain("Superman stands against Lex Luthor|That makes 2. You can begin whenever you like.");
    });
    it("asks first, if its player wants that", async () => {
      await ready();
      const { id } = await open({ join: "APPROVAL" });
      expect((await fights.joinFight(people.bruce, id, heroes.bruce)).status).toBe("ASKED");
      await fights.joinFight(people.clark, id, heroes.clark);
      const [bruce, clark] = (await view(id)).roster;
      await refused(fights.answerSeat(people.clark, id, { action: "accept", seatId: bruce.id }), 403);
      expect((await home.deskFor(people.lex)).tasks.map((t) => t.title)).toContain("2 heroes want to stand against Lex Luthor");
      await fights.answerSeat(people.lex, id, { action: "accept", seatId: bruce.id });
      await fights.answerSeat(people.lex, id, { action: "remove", seatId: clark.id });
      expect((await view(id)).roster.map((r) => [r.name, r.status])).toEqual([["Batman", "IN"]]);
      expect((await notesOf("clark")).at(-1)).toMatch(/^No place for Superman this time/);
    });
    it("is by invitation, if its player wants that", async () => {
      await ready();
      const { id } = await open({ join: "INVITE", invites: [heroes.bruce, heroes.lex] });
      await refused(fights.joinFight(people.clark, id, heroes.clark), 403, /by invitation/);
      expect((await notesOf("bruce"))[0]).toMatch(/^Lex Luthor is calling Batman out/);
      expect((await home.deskFor(people.bruce)).tasks.map((t) => t.title)).toContain("Lex Luthor is calling Batman out");
      await refused(fights.invite(people.lex, id, heroes.bruce), 409, /invited already/);
      expect((await fights.joinFight(people.bruce, id, heroes.bruce)).status).toBe("IN");
      await fights.leaveLobby(people.bruce, id);
      expect((await view(id)).roster).toEqual([]);
      await refused(fights.joinFight(people.bruce, id, heroes.bruce), 403);
    });
    it("never sends the answer to the riddle to anybody else", async () => {
      await ready({ ways: [riddle], defeat: "SECRET LAST WORDS", phases: [{ name: "One", words: "", when: null, shift: null, moves: null }, { name: "Two", words: "SECRET PHASE", when: { on: "hp", at: 50 }, shift: null, moves: null }] });
      const { id } = await open();
      for (const w of ["bruce", "clark"] as const) await fights.joinFight(people[w], id, heroes[w]);
      const lobby = JSON.stringify(await view(id, "bruce"));
      await fights.startFight(people.lex, id);
      const live = JSON.stringify(await view(id, "bruce"));
      const part = JSON.stringify(await read.nemesisPart(heroes.lex, people.bruce));
      const hub = JSON.stringify(await read.nemesisHub(people.bruce, { filter: null, page: 1 }));
      for (const text of [lobby, live, part, hub]) expect(text).not.toMatch(/human|Thebes|SECRET/);
      expect(lobby).toMatch(/What walks on four legs/);
    });
    it("needs two heroes, and then begins with a post of its own (23, 24)", async () => {
      await ready();
      const { id, threadId } = await open();
      await fights.joinFight(people.bruce, id, heroes.bruce);
      await refused(fights.startFight(people.lex, id), 400, /at least 2 heroes/);
      await fights.joinFight(people.clark, id, heroes.clark);
      await refused(fights.startFight(people.bruce, id), 403);
      await fights.startFight(people.lex, id);
      await refused(fights.startFight(people.lex, id), 409);
      const f = await fightOf(id);
      expect([f.encounter.status, f.encounter.combatants.length, f.deadline! > new Date(Date.now() + 23 * HOUR)]).toEqual(["ACTIVE", 3, true]);
      const [post] = await logs(id);
      expect([post.threadId, post.content, post.log.action, post.log.against]).toEqual([threadId, file().intro, "start", ["Batman", "Superman"]]);
      expect((await notesOf("bruce")).at(-1)).toMatch(/^The fight against Lex Luthor has begun/);
      expect((await home.deskFor(people.bruce)).tasks.map((t) => t.title)).toContain("Your move: Batman against Lex Luthor");
    });
    it("can be called off before it begins, and by nobody else", async () => {
      await ready();
      const { id } = await open();
      await fights.joinFight(people.bruce, id, heroes.bruce);
      await refused(fights.endBossFight(people.bruce, id), 403);
      await fights.endBossFight(people.lex, id);
      expect((await fightOf(id)).encounter.status).toBe("DECLINED");
      expect((await notesOf("bruce")).at(-1)).toMatch(/was called off/);
      await open();
    });
    it("is called off by itself after two weeks, and does not lock its thread before that", async () => {
      await ready();
      const { id, threadId } = await open();
      await db.thread.update({ where: { id: threadId }, data: { lastPostAt: new Date(Date.now() - 10 * 24 * HOUR) } });
      expect(await jobs.lockQuietThreads()).toBe(0);
      await db.bossFight.update({ where: { id }, data: { createdAt: new Date(Date.now() - 15 * 24 * HOUR) } });
      await fights.sweepFights();
      expect((await fightOf(id)).outcome).toBe("CANCELLED");
    });
  });

  describe("the fight", () => {
    it("lets the heroes move in any order, and then it is the Nemesis’s turn (25)", async () => {
      const id = await started();
      await go("clark", id, { type: "strike" }, LONG);
      await refused(go("clark", id), null, /already moved this round/);
      await refused(boss(id), null, /the heroes' turn/);
      await refused(act("bruce", id, { as: "nemesis", action: { type: "defend" } }), 403);
      await refused(act("bruce", id, { as: "hero", characterId: heroes.clark, action: { type: "strike" } }), 403);
      await go("bruce", id);
      const v = await view(id, "lex");
      expect([v.battle!.s.side, v.me.owner]).toEqual(["NEMESIS", true]);
      expect((await notesOf("lex")).at(-1)).toMatch(/^Your turn as Lex Luthor/);
      expect((await home.deskFor(people.lex)).tasks.map((t) => t.title)).toContain("Your turn as Lex Luthor");
      await boss(id, { type: "strike", on: heroes.bruce });
      expect((await view(id)).battle!.s.round).toBe(2);
      expect((await logs(id)).map((p) => p.log.action)).toEqual(["start", "strike", "strike", "strike"]);
      // Writing in a fight earns what writing always earns.
      expect(await coins("clark")).toBeGreaterThan(0);
      expect(await coins("bruce")).toBe(0);
    });
    it("does not act on what somebody saw a moment ago", async () => {
      const id = await started();
      await refused(fights.act(people.lex, id, { as: "nemesis", action: { type: "defend" }, round: 1, side: "NEMESIS", narration: "" }), 409, /moved on since you looked/);
      const both = await Promise.allSettled([go("bruce", id), go("bruce", id)]);
      expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    });
    it("announces the big one a turn ahead (26, 27)", async () => {
      const id = await started();
      const rain = await spell("Kryptonite Rain");
      for (const w of ["bruce", "clark"] as const) await go(w, id, { type: "defend" });
      await refused(boss(id, { type: "ability", abilityId: rain, on: heroes.bruce }), null, /has to be telegraphed first/);
      await refused(boss(id, { type: "release" }), null, /Telegraph it first/);
      const { log } = await boss(id, { type: "telegraph" });
      expect(log.energySpent).toBe(0);
      expect((await view(id)).battle!.s.telegraph!.ability).toBe("Kryptonite Rain");
      expect((await notesOf("bruce")).at(-1)).toMatch(/Kryptonite Rain is coming/);
      for (const w of ["bruce", "clark"] as const) await go(w, id, { type: "defend" });
      expect((await boss(id, { type: "release" })).log.hits).toHaveLength(2);
    });
    it("answers with legendary points once a hero has moved (28)", async () => {
      const id = await started();
      const contempt = await spell("Contempt");
      const answer = () => act("lex", id, { as: "legendary", action: { type: "ability", abilityId: contempt, on: heroes.bruce } });
      await refused(answer(), null, /Wait until a hero has moved/);
      await go("bruce", id);
      expect((await notesOf("lex")).at(-1)).toMatch(/^The heroes are moving against Lex Luthor\|You have 2 legendary points/);
      const { log } = await answer();
      expect([log.points, log.energySpent, (await view(id)).battle!.s.points]).toEqual([1, 0, 1]);
      await refused(answer(), null, /once a round/);
    });
    it("changes phase, and moves the points around (29)", async () => {
      const id = await started({ phases: [{ name: "Smiling", words: "", when: null, shift: null, moves: null }, { name: "Not smiling", words: "He takes off the jacket.", when: { on: "hp", at: 60 }, shift: { from: "energy", to: "strength", points: 5 }, moves: null }] });
      const { maxHp } = (await fightOf(id)).encounter.combatants.find((c) => c.characterId === heroes.lex)!;
      await hurt(id, heroes.lex, Math.floor(maxHp * 0.6));
      const { log } = await go("bruce", id);
      expect(log.events).toContainEqual({ type: "phase", name: "Not smiling", words: "He takes off the jacket." });
      const b = (await view(id)).battle!;
      expect([b.boss.stats.strength, b.boss.stats.energy]).toEqual([39, 29]);
    });
    it("lets a precise attack find the weak point (30)", async () => {
      const id = await started();
      const shot = await db.ability.findFirstOrThrow({ where: { characterId: heroes.bruce, name: "Shot" } });
      const { log } = await go("bruce", id, { type: "ability", abilityId: shot.id });
      expect(log.hits[0].spot).toBe("The suit’s battery");
      expect(log.events).toContainEqual(expect.objectContaining({ type: "status", status: "exposed" }));
    });
    it("lets somebody come in for the next round, and makes more of the Nemesis (35)", async () => {
      const id = await started();
      const before = (await view(id)).battle!.boss.maxHp;
      await fights.joinFight(people.diana, id, heroes.diana);
      expect((await view(id)).battle!.arriving.map((h) => h.name)).toEqual(["Wonder Woman"]);
      await refused(go("diana", id), null, /not in this fight/);
      for (const w of ["bruce", "clark"] as const) await go(w, id);
      const { log } = await boss(id);
      expect(log.events).toContainEqual({ type: "joined", who: "Wonder Woman" });
      expect((await view(id)).battle!.boss.maxHp).toBeGreaterThan(before);
      await go("diana", id);
      const boss_ = (await fightOf(id)).encounter.combatants.find((c) => c.characterId === heroes.lex)!;
      await hurt(id, heroes.lex, Math.floor(boss_.maxHp / 5));
      await refused(fights.joinFight(people.barry, id, heroes.barry), 409, /places are taken/);
    });
    it("lets somebody leave, and not come back", async () => {
      const id = await started({}, ["bruce", "clark", "diana"]);
      await go("diana", id, { type: "leave" });
      expect((await fightOf(id)).roster.find((r) => r.userId === people.diana.id)!.status).toBe("OUT");
      await refused(fights.joinFight(people.diana, id, heroes.diana), 409, /left this fight already/);
      // They are free again, while the others are not.
      await claims.dropCharacter(people.diana, heroes.diana);
      await refused(claims.dropCharacter(people.bruce, heroes.bruce), 409, /in a fight/);
    });
    it("uses up a health pack only when the move is allowed", async () => {
      const id = await started();
      const item = await db.shopItem.create({ data: { sku: `pack-${id}`, name: "Bandages", description: "They help.", type: "CONSUMABLE", cost: 10, value: 30 } });
      await db.inventory.create({ data: { userId: people.bruce.id, itemId: item.id, quantity: 1 } });
      await refused(go("bruce", id, { type: "item", itemId: item.id, on: heroes.clark }), null, /full HP/);
      expect(await db.inventory.count({ where: { userId: people.bruce.id } })).toBe(1);
      await hurt(id, heroes.clark, 20);
      expect((await go("bruce", id, { type: "item", itemId: item.id, on: heroes.clark })).log.healed).toBe(30);
      expect(await db.inventory.count({ where: { userId: people.bruce.id } })).toBe(0);
      await db.shopItem.delete({ where: { id: item.id } });
    });
    it("can be paused twice by its player, and goes on by itself", async () => {
      const id = await started();
      await refused(fights.pauseFight(people.bruce, id, true), 403);
      await fights.pauseFight(people.lex, id, true);
      await refused(go("bruce", id), 409, /paused/);
      await fights.pauseFight(people.lex, id, false);
      await fights.pauseFight(people.lex, id, true);
      await db.bossFight.update({ where: { id }, data: { pausedAt: new Date(Date.now() - 8 * 24 * HOUR) } });
      await fights.sweepFights();
      expect((await fightOf(id)).pausedAt).toBeNull();
      await refused(fights.pauseFight(people.lex, id, true), 409, /2 times already/);
      await fights.pauseFight(people.mod, id, true);
    });
    it("stays out of the way of duels", async () => {
      const id = await started();
      const { encounterId, encounter } = await fightOf(id);
      expect(await combat.getOpenEncounter(encounter.threadId)).toBeNull();
      await refused(combat.challenge(people.bruce, { threadId: encounter.threadId, attackerId: heroes.bruce, defenderId: heroes.clark }), 409);
      await refused(combat.resolve(people.bruce, { encounterId, attackerId: heroes.bruce, defenderId: heroes.lex, action: { type: "yield" }, narration: "" }), 409);
      await refused(combat.endFight(people.mod, encounterId), 409);
      await go("bruce", id);
    });
  });

  describe("the clock", () => {
    it("reminds whoever has little time left, once", async () => {
      const id = await started();
      await go("bruce", id);
      await db.bossFight.update({ where: { id }, data: { deadline: new Date(Date.now() + 5 * HOUR) } });
      await fights.sweepFights();
      await fights.sweepFights();
      const left = (n: string[]) => n.filter((x) => /hours left to move/.test(x));
      expect([left(await notesOf("clark")).length, left(await notesOf("bruce")).length]).toEqual([1, 0]);
    });
    it("guards for a hero who does not answer, and goes on without them after two", async () => {
      const id = await started({}, ["bruce", "clark", "diana"]);
      for (let round = 1; round <= 2; round++) {
        await go("bruce", id);
        await go("clark", id);
        await late(id);
        await fights.sweepFights();
        const f = await view(id);
        expect(f.battle!.s.side).toBe("NEMESIS");
        expect(f.battle!.heroes.find((h) => h.name === "Wonder Woman")!.state).toBe(round === 1 ? "IN" : "OUT");
        const { log } = await boss(id);
        // What the clock did is told with the next post.
        expect(log.before[0]).toEqual(round === 1 ? { type: "missed", who: "Wonder Woman" } : { type: "left", who: "Wonder Woman", silent: true });
      }
      expect((await fightOf(id)).roster.find((r) => r.userId === people.diana.id)!.status).toBe("OUT");
      expect((await notesOf("diana")).some((n) => n.startsWith("Wonder Woman fell back"))).toBe(true);
    });
    it("ends without a winner when the Nemesis is silent twice (34)", async () => {
      const id = await started();
      for (let i = 0; i < 2; i++) {
        for (const w of ["bruce", "clark"] as const) await go(w, id, { type: "defend" });
        await late(id);
        await fights.sweepFights();
      }
      const f = await fightOf(id);
      expect([f.outcome, f.how]).toEqual(["DRAW", "silence"]);
      expect([(await row(heroes.lex)).nemesisWins, (await row(heroes.lex)).nemesisLosses, await coins("bruce")]).toEqual([0, 0, 0]);
      expect((await logs(id)).at(-1)!.log.action).toBe("end");
    });
    it("waits while the thread is locked", async () => {
      const id = await started();
      await db.thread.update({ where: { id: (await fightOf(id)).encounter.threadId }, data: { locked: true } });
      await late(id);
      await fights.sweepFights();
      const f = await fightOf(id);
      expect([f.outcome, f.deadline! > new Date()]).toEqual([null, true]);
    });
  });

  describe("how it ends", () => {
    const fell = async (more: object = {}) => {
      const id = await started({}, ["bruce", "clark"], more);
      for (let i = 0; i < 6; i++) {
        for (const w of ["bruce", "clark"] as const) await go(w, id, { type: "defend" });
        await boss(id);
      }
      await hurt(id, heroes.lex, 1);
      await go("clark", id, { type: "strike" });
      return id;
    };
    it("pays the heroes, and gives them trophies, a record and a place in history (32)", async () => {
      const id = await fell();
      const f = await fightOf(id);
      expect([f.outcome, f.how, f.encounter.status]).toEqual(["HEROES", "beaten", "ENDED"]);
      const [bruce, clark] = [await coins("bruce"), await coins("clark")];
      // Half by turns, half by what they did, and something on top for whoever did the most.
      expect(clark).toBeGreaterThan(bruce);
      expect(bruce).toBeGreaterThan(70);
      expect(Math.abs(bruce + clark - 350)).toBeLessThanOrEqual(5);
      expect((await db.nemesisTrophy.findMany({ where: { userId: people.clark.id } })).map((t) => t.kind).sort()).toEqual(["CHAMPION", "SLAYER"]);
      expect((await rewards.trophyWall(people.clark.id)).map((t) => t.kind)).toEqual(["CHAMPION"]);
      expect((await rewards.trophyWall(people.bruce.id)).map((t) => t.kind)).toEqual(["SLAYER"]);
      expect(await db.inventory.count({ where: { userId: people.clark.id, item: { sku: { in: ["card-frame-slayer", "card-frame-champion"] } } } })).toBe(2);
      expect([(await row(heroes.lex)).nemesisWins, (await row(heroes.lex)).nemesisLosses, await coins("lex")]).toEqual([0, 1, await coins("lex")]);
      const event = await db.timelineEvent.findUniqueOrThrow({ where: { id: f.eventId! } });
      expect(event.title).toBe("Lex Luthor is brought down");
      expect(event.description).toMatch(/^Batman and Superman stood against Lex Luthor, an Elite, for 7 rounds\..*Superman did the most/);
      expect(event.characterIds).toEqual([heroes.lex, heroes.bruce, heroes.clark]);
      expect((await db.pulsePost.findFirstOrThrow({ where: { newsKey: `boss:${id}` } })).content).toMatch(/Lex Luthor|@/);
      // A second look changes nothing.
      await db.bossFight.update({ where: { id }, data: { settledAt: null } });
      await rewards.settle(id);
      expect([await coins("bruce"), await coins("clark")]).toEqual([bruce, clark]);
      expect(await db.nemesisTrophy.count()).toBe(3);
    });
    it("pays the same two players for the same match-up once in two weeks", async () => {
      await fell();
      const before = await coins("clark");
      const { id } = await open({ title: "Once more" });
      for (const w of ["clark", "diana"] as const) await fights.joinFight(people[w], id, heroes[w]);
      await fights.startFight(people.lex, id);
      for (let i = 0; i < 6; i++) {
        for (const w of ["clark", "diana"] as const) await go(w, id, { type: "defend" });
        await boss(id);
      }
      await hurt(id, heroes.lex, 1);
      await go("diana", id);
      expect([(await coins("clark")) - before, (await coins("diana")) > 100]).toEqual([0, true]);
      expect((await row(heroes.lex)).nemesisLosses).toBe(2);
    });
    it("pays the Nemesis when nobody is left standing (33)", async () => {
      const id = await started({}, ["bruce", "clark"]);
      for (let i = 0; i < 5; i++) {
        for (const w of ["bruce", "clark"] as const) await go(w, id, { type: "defend" });
        await boss(id);
      }
      for (const w of ["bruce", "clark"] as const) await go(w, id);
      await hurt(id, heroes.bruce, 1);
      await hurt(id, heroes.clark, 1);
      await boss(id, { type: "strike", on: heroes.bruce });
      expect((await view(id)).battle!.heroes.find((h) => h.name === "Batman")!.state).toBe("DOWN");
      await go("clark", id);
      await boss(id, { type: "strike", on: heroes.clark });
      const f = await fightOf(id);
      expect([f.outcome, f.how, f.coins, await coins("lex") >= 300]).toEqual(["NEMESIS", "downed", 300, true]);
      expect((await rewards.trophyWall(people.lex.id)).map((t) => t.kind)).toEqual(["LORD"]);
      expect(await rewards.trophyWall(people.bruce.id)).toEqual([]);
      const part = (await read.nemesisPart(heroes.lex, null))!;
      expect([part.wins, part.losses, part.unbroken]).toEqual([1, 0, true]);
      expect((await db.timelineEvent.findUniqueOrThrow({ where: { id: f.eventId! } })).title).toBe("Lex Luthor stands over them all");
    });
    it("lets the Nemesis slip away on their own turn, and half pays whoever had them beaten (31)", async () => {
      const id = await started();
      await refused(act("lex", id, { as: "retreat" }), 409, /their own turn/);
      for (const w of ["bruce", "clark"] as const) await go(w, id);
      await act("lex", id, { as: "retreat" });
      expect([(await fightOf(id)).outcome, (await row(heroes.lex)).nemesisLosses, await coins("bruce")]).toEqual(["RETREAT", 0, 0]);
      expect(await db.nemesisTrophy.count()).toBe(0);
      const hub = await read.nemesisHub(null, { filter: "away", page: 1 });
      expect(hub.history.map((h) => [h.nemesis.name, h.owner.username, h.outcome])).toEqual([["Lex Luthor", "lex", "RETREAT"]]);

      const { id: again } = await open();
      for (const w of ["bruce", "clark"] as const) await fights.joinFight(people[w], again, heroes[w]);
      await fights.startFight(people.lex, again);
      for (const w of ["bruce", "clark"] as const) await go(w, again);
      await hurt(again, heroes.lex, 5);
      await act("lex", again, { as: "retreat" });
      expect(await coins("bruce")).toBeGreaterThan(0);
      expect(await coins("bruce")).toBeLessThan(40);
    });
    it("ends with the right answer to the riddle", async () => {
      const id = await started({ ways: [riddle] });
      for (const w of ["bruce", "clark"] as const) await go(w, id);
      await boss(id);
      expect((await go("bruce", id, { type: "answer", text: "the wind" })).log.guess).toEqual({ text: "the wind", right: false });
      await go("clark", id, { type: "answer", text: " Human! " });
      expect((await fightOf(id)).how).toBe("riddle");
    });
    it("is ended by a moderator without a winner", async () => {
      const id = await started();
      await refused(fights.endBossFight(people.lex, id), 403, /Only a moderator/);
      await fights.endBossFight(people.mod, id);
      expect([(await fightOf(id)).outcome, await db.timelineEvent.count(), await coins("bruce")]).toEqual(["CANCELLED", 0, 0]);
      expect((await logs(id)).at(-1)!.log.outcome).toEqual({ winner: null, how: "called" });
    });
    it("is on the Nemesis page for everybody (36)", async () => {
      const id = await fell();
      const hub = await read.nemesisHub(null, { filter: "heroes", page: 1 });
      expect(hub.history.map((h) => [h.id, h.nemesis.name, h.owner.username, h.outcome, h.heroes.map((x) => [x.name, x.mvp])])).toEqual([[id, "Lex Luthor", "lex", "HEROES", [["Batman", false], ["Superman", true]]]]);
      expect(hub.nemeses.map((n) => [n.name, n.losses])).toEqual([["Lex Luthor", 1]]);
      expect((await read.nemesisHub(null, { filter: "nemesis", page: 1 })).history).toEqual([]);
    });
  });

  describe("when somebody leaves the story", () => {
    it("calls the fight off without its Nemesis", async () => {
      const id = await started();
      await refused(claims.dropCharacter(people.lex, heroes.lex), 409);
      await claims.rejectCharacter(people.admin, heroes.lex, "This was approved by mistake.");
      expect([(await fightOf(id)).outcome, (await row(heroes.lex)).isNemesis]).toEqual(["CANCELLED", false]);
      expect((await notesOf("bruce")).at(-1)).toMatch(/called off/);
    });
    it("goes on without a hero", async () => {
      const id = await started({}, ["bruce", "clark", "diana"]);
      await go("bruce", id);
      await go("clark", id);
      await claims.rejectCharacter(people.admin, heroes.diana, "This was approved by mistake.");
      const v = await view(id);
      expect([v.stage, v.battle!.s.side]).toEqual(["LIVE", "NEMESIS"]);
      expect((await boss(id)).log.before).toContainEqual({ type: "left", who: "Wonder Woman" });
      await bans.banUser(people.admin, { userId: people.bruce.id, days: 3, reason: "Cool off." });
      expect((await view(id)).stage).toBe("LIVE");
      await bans.banUser(people.admin, { userId: people.lex.id, days: 3, reason: "Cool off as well." });
      expect([(await view(id)).stage, (await row(heroes.lex)).isNemesis]).toEqual(["OVER", true]);
    });
    it("keeps the sheet as it is while it lasts", async () => {
      await started();
      await refused(characters.setAttributes(people.admin, heroes.bruce, stats(31) as never), 409, /in a fight/);
    });
    it("lets go of an NPC who is deleted or moved", async () => {
      const make = async (name: string) => {
        const c = await db.character.create({ data: { userId: people.lex.id, name, kind: "ORIGINAL", isNpc: true, backstory: LONG, approved: true, moderationStatus: "APPROVED", stats: { create: { ...stats(20), total: 120, rank: "Legendary" } }, abilities: { create: [attack("Kryptonite Rain"), attack("Contempt")] as never } } });
        await nemesis.designate(people.lex, { characterId: c.id, replaceCurrent: true });
        await approve("lex", { telegraph: "Kryptonite Rain" });
        return c.id;
      };
      const mercy = await make("Mercy");
      const { id } = await open();
      await cast.deleteNpc(people.lex, mercy, null);
      expect([(await fightOf(id)).outcome, (await row(mercy)).isNemesis]).toEqual(["CANCELLED", false]);
      const hope = await make("Hope");
      await office.moveNpc(people.admin, hope, "bruce");
      expect((await row(hope)).isNemesis).toBe(false);
      await nemesis.designate(people.bruce, { characterId: hope });
      expect((await nemesis.nemesisOf(people.bruce.id))!.file!.telegraph).toBe("Kryptonite Rain");
    });
    it("keeps the record of a Nemesis who is erased", async () => {
      const id = await started();
      for (const w of ["bruce", "clark"] as const) await go(w, id);
      await act("lex", id, { as: "retreat" });
      await db.character.delete({ where: { id: heroes.lex } });
      const v = await view(id);
      expect([v.nemesis.id, v.nemesis.name, v.battle]).toEqual([null, "Lex Luthor", null]);
      expect((await read.nemesisHub(null, { filter: null, page: 1 })).history[0].nemesis.name).toBe("Lex Luthor");
    });
    it("goes with its thread while nobody has come yet", async () => {
      await ready();
      const { id, threadId } = await open();
      await forum.deletePost(people.lex, (await db.post.findFirstOrThrow({ where: { threadId } })).id, null);
      expect(await db.bossFight.count({ where: { id } })).toBe(0);
    });
  });
});
