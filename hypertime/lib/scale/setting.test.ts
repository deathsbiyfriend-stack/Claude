import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { CombatLog } from "../combat-engine";
import type { Viewer } from "../roles";
import { diffSheet, savedSheet, toSheet } from "../sheet-diff";
import { ALL_SCALES, might } from "./rules";

/**
 * Who is how big, against a real database, so it only runs when it is given one it may fill:
 *   SCALE_TEST_DB=postgresql://… npx vitest run lib/scale
 * The database needs the migrations and nothing else.
 */
const TEST_DB = process.env.SCALE_TEST_DB;
if (TEST_DB) process.env.DATABASE_URL = TEST_DB;
vi.mock("../realtime", async (original) => ({ ...(await original<object>()), getIO: () => null, endSessions: () => undefined }));

const NAMES = ["tim", "clark", "diana", "mod", "admin"] as const;
type Name = (typeof NAMES)[number];
const LONG = "They have been around for longer than anybody can remember, and they know more than they say about all of it.";

describe.skipIf(!TEST_DB)("Scales", { timeout: 20_000 }, () => {
  let db: typeof import("../db").db;
  let setting: typeof import("./setting");
  let fights: typeof import("./fights");
  let combat: typeof import("../combat");
  let characters: typeof import("../characters");
  let cast: typeof import("../npcs/cast");
  let forum: typeof import("../forum");
  let moderation: typeof import("../moderation");
  let queue: typeof import("../moderation-queue");
  let schemas: typeof import("../schemas");
  const people = {} as Record<Name, Viewer>;
  let ours = false;

  const refused = async (work: Promise<unknown>, /** Null for a move that the rules refuse. */ status: number | null, message?: RegExp) => {
    const error = (await work.then(() => null, (e) => e)) as { status?: number; message: string } | null;
    expect(error, "it went through").not.toBeNull();
    if (message) expect(error!.message).toMatch(message);
    expect(error!.status ?? null, error!.message).toBe(status);
  };
  const even = (total: number) => ({ strength: total - 5 * Math.floor(total / 6), speed: Math.floor(total / 6), intelligence: Math.floor(total / 6), durability: Math.floor(total / 6), energy: Math.floor(total / 6), combat: Math.floor(total / 6) });
  const weakness = { kind: "broad", type: "heat", why: "Fire hurts, and there is a lot of it in this city." };
  const sheet = (name: string, more: object = {}) => schemas.characterSchema.parse({ name, kind: "CANON", backstory: LONG, portraitUrl: null, abilities: [], stats: even(99), weaknesses: [weakness], ...more });
  const npc = (name: string, more: object = {}) => schemas.npcSchema.parse({ name, backstory: LONG, portraitUrl: null, abilities: [], stats: even(60), weaknesses: [weakness], ...more });
  /** Somebody in play already. */
  const person = async (who: Name, name: string, more: { alias?: string; scale?: number; total?: number; kind?: "CANON" | "ORIGINAL"; restraint?: string; abilities?: object[]; weaknesses?: object[]; scaleBy?: string | null; isNpc?: boolean; isSystemNpc?: boolean; unranked?: boolean } = {}) => {
    const total = more.total ?? 120;
    const c = await db.character.create({
      data: {
        userId: people[who].id, name, alias: more.alias ?? null, kind: more.kind ?? "CANON", claimedAs: more.isNpc ? null : name, backstory: LONG, moderationStatus: "APPROVED", approved: true, restraint: more.restraint, scaleBy: more.scaleBy === undefined ? "SHEET" : more.scaleBy, isNpc: more.isNpc, isSystemNpc: more.isSystemNpc, unranked: more.unranked,
        weaknesses: (more.weaknesses ?? []) as never, stats: { create: { ...even(total), total, rank: "Legendary", scale: more.scale ?? 10 } }, abilities: { create: (more.abilities ?? []) as never },
      },
    });
    return c.id;
  };
  const rock = { name: "Green rock", type: "ACTIVE", description: "It glows.", attribute: "COMBAT", cost: 5, cooldown: 1, damageType: "radiation", extra: null, origin: "gear", sources: ["Kryptonite"] };
  /** What a moderator sees marked as changed. */
  const changes = (c: { reviewedSheet: unknown }) => diffSheet(savedSheet(c.reviewedSheet), toSheet(c as never));
  const row = (id: string) => db.character.findUniqueOrThrow({ where: { id }, include: { stats: true } });
  const scaleOf = async (id: string) => (await row(id)).stats!.scale;
  const notes = async (who: Name) => (await db.notification.findMany({ where: { userId: people[who].id }, orderBy: { createdAt: "asc" } })).map((n) => `${n.title}|${n.body ?? ""}`);
  const did = (action: string) => db.moderationAction.findMany({ where: { action }, orderBy: { createdAt: "asc" } });
  const WHY = "He has carried the whole team on his back for a year.";

  const fight = async (small: string, big: string, begin = true) => {
    const thread = await forum.createThread(people.tim, { title: "On the roof", category: "gotham", content: LONG, characterId: small });
    const { id } = await combat.challenge(people.tim, { threadId: thread.id, attackerId: small, defenderId: big });
    if (begin) await combat.respond(people.clark, { encounterId: id, accept: true });
    return { id, threadId: thread.id };
  };
  const turn = (who: Name, id: string, me: string, them: string, action: object = { type: "strike" }, more: object = {}) =>
    combat.resolve(people[who], { encounterId: id, attackerId: me, defenderId: them, action, narration: "", ...more } as never);
  const rows = (id: string) => db.combatant.findMany({ where: { encounterId: id } });
  const setTurn = (id: string, characterId: string) => db.encounter.update({ where: { id }, data: { turnCharacterId: characterId } });

  beforeAll(async () => {
    ({ db } = await import("../db"));
    if (await db.user.count({ where: { NOT: { email: { endsWith: "@scale.example.com" } } } })) throw new Error("SCALE_TEST_DB is in use. Give this test an empty one.");
    ours = true;
    [setting, fights, combat, characters, cast, forum, moderation, queue, schemas] = await Promise.all([import("./setting"), import("./fights"), import("../combat"), import("../characters"), import("../npcs/cast"), import("../forum"), import("../moderation"), import("../moderation-queue"), import("../schemas")]);
  });
  beforeEach(async () => {
    (globalThis as unknown as { rateBuckets?: Map<string, unknown> }).rateBuckets?.clear();
    await db.moderationAction.deleteMany();
    await db.thread.deleteMany();
    await db.user.deleteMany();
    await db.board.upsert({ where: { slug: "gotham" }, update: {}, create: { slug: "gotham", name: "Gotham", about: "Rain.", art: "/art/x.webp", section: "Earth", order: 1 } });
    if ((await db.rankThreshold.count()) === 0) for (const [order, rankName, minTotal, maxTotal] of [[1, "Epic", 0, 99], [2, "Legendary", 100, 199], [3, "Mythological", 200, 299], [4, "Veteran", 300, null]] as const) await db.rankThreshold.create({ data: { order, rankName, minTotal, maxTotal, hpBonus: 0, attackBonus: 0 } as never });
    for (const name of NAMES) {
      const user = await db.user.create({ data: { email: `${name}@scale.example.com`, username: name, passwordHash: "none", role: name === "mod" ? "MODERATOR" : name === "admin" ? "ADMIN" : "USER" } });
      people[name] = { ...user, settings: {} as Viewer["settings"], needsConfirm: false } as unknown as Viewer;
    }
  });
  afterAll(async () => {
    if (!ours) return;
    await db.moderationAction.deleteMany();
    await db.thread.deleteMany();
    await db.user.deleteMany();
  });

  describe("on a sheet", () => {
    it("starts where the list has them, and a player can say otherwise up to Herald", async () => {
      const robin = await characters.createCharacter(people.tim, sheet("Tim Drake", { alias: "Robin" }));
      const big = await characters.createCharacter(people.clark, sheet("Clark Kent", { alias: "Superman", scale: 30, restraint: "LAST" }));
      const own = await characters.createCharacter(people.diana, sheet("Mara Voss", { kind: "ORIGINAL", alias: "Raven" }));
      expect([await scaleOf(robin.id), await scaleOf(big.id), await scaleOf(own.id)]).toEqual([10, 30, 10]);
      expect((await row(big.id)).restraint).toBe("LAST");
      await refused(characters.createCharacter(people.diana, sheet("Dream", { scale: 50 })), 403, /admin/);
    });
    it("shows a change to whoever reads the sheet, and needs a yes", async () => {
      const { id } = await characters.createCharacter(people.tim, sheet("Tim Drake", { alias: "Robin" }));
      await moderation.review(people.mod, { targetType: "CHARACTER", targetId: id, action: "APPROVE" });
      await characters.updateCharacter(people.tim, id, sheet("Tim Drake", { alias: "Robin", scale: 30 }));
      const waiting = (await queue.getQueue()).characters.find((c) => c.id === id)!;
      expect(changes(waiting).scaleFrom).toBe(10);
      expect(waiting.stats!.scale).toBe(30);
      expect((await row(id)).approved).toBe(false);
    });
    it("keeps what an admin gave through an ordinary edit, and refuses to change it", async () => {
      const id = await person("tim", "Dream", { scale: 50, unranked: true });
      await characters.updateCharacter(people.tim, id, sheet("Dream", { stats: even(120) }));
      expect(await scaleOf(id)).toBe(50);
      await refused(characters.updateCharacter(people.tim, id, sheet("Dream", { stats: even(120), scale: 30 })), 403, /admin/);
    });
  });

  describe("NPCs", () => {
    it("wait for a moderator above Metahuman, even for somebody trusted", async () => {
      const hero = await person("tim", "Tim Drake", { total: 300 });
      const { id: t } = await forum.createThread(people.tim, { title: "Patrol", category: "gotham", content: LONG, characterId: hero });
      await db.post.createMany({ data: Array.from({ length: 20 }, () => ({ threadId: t, authorId: people.tim.id, content: "Up on the roof.", moderationStatus: "APPROVED" as const })) });
      const small = await cast.createNpc(people.tim, npc("A Bouncer", { scale: 20 }));
      const big = await cast.createNpc(people.tim, npc("A Rogue Kryptonian", { scale: 30 }));
      expect([(await row(small.id)).moderationStatus, (await row(big.id)).moderationStatus]).toEqual(["APPROVED", "PENDING"]);
      // One in play keeps its size until somebody has decided, and everything else of the edit counts at once.
      await cast.updateNpc(people.tim, small.id, npc("A Bouncer", { scale: 27, backstory: `${LONG} And then some.` }));
      const now = await row(small.id);
      expect([now.moderationStatus, now.stats!.scale, now.scaleAsk, now.backstory.endsWith("And then some.")]).toEqual(["APPROVED", 20, 27, true]);
      expect((await queue.getQueue()).scales.map((s) => s.id)).toEqual([small.id]);
    });
    it("of the forum are for the staff to set", async () => {
      const id = await person("admin", "Starro", { isNpc: true, isSystemNpc: true });
      await setting.setScale(people.mod, id, { scale: 33, reason: null });
      expect(await scaleOf(id)).toBe(33);
      expect(await notes("admin")).toEqual([]);
      await refused(setting.setScale(people.tim, id, { scale: 10, reason: null }), 403);
    });
  });

  describe("the first time", () => {
    it("gives everybody the scale the list has for them, once, and tells them", async () => {
      const clark = await person("clark", "Clark Kent", { alias: "Superman", scaleBy: null });
      const robin = await person("tim", "Tim Drake", { alias: "Robin", scaleBy: null, restraint: "RUTHLESS" });
      const own = await person("diana", "Mara Voss", { kind: "ORIGINAL", scaleBy: null });
      const dream = await person("diana", "Dream", { alias: "Dream of the Endless", scaleBy: null, unranked: true });
      const death = await person("mod", "Death", { alias: "Death of the Endless", scaleBy: null });
      expect(await setting.fillScales()).toBe(5);
      expect(await Promise.all([clark, robin, own, dream, death].map(scaleOf))).toEqual([33, 10, 10, 50, 33]);
      expect([(await row(clark)).restraint, (await row(robin)).restraint]).toEqual(["NEVER", "RUTHLESS"]);
      // Nobody loses their place in the ranking over this.
      expect((await row(death)).unranked).toBe(false);
      expect(await notes("clark")).toHaveLength(1);
      expect((await notes("diana"))[0]).toContain("Abstract");
      expect(await setting.fillScales()).toBe(0);
      expect(await notes("clark")).toHaveLength(1);
    });
  });

  describe("asking for another one", () => {
    it("goes straight through when the list says the same", async () => {
      const id = await person("clark", "Clark Kent", { alias: "Superman" });
      expect(await setting.askScale(people.clark, id, { scale: 33, why: "" })).toEqual({ status: "SET" });
      expect(await scaleOf(id)).toBe(33);
    });
    it("waits for a moderator otherwise, who is paid, and can give something in between", async () => {
      const id = await person("tim", "Tim Drake", { alias: "Robin" });
      await refused(setting.askScale(people.tim, id, { scale: 20, why: "Because." }), 422, /Say why/);
      expect(await setting.askScale(people.tim, id, { scale: 20, why: WHY })).toEqual({ status: "ASKED" });
      const [asked] = (await queue.getQueue()).scales;
      expect(asked).toMatchObject({ id, scaleAsk: 20, scaleAskWhy: WHY, usual: { scale: 10 } });
      await refused(setting.decideScale(people.tim, id, { action: "GRANT", asked: 20, reason: null }), 403);
      await refused(setting.decideScale(people.mod, id, { action: "GRANT", asked: 30, reason: null }), 409, /got to this one first/);
      const done = await setting.decideScale(people.mod, id, { action: "GRANT", asked: 20, scale: 13, reason: "A little less than that." });
      expect([done.scale, done.coins]).toEqual([13, 5]);
      expect([await scaleOf(id), (await row(id)).scaleAsk]).toEqual([13, null]);
      expect((await notes("tim")).at(-1)).toBe("Robin is Street, high now|You asked for Metahuman, and this is what a moderator made of it. A little less than that.");
      await refused(setting.decideScale(people.mod, id, { action: "DENY", asked: 20, reason: null }), 409);
    });
    it("can be turned down, or taken back", async () => {
      const id = await person("tim", "Tim Drake", { alias: "Robin" });
      await setting.askScale(people.tim, id, { scale: 20, why: WHY });
      await setting.decideScale(people.mod, id, { action: "DENY", asked: 20, reason: "He is as human as they come." });
      expect(await scaleOf(id)).toBe(10);
      expect((await notes("tim")).at(-1)).toBe("Robin stays Street|He is as human as they come.");
      await setting.askScale(people.tim, id, { scale: 20, why: WHY });
      await setting.withdrawScale(people.tim, id);
      await refused(setting.withdrawScale(people.tim, id), 409);
      expect((await queue.getQueue()).scales).toEqual([]);
    });
    it("is only for its player, in play, and never beyond Herald", async () => {
      const id = await person("tim", "Tim Drake");
      await refused(setting.askScale(people.clark, id, { scale: 20, why: WHY }), 404);
      await refused(setting.askScale(people.tim, id, { scale: 40, why: WHY }), 403, /admin/);
      await refused(setting.askScale(people.tim, id, { scale: 10, why: WHY }), 409, /already/);
      await db.character.update({ where: { id }, data: { approved: false } });
      await refused(setting.askScale(people.tim, id, { scale: 20, why: WHY }), 409, /not in play/);
    });
    it("leaves holding back to the player", async () => {
      const id = await person("tim", "Tim Drake");
      await setting.setRestraint(people.tim, id, "NEVER");
      expect((await row(id)).restraint).toBe("NEVER");
      await refused(setting.setRestraint(people.clark, id, "RUTHLESS"), 404);
    });
  });

  describe("set by the staff", () => {
    it("takes somebody beyond Herald out of the ranking, and brings them back", async () => {
      const id = await person("clark", "Dream");
      await refused(setting.setScale(people.mod, id, { scale: 50, reason: null }), 403, /Only an admin/);
      await setting.setScale(people.admin, id, { scale: 50, reason: "One of the Endless." });
      expect((await row(id)).unranked).toBe(true);
      await refused(characters.setRanked(people.admin, id, true), 409);
      await refused(setting.setScale(people.mod, id, { scale: 20, reason: null }), 403);
      await setting.setScale(people.admin, id, { scale: 33, reason: null });
      expect((await row(id)).unranked).toBe(false);
      expect((await did("SET_SCALE")).map((a) => a.comment)).toEqual(["From Street to Abstract. One of the Endless.", "From Abstract to Herald, high"]);
      expect(await notes("clark")).toHaveLength(2);
    });
    it("is not for a moderator’s own character", async () => {
      const id = await person("mod", "Jason Todd");
      await refused(setting.setScale(people.mod, id, { scale: 30, reason: null }), 403, /yours/);
    });
    it("moves the last sheet somebody read along with it", async () => {
      const { id } = await characters.createCharacter(people.tim, sheet("Tim Drake"));
      await moderation.review(people.mod, { targetType: "CHARACTER", targetId: id, action: "APPROVE" });
      await setting.setScale(people.admin, id, { scale: 13, reason: null });
      await characters.updateCharacter(people.tim, id, sheet("Tim Drake", { backstory: `${LONG} And then some.` }));
      const waiting = (await queue.getQueue()).characters.find((c) => c.id === id)!;
      expect([changes(waiting).scaleFrom, waiting.stats!.scale]).toEqual([null, 13]);
    });
  });

  describe("the ranking", () => {
    it("has the same might in the database as everywhere else", async () => {
      const id = await person("tim", "Tim Drake");
      for (const scale of ALL_SCALES) for (const total of [60, 99, 347, 1201]) {
        const { might: stored } = await db.characterStats.update({ where: { characterId: id }, data: { scale, total } });
        expect(stored, `${total} at ${scale}`).toBe(might(total, scale));
      }
    });
    it("goes by might for everybody, and among people of one size", async () => {
      await person("tim", "Tim Drake", { total: 400, scale: 10 });
      const superman = await person("clark", "Clark Kent", { total: 110, scale: 33 });
      const jason = await person("diana", "Jason Todd", { total: 150, scale: 10 });
      await person("mod", "Dream", { total: 900, scale: 50, unranked: true });
      const all = await characters.listRoster({ ranked: true });
      expect(all.map((c) => c.name)).toEqual(["Clark Kent", "Tim Drake", "Jason Todd"]);
      expect((await characters.listRoster({ ranked: true, step: 1 })).map((c) => c.name)).toEqual(["Tim Drake", "Jason Todd"]);
      const [s, j] = [await characters.getCharacter(superman, null), await characters.getCharacter(jason, null)];
      expect([s!.place, j!.place, j!.stepPlace]).toEqual([1, 3, 2]);
    });
  });

  describe("in a fight", () => {
    const pair = async (over: object = {}, bigger: object = {}) => {
      const robin = await person("tim", "Tim Drake", { alias: "Robin", abilities: [rock], ...over });
      const clark = await person("clark", "Clark Kent", { alias: "Superman", scale: 33, restraint: "NEVER", weaknesses: [{ kind: "specific", source: "Kryptonite", why: "Always." }], ...bigger });
      return [robin, clark];
    };
    it("lets a punch do nothing, and writes down why", async () => {
      const [robin, clark] = await pair();
      const { id, threadId } = await fight(robin, clark);
      await setTurn(id, robin);
      const { log } = await turn("tim", id, robin, clark);
      expect([log.damage, log.attack!.gap!.by]).toEqual([0, 0]);
      const post = await db.post.findFirstOrThrow({ where: { threadId, kind: "COMBAT" } });
      expect((post.combatLog as unknown as CombatLog).attack!.gap).toMatchObject({ gap: 23, sizes: [10, 33] });
    });
    it("keeps what somebody spent for the whole fight, and gives it back for the next", async () => {
      const [robin, clark] = await pair();
      const { id } = await fight(robin, clark);
      await setTurn(id, robin);
      await turn("tim", id, robin, clark, { type: "strike" }, { how: { leverage: "pierce" } });
      await setTurn(id, robin);
      await turn("tim", id, robin, clark, { type: "strike" }, { how: { leverage: "brilliance" } });
      expect((await rows(id)).find((c) => c.characterId === robin)!.leverage).toBe(1);
      await setTurn(id, robin);
      await refused(turn("tim", id, robin, clark, { type: "strike" }, { how: { leverage: "brilliance" } }), null, /there is 1 left/);
      await combat.endFight(people.mod, id);
      const again = await fight(robin, clark);
      expect((await rows(again.id)).find((c) => c.characterId === robin)!.leverage).toBeNull();
    });
    it("wants writing for the Spotlight", async () => {
      const [robin, clark] = await pair();
      const { id } = await fight(robin, clark);
      await setTurn(id, robin);
      await refused(turn("tim", id, robin, clark, { type: "strike" }, { how: { leverage: "pierce", spotlight: true }, narration: "He hits him." }), 422, /at least 300/);
      const { log } = await turn("tim", id, robin, clark, { type: "strike" }, { how: { leverage: "pierce", spotlight: true }, narration: "He had planned this for a week. ".repeat(14) });
      expect(log.spent).toMatchObject({ spotlight: true, points: 2, left: 2 });
    });
    it("goes on with the sizes it began with", async () => {
      const [robin, clark] = await pair();
      const { id } = await fight(robin, clark);
      await setting.setScale(people.admin, robin, { scale: 33, reason: null });
      await setTurn(id, robin);
      expect((await turn("tim", id, robin, clark)).log.damage).toBe(0);
    });
    it("counts both as the same size when it began before there were any", async () => {
      const [robin, clark] = await pair();
      const { id } = await fight(robin, clark);
      await db.combatant.updateMany({ where: { encounterId: id }, data: { scale: null } });
      await setTurn(id, robin);
      const { log } = await turn("tim", id, robin, clark);
      expect(log.damage).toBeGreaterThan(0);
      expect(log.attack!.gap ?? null).toBeNull();
      await refused(fights.shiftFighter(people.mod, id, { characterId: clark, shift: -10, note: "Red sun" }), 409, /before there were scales/);
    });
    it("tells the staff once when somebody who never kills goes all out", async () => {
      const [robin, clark] = await pair();
      const { id } = await fight(robin, clark);
      await setTurn(id, clark);
      expect((await turn("clark", id, clark, robin)).log.attack!.gap).toMatchObject({ held: true });
      expect(await did("ALL_OUT")).toHaveLength(0);
      for (let i = 0; i < 2; i++) {
        await setTurn(id, clark);
        await turn("clark", id, clark, robin, { type: "strike" }, { how: { hold: false } });
      }
      const told = await did("ALL_OUT");
      expect(told).toHaveLength(1);
      expect(told[0]).toMatchObject({ targetId: clark, comment: "Against Robin, in “On the roof”" });
    });
    it("lets the staff move somebody for one fight, with a reason, and tells both players", async () => {
      const [robin, clark] = await pair();
      const { id } = await fight(robin, clark);
      await refused(fights.shiftFighter(people.tim, id, { characterId: clark, shift: -20, note: "Red sun" }), 403);
      await fights.shiftFighter(people.mod, id, { characterId: clark, shift: -20, note: "They fight under a red sun." });
      expect((await rows(id)).find((c) => c.characterId === clark)).toMatchObject({ scale: 33, shift: -20, shiftNote: "They fight under a red sun." });
      await setTurn(id, robin);
      expect((await turn("tim", id, robin, clark)).log.damage).toBeGreaterThan(0);
      expect((await did("SHIFT_SCALE"))[0].comment).toBe("Superman, two steps smaller: They fight under a red sun.");
      expect((await notes("tim")).some((n) => n.startsWith("Superman is two steps smaller in this fight"))).toBe(true);
      expect(await scaleOf(clark)).toBe(33);
    });
    it("puts an upset on the record", async () => {
      const [robin, clark] = await pair();
      const { id } = await fight(robin, clark);
      await db.combatant.updateMany({ where: { encounterId: id, characterId: clark }, data: { hp: 1 } });
      await setTurn(id, robin);
      const ability = await db.ability.findFirstOrThrow({ where: { characterId: robin } });
      expect((await turn("tim", id, robin, clark, { type: "ability", abilityId: ability.id })).log.winnerName).toBe("Robin");
      expect((await characters.getCharacter(robin, null))!.record).toEqual({ wins: 1, losses: 0, upsets: 1 });
      expect((await characters.getCharacter(clark, null))!.record).toMatchObject({ losses: 1, upsets: 0 });
    });
  });
});
