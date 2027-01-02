import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "../roles";
import { presenceSchema } from "./schemas";
import { placeId } from "./seed";

/**
 * Who is where, who holds what and what is going on, against a real database:
 *   ATLAS_TEST_DB=postgresql://… npx vitest run lib/atlas
 * The database needs the migrations and nothing else.
 */
const TEST_DB = process.env.ATLAS_TEST_DB;
if (TEST_DB) process.env.DATABASE_URL = TEST_DB;
const sent = vi.hoisted(() => [] as { room: string; event: string; data: { what: string } }[]);
vi.mock("../realtime", async (original) => ({ ...(await original<object>()), endSessions: () => undefined, getIO: () => ({ to: (room: string) => ({ emit: (event: string, data: { what: string }) => void sent.push({ room, event, data }) }), emit: () => undefined, in: () => ({ fetchSockets: async () => [] }) }) }));

const NAMES = ["bruce", "harley", "clark", "mod", "chief"] as const;
type Name = (typeof NAMES)[number];
const DAY = 86_400_000;
const SAID = "They have been on this roof since midnight, and the rain has not let up once.";
const at = (world: string, slug: string) => placeId("region", world, slug);
const GOTHAM = at("earth", "gotham-city");
const METROPOLIS = at("earth", "metropolis");

describe.skipIf(!TEST_DB)("The Atlas", { timeout: 20_000 }, () => {
  let db: typeof import("../db").db;
  let presence: typeof import("./presence");
  let people: typeof import("./people");
  let happening: typeof import("./happening");
  let pins: typeof import("./pins");
  let places: typeof import("./places");
  let scenes: typeof import("./scenes");
  let view: typeof import("./view");
  let past: typeof import("./past");
  let territory: typeof import("./territory");
  let shelf: typeof import("./directory");
  let forum: typeof import("../forum");
  let events: typeof import("../timeline/events");
  let moderation: typeof import("../moderation");
  const who = {} as Record<Name, Viewer>;
  const cast = {} as Record<"batman" | "robin" | "penny" | "harley" | "joker" | "superman" | "gordon", string>;
  const team = {} as Record<"knights" | "rogues", string>;
  let ours = false;

  const refused = async (work: Promise<unknown>, status: number, message?: RegExp) => {
    const error = (await work.then(() => null, (e) => e)) as { status?: number; message: string } | null;
    expect(error, "it went through").not.toBeNull();
    if (message) expect(error!.message).toMatch(message);
    expect(error!.status ?? null, error!.message).toBe(status);
  };
  const even = { strength: 20, speed: 20, intelligence: 20, durability: 20, energy: 20, combat: 20, total: 120, rank: "Legendary" };
  const person = async (owner: Name, alias: string, main: string | null = null, more: object = {}) =>
    (await db.character.create({ data: { userId: who[owner].id, name: `${alias} (name)`, alias, kind: "CANON", backstory: SAID, moderationStatus: "APPROVED", approved: true, stats: { create: even }, ...(main && { memberships: { create: { factionId: main, place: 0 } } }), ...more } })).id;
  const go = (owner: Name, c: keyof typeof cast, input: object) => presence.setPresence(who[owner], cast[c], presenceSchema.parse(input));
  const holder = async (id: string) => (await db.mapRegion.findUniqueOrThrow({ where: { id } })).controllingFaction;
  const on = async (world: string) => (await people.peopleOn(world)).map((p) => ({ name: p.name, at: p.at, mode: p.mode, stale: p.stale }));
  const going = async (world: string) => (await happening.happeningOn(world)).map((h) => `${h.kind}|${h.title}`);
  const begin = async (owner: Name, as: keyof typeof cast | null, more: object = {}) => (await forum.createThread(who[owner], { title: "The Long Night", category: as ? "gotham" : "lounge", content: SAID, characterId: as && cast[as], ...more })).id;

  beforeAll(async () => {
    ({ db } = await import("../db"));
    if (await db.user.count({ where: { NOT: { email: { endsWith: "@atlas.example.com" } } } })) throw new Error("ATLAS_TEST_DB is in use. Give this test an empty one.");
    ours = true;
    [presence, people, happening, pins, places, scenes, view, past, territory, shelf, forum, events, moderation] = await Promise.all([import("./presence"), import("./people"), import("./happening"), import("./pins"), import("./places"), import("./scenes"), import("./view"), import("./past"), import("./territory"), import("./directory"), import("../forum"), import("../timeline/events"), import("../moderation")]);
  });
  const sweep = async () => {
    await db.moderationAction.deleteMany();
    await db.timelineEvent.deleteMany();
    await db.thread.deleteMany();
    await db.mapIncident.deleteMany();
    await db.mapPin.deleteMany({ where: { isCanon: false } });
    await db.mapRegion.deleteMany({ where: { isCanon: false } });
    await db.user.deleteMany();
    await db.faction.deleteMany();
    await db.mapRegion.updateMany({ data: { controllingFaction: null, controlLocked: false } });
    await db.mapRegion.updateMany({ where: { slug: { not: "themyscira" } }, data: { isHidden: false } });
    shelf?.forgetDirectory();
  };
  beforeEach(async () => {
    (globalThis as unknown as { rateBuckets?: Map<string, unknown> }).rateBuckets?.clear();
    await sweep();
    for (const [slug, name, inCharacter, locationRegionId] of [["gotham", "Gotham", true, GOTHAM], ["lounge", "Lounge", false, null]] as const)
      await db.board.upsert({ where: { slug }, update: { locationRegionId }, create: { slug, name, about: "Rain.", art: "/art/x.webp", section: "Earth", inCharacter, order: 1, locationRegionId } });
    if ((await db.rankThreshold.count()) === 0) await db.rankThreshold.create({ data: { order: 1, rankName: "Legendary", minTotal: 0, maxTotal: null, hpBonus: 0, attackBonus: 0 } as never });
    for (const name of NAMES) who[name] = { ...(await db.user.create({ data: { email: `${name}@atlas.example.com`, username: name, passwordHash: "none", role: name === "mod" ? "MODERATOR" : name === "chief" ? "ADMIN" : "USER" } })), settings: {}, needsConfirm: false } as never;
    for (const [key, slug, name] of [["knights", "gotham-knights", "Gotham Knights"], ["rogues", "rogues", "The Rogues"]] as const) team[key] = (await db.faction.create({ data: { slug, name, color: "#4f86ff", about: "A team.", motto: "Together." } })).id;
    cast.batman = await person("bruce", "Batman", team.knights);
    cast.robin = await person("bruce", "Robin", team.knights);
    cast.penny = await person("bruce", "Alfred", team.knights, { isNpc: true });
    cast.harley = await person("harley", "Harley Quinn", team.rogues);
    cast.joker = await person("harley", "Joker", team.rogues);
    cast.superman = await person("clark", "Superman");
    cast.gordon = await person("mod", "Gordon", null, { isNpc: true, isSystemNpc: true });
    sent.length = 0;
  });
  afterAll(async () => {
    if (ours) await sweep();
  });

  describe("Where somebody is", () => {
    it("is off the grid until their player says otherwise", async () => {
      expect((await presence.myPeople(who.bruce.id)).map((p) => [p.name, p.mode, p.where.place])).toEqual([["Batman", "UNKNOWN", null], ["Robin", "UNKNOWN", null], ["Alfred", "UNKNOWN", null]]);
      expect(await on("earth")).toEqual([]);
      expect((await view.personCard(cast.batman))!.where.mode).toBe("UNKNOWN");
    });
    it("is a home, a place, a journey or nowhere", async () => {
      const home = await go("bruce", "batman", { homeRegionId: at("gotham", "the-narrows"), mode: "HOME" });
      expect(home).toMatchObject({ mode: "HOME", regionId: at("gotham", "the-narrows"), where: { place: "The Narrows, Gotham City" } });
      expect(await go("bruce", "batman", { mode: "CURRENT", regionId: METROPOLIS })).toMatchObject({ mode: "CURRENT", regionId: METROPOLIS, homeRegionId: at("gotham", "the-narrows"), where: { place: "Metropolis" } });
      expect(await go("bruce", "batman", { mode: "IN_TRANSIT", toRegionId: GOTHAM })).toMatchObject({ mode: "IN_TRANSIT", regionId: METROPOLIS, toRegionId: GOTHAM, where: { place: "Metropolis", to: "Gotham City" } });
      // Saying only that they are somewhere now means that they have arrived.
      expect(await go("bruce", "batman", { mode: "CURRENT" })).toMatchObject({ mode: "CURRENT", regionId: GOTHAM, toRegionId: null });
      expect(await presence.returnHome(who.bruce, cast.batman)).toMatchObject({ mode: "HOME", regionId: at("gotham", "the-narrows") });
      expect(await go("bruce", "batman", { mode: "UNKNOWN" })).toMatchObject({ mode: "UNKNOWN", regionId: null, homeRegionId: at("gotham", "the-narrows") });
    });
    it("can be an address, which says which place it is in by itself", async () => {
      const pin = placeId("pin", "gotham", "crime-alley");
      const row = await db.mapPin.findUniqueOrThrow({ where: { id: pin } });
      expect(await go("bruce", "batman", { mode: "CURRENT", pinId: pin })).toMatchObject({ regionId: row.regionId, pinId: pin });
      await refused(go("bruce", "batman", { regionId: METROPOLIS, pinId: pin }), 422, /somewhere else/);
    });
    it("is refused when it makes no sense", async () => {
      await refused(go("bruce", "batman", { mode: "HOME" }), 422, /home for them first/);
      await refused(go("bruce", "batman", { mode: "CURRENT" }), 422, /where they are/);
      await go("bruce", "batman", { regionId: GOTHAM });
      await refused(go("bruce", "batman", { mode: "IN_TRANSIT" }), 422, /where they are going/);
      await refused(go("bruce", "batman", { mode: "IN_TRANSIT", toRegionId: GOTHAM }), 422, /there already/);
      await refused(go("bruce", "batman", { regionId: placeId("region", "earth", "nowhere") }), 422, /place from the list/);
      expect(presenceSchema.safeParse({}).success).toBe(false);
      expect(presenceSchema.safeParse({ mode: "FLYING" }).success).toBe(false);
    });
    it("is for their player to say, and for the staff where they have to", async () => {
      await refused(go("harley", "batman", { regionId: GOTHAM }), 403, /Only their player/);
      await refused(go("bruce", "gordon", { regionId: GOTHAM }), 403, /Only the staff/);
      await go("bruce", "penny", { regionId: GOTHAM });
      await go("mod", "gordon", { regionId: GOTHAM });
      await go("mod", "batman", { regionId: METROPOLIS });
      expect(await db.moderationAction.findMany({ where: { action: "ATLAS_MOVE" }, orderBy: { createdAt: "asc" }, select: { targetId: true, comment: true } })).toEqual([{ targetId: cast.gordon, comment: "Gotham City" }, { targetId: cast.batman, comment: "Metropolis" }]);
      await db.character.update({ where: { id: cast.robin }, data: { approved: false, moderationStatus: "PENDING" } });
      await refused(go("bruce", "robin", { regionId: GOTHAM }), 409, /not in play yet/);
    });
    it("goes stale after seven days, and writing in a scene there brings it back", async () => {
      await go("bruce", "batman", { regionId: GOTHAM });
      const old = new Date(Date.now() - 8 * DAY);
      await db.characterPresence.update({ where: { characterId: cast.batman }, data: { movedAt: old } });
      expect(await on("earth")).toEqual([{ name: "Batman", at: GOTHAM, mode: "CURRENT", stale: true }]);
      await begin("bruce", "batman", { locationRegionId: METROPOLIS });
      expect((await on("earth"))[0].stale).toBe(true);
      await begin("bruce", "batman");
      expect((await on("earth"))[0].stale).toBe(false);
      await go("bruce", "robin", { homeRegionId: GOTHAM, mode: "HOME" });
      await db.characterPresence.update({ where: { characterId: cast.robin }, data: { movedAt: old } });
      expect((await on("earth")).find((p) => p.name === "Robin")!.stale).toBe(false);
    });
    it("is never changed by writing somewhere else", async () => {
      await go("bruce", "batman", { regionId: GOTHAM });
      await begin("bruce", "batman", { locationRegionId: METROPOLIS });
      expect((await on("earth"))[0].at).toBe(GOTHAM);
    });
    it("is asked about only when they are somewhere else, and until their player has heard enough", async () => {
      const ask = async (place: string | null) => Object.keys(await presence.elsewhere([cast.batman, cast.robin], place));
      await go("bruce", "batman", { regionId: at("gotham", "the-narrows") });
      expect(await ask(GOTHAM)).toEqual([cast.robin]);
      expect(await ask(METROPOLIS)).toEqual([cast.batman, cast.robin]);
      expect(await ask(null)).toEqual([]);
      await go("bruce", "robin", { offersMove: false });
      expect(await ask(METROPOLIS)).toEqual([cast.batman]);
      expect((await db.characterPresence.findUniqueOrThrow({ where: { characterId: cast.robin } })).mode).toBe("UNKNOWN");
    });
    it("goes with them when they are deleted", async () => {
      await go("bruce", "batman", { regionId: GOTHAM });
      await db.character.delete({ where: { id: cast.batman } });
      expect(await db.characterPresence.count()).toBe(0);
    });
    it("tells everybody who is looking", async () => {
      await go("bruce", "batman", { regionId: GOTHAM });
      await vi.waitFor(() => expect(sent.filter((s) => s.event === "atlas").map((s) => `${s.room}:${s.data.what}`)).toContain("atlas:people"), 4000);
    });
  });

  describe("The maps inside one another", () => {
    it("show somebody in The Narrows in Gotham City, and the other way round only as somewhere", async () => {
      await go("bruce", "batman", { regionId: at("gotham", "the-narrows") });
      await go("harley", "harley", { regionId: GOTHAM });
      await go("clark", "superman", { regionId: METROPOLIS });
      expect((await on("earth")).map((p) => [p.name, p.at]).sort()).toEqual([["Batman", GOTHAM], ["Harley Quinn", GOTHAM], ["Superman", METROPOLIS]]);
      expect((await on("gotham")).map((p) => [p.name, p.at]).sort()).toEqual([["Batman", at("gotham", "the-narrows")], ["Harley Quinn", null]]);
      expect(await on("oa")).toEqual([]);
    });
    it("show a journey on both ends, and the way out over the edge", async () => {
      await go("bruce", "batman", { regionId: at("gotham", "the-narrows") });
      await go("bruce", "batman", { mode: "IN_TRANSIT", toRegionId: METROPOLIS });
      const [world] = await people.peopleOn("earth");
      expect(world).toMatchObject({ mode: "IN_TRANSIT", at: GOTHAM, to: METROPOLIS, edge: null });
      const [city] = await people.peopleOn("gotham");
      expect(city).toMatchObject({ at: at("gotham", "the-narrows"), toPlace: "Metropolis" });
      expect(city.to).toBeUndefined();
      const { width, height } = (await shelf.directory()).world.get("gotham")!;
      expect(city.edge![0] === 0 || city.edge![0] === width || city.edge![1] === 0 || city.edge![1] === height).toBe(true);
      expect((await people.peopleOn("metropolis"))[0]).toMatchObject({ name: "Batman", to: null });
    });
    it("know the way back up", async () => {
      const dir = await shelf.directory();
      expect(view.worldView(dir, "gotham", null)!.parent).toEqual({ key: "earth", name: "Earth" });
      expect(view.worldView(dir, "earth", null)!.places.find((p) => p.id === GOTHAM)!.opens).toEqual({ key: "gotham", name: "Gotham City" });
      expect(view.worldView(dir, "krypton", null)).toBeNull();
      expect(shelf.placeName(dir, GOTHAM)).toBe("Gotham City");
      expect(shelf.placeName(dir, at("gotham", "the-narrows"), "The Iceberg Lounge")).toBe("The Iceberg Lounge, The Narrows, Gotham City");
    });
  });

  describe("Who holds a place", () => {
    const narrows = at("gotham", "the-narrows");
    it("follows from who is there, in the city as well", async () => {
      for (const c of ["batman", "robin", "penny"] as const) await go("bruce", c, { regionId: narrows });
      expect([await holder(narrows), await holder(GOTHAM)]).toEqual(["gotham-knights", "gotham-knights"]);
      await go("harley", "harley", { regionId: GOTHAM });
      await go("harley", "joker", { regionId: GOTHAM });
      // Three against two is still half as many again.
      expect([await holder(narrows), await holder(GOTHAM)]).toEqual(["gotham-knights", "gotham-knights"]);
      await go("bruce", "penny", { regionId: METROPOLIS });
      expect([await holder(narrows), await holder(GOTHAM), await holder(METROPOLIS)]).toEqual(["gotham-knights", "DISPUTED", "gotham-knights"]);
    });
    it("is nobody’s when everybody leaves, and whoever travels holds nothing", async () => {
      await go("bruce", "batman", { regionId: GOTHAM });
      expect(await holder(GOTHAM)).toBe("gotham-knights");
      await go("bruce", "batman", { mode: "IN_TRANSIT", toRegionId: METROPOLIS });
      expect([await holder(GOTHAM), await holder(METROPOLIS)]).toEqual([null, null]);
    });
    it("counts a home, and people without a team as one of their own", async () => {
      await go("clark", "superman", { homeRegionId: METROPOLIS, mode: "HOME" });
      expect(await holder(METROPOLIS)).toBe("INDEPENDENT");
    });
    it("stays as a moderator settled it, until they let go of it", async () => {
      await places.editPlace(who.mod, GOTHAM, { controllingFaction: "rogues" });
      for (const c of ["batman", "robin"] as const) await go("bruce", c, { regionId: GOTHAM });
      expect(await holder(GOTHAM)).toBe("rogues");
      expect((await people.controlOn("earth"))[GOTHAM]).toBe("rogues");
      await places.editPlace(who.mod, GOTHAM, { controlLocked: false });
      expect(await holder(GOTHAM)).toBe("gotham-knights");
      await refused(places.editPlace(who.bruce, GOTHAM, { controllingFaction: "gotham-knights" }), 403);
      await refused(places.editPlace(who.mod, GOTHAM, { controllingFaction: "court-of-owls" }), 422, /team from the list/);
    });
    it("follows somebody out of the story, and into another team", async () => {
      await go("bruce", "batman", { regionId: GOTHAM });
      await go("harley", "harley", { regionId: METROPOLIS });
      await db.character.update({ where: { id: cast.batman }, data: { droppedAt: new Date(), approved: false } });
      await db.factionMember.deleteMany({ where: { characterId: cast.harley } });
      expect(await territory.recount()).toBe(2);
      expect([await holder(GOTHAM), await holder(METROPOLIS)]).toEqual([null, "INDEPENDENT"]);
      expect(await on("earth")).toHaveLength(1);
      expect(await territory.recount()).toBe(0);
    });
    it("comes out the same when several people move at once", async () => {
      await Promise.all([go("bruce", "batman", { regionId: GOTHAM }), go("bruce", "robin", { regionId: GOTHAM }), go("harley", "harley", { regionId: GOTHAM }), go("harley", "joker", { regionId: METROPOLIS }), go("clark", "superman", { regionId: METROPOLIS })]);
      expect([await holder(GOTHAM), await holder(METROPOLIS)]).toEqual(["gotham-knights", "DISPUTED"]);
    });
  });

  describe("What is going on", () => {
    it("is every scene with a place, once, for as long as it goes on", async () => {
      const id = await begin("bruce", "batman");
      expect(await db.thread.findUniqueOrThrow({ where: { id }, select: { locationRegionId: true } })).toEqual({ locationRegionId: GOTHAM });
      await forum.createPost(who.harley, { threadId: id, content: SAID, characterId: cast.harley });
      expect(await going("earth")).toEqual(["THREAD|The Long Night"]);
      expect(await going("gotham")).toEqual(["THREAD|The Long Night"]);
      expect((await happening.happeningOn("gotham"))[0].at).toBeNull();
      // Somewhere else, nowhere, and back.
      await scenes.placeScene(who.bruce, id, at("metropolis", "the-daily-planet").length ? METROPOLIS : null, null);
      expect([await going("gotham"), (await happening.happeningOn("earth"))[0].at]).toEqual([[], METROPOLIS]);
      await scenes.placeScene(who.bruce, id, null, null);
      expect(await going("earth")).toEqual([]);
      await scenes.placeScene(who.bruce, id, GOTHAM, null);
      await db.thread.update({ where: { id }, data: { locked: true } });
      expect(await going("earth")).toEqual([]);
      await db.thread.update({ where: { id }, data: { locked: false, lastPostAt: new Date(Date.now() - 15 * DAY) } });
      expect(await going("earth")).toEqual([]);
    });
    it("keeps a scene where its board is, unless whoever starts it says otherwise", async () => {
      const place = async (id: string) => (await db.thread.findUniqueOrThrow({ where: { id } })).locationRegionId;
      expect(await place(await begin("bruce", "batman", { locationRegionId: null }))).toBeNull();
      expect(await place(await begin("bruce", "batman", { locationRegionId: METROPOLIS }))).toBe(METROPOLIS);
      expect(await place(await begin("bruce", null))).toBeNull();
      await refused(begin("bruce", "batman", { locationRegionId: placeId("region", "earth", "nowhere") }), 422);
      const id = await begin("bruce", "batman");
      await refused(scenes.placeScene(who.harley, id, METROPOLIS, null), 403);
      await scenes.placeScene(who.mod, id, METROPOLIS, null);
      expect(await db.moderationAction.findFirst({ where: { action: "THREAD_PLACE" }, select: { comment: true } })).toEqual({ comment: "Metropolis" });
    });
    it("turns red while there is a fight", async () => {
      const id = await begin("bruce", "batman");
      const fight = await db.encounter.create({ data: { threadId: id, kind: "BOSS", status: "ACTIVE" } });
      expect(await going("earth")).toEqual(["BOSS|The Long Night"]);
      await db.encounter.update({ where: { id: fight.id }, data: { status: "ENDED" } });
      expect(await going("earth")).toEqual(["THREAD|The Long Night"]);
    });
    it("is an event of the Time Stream for a week, unless its scene is there already", async () => {
      const era = await db.timelineEra.findFirstOrThrow({ where: { protected: true } });
      const make = (more: object) => events.addEvent(who.mod, { title: "The Bridge Falls", description: "It took one minute and eleven seconds.", eraId: era.id, reference: "end", direction: "after", characterIds: [], ...more } as never);
      const { id } = await make({ locationRegionId: GOTHAM });
      expect(await going("earth")).toEqual(["EVENT|The Bridge Falls"]);
      await db.timelineEvent.update({ where: { id }, data: { createdAt: new Date(Date.now() - 8 * DAY) } });
      expect(await going("earth")).toEqual([]);
      const thread = await begin("bruce", "batman", { locationRegionId: METROPOLIS });
      const told = await make({ threadId: thread });
      expect((await db.timelineEvent.findUniqueOrThrow({ where: { id: told.id } })).locationRegionId).toBe(METROPOLIS);
      expect(await going("earth")).toEqual(["THREAD|The Long Night"]);
      await refused(make({ locationRegionId: placeId("region", "earth", "nowhere") }), 422);
    });
    it("is also what a moderator puts up, until it is over", async () => {
      const put = (more: object) => places.addIncident(who.mod, { regionId: GOTHAM, title: "Curfew", about: "Be home by nine.", kind: "CUSTOM", color: null, threadId: null, days: 3, ...more } as never);
      const { id } = await put({});
      await put({ title: "The sky is open", kind: "CRISIS", days: null });
      expect(await going("earth")).toEqual(["CRISIS|The sky is open", "CUSTOM|Curfew"]);
      await db.mapIncident.update({ where: { id }, data: { expiresAt: new Date(Date.now() - 1000) } });
      expect(await going("earth")).toEqual(["CRISIS|The sky is open"]);
      // What is over is still there for a while, and then tidied away.
      expect(await db.mapIncident.count()).toBe(2);
      await territory.sweepAtlas(new Date(Date.now() + 31 * DAY));
      expect(await db.mapIncident.count()).toBe(1);
      await refused(places.addIncident(who.bruce, { regionId: GOTHAM, title: "Party", about: "", kind: "CUSTOM", days: 1 } as never), 403);
      await places.endIncident(who.mod, (await db.mapIncident.findFirstOrThrow()).id);
      expect(await going("earth")).toEqual([]);
    });
  });

  describe("Addresses", () => {
    const shack = { name: "Waylon’s Shack", about: "It smells of river.", x: 900, y: 700, icon: "warehouse", color: null } as never;
    it("wait for a moderator at first, and only their owner sees them until then", async () => {
      const pin = await pins.addPin(who.bruce, "gotham", shack);
      expect(pin.status).toBe("PENDING");
      const gotham = placeId("world", "gotham");
      const sees = async (v: Viewer | null) => (await pins.pinsOn(gotham, v)).some((p) => p.id === pin.id);
      expect([await sees(null), await sees(who.harley), await sees(who.bruce)]).toEqual([false, false, true]);
      expect((await pins.pinQueue(10)).map((p) => p.name)).toEqual(["Waylon’s Shack"]);
      expect((await moderation.pendingCounts()).pins).toBe(1);
      const { updatedAt } = await db.mapPin.findUniqueOrThrow({ where: { id: pin.id } });
      await refused(moderation.review(who.mod, { targetType: "MAP_PIN", targetId: pin.id, action: "APPROVE", seen: new Date(0) }), 409);
      await moderation.review(who.mod, { targetType: "MAP_PIN", targetId: pin.id, action: "APPROVE", seen: updatedAt });
      expect(await sees(null)).toBe(true);
      expect((await db.notification.findFirstOrThrow({ where: { userId: who.bruce.id, type: "MODERATION" } })).title).toMatch(/^Approved: the address “Waylon’s Shack”/);
      await refused(moderation.review(who.mod, { targetType: "MAP_PIN", targetId: pin.id, action: "APPROVE", seen: updatedAt }), 409);
    });
    it("go back with a word about why, and come again when they are changed", async () => {
      const pin = await pins.addPin(who.bruce, "gotham", shack);
      const { updatedAt } = await db.mapPin.findUniqueOrThrow({ where: { id: pin.id } });
      await moderation.review(who.mod, { targetType: "MAP_PIN", targetId: pin.id, action: "DENY", comment: "Croc lives in the sewers.", seen: updatedAt });
      const note = await db.notification.findFirstOrThrow({ where: { userId: who.bruce.id, type: "MODERATION" } });
      expect([note.title, note.body]).toEqual(["Needs changes: the address “Waylon’s Shack”", "Croc lives in the sewers."]);
      expect((await pins.pinsOn(placeId("world", "gotham"), who.bruce)).find((p) => p.id === pin.id)).toMatchObject({ status: "DENIED", comment: "Croc lives in the sewers." });
      expect(await pins.editPin(who.bruce, pin.id, { name: "Waylon’s Pipe" })).toMatchObject({ status: "PENDING", comment: null });
      await refused(pins.editPin(who.harley, pin.id, { name: "Ha!" }), 403);
      await pins.deletePin(who.bruce, pin.id);
      expect(await db.mapPin.count({ where: { isCanon: false } })).toBe(0);
    });
    it("go straight up for the staff and for whoever has written enough", async () => {
      expect((await pins.addPin(who.mod, "gotham", shack)).status).toBe("APPROVED");
      const thread = await begin("bruce", "batman");
      await db.post.createMany({ data: Array.from({ length: 19 }, () => ({ threadId: thread, authorId: who.bruce.id, content: SAID, moderationStatus: "APPROVED" as const })) });
      const pin = await pins.addPin(who.bruce, "gotham", shack);
      expect(pin.status).toBe("APPROVED");
      // One that is turned down starts the count again.
      await db.user.update({ where: { id: who.bruce.id }, data: { pinDeniedAt: new Date() } });
      expect((await pins.addPin(who.bruce, "gotham", shack)).status).toBe("PENDING");
      expect((await pins.editPin(who.bruce, pin.id, { color: "#ff0000" })).status).toBe("APPROVED");
      expect((await pins.editPin(who.bruce, pin.id, { about: "Something else." })).status).toBe("PENDING");
    });
    it("stay on the map and in reason", async () => {
      await refused(pins.addPin(who.bruce, "gotham", { ...(shack as object), x: 99_999 } as never), 422, /off the map/);
      await refused(pins.addPin(who.bruce, "krypton", shack), 404);
      await refused(pins.addPin(who.bruce, "gotham", { ...(shack as object), icon: "manor" } as never), 422);
      for (let i = 0; i < 5; i++) await pins.addPin(who.bruce, "gotham", shack);
      await refused(pins.addPin(who.bruce, "gotham", shack), 409, /waiting for a moderator/);
      await refused(pins.deletePin(who.bruce, placeId("pin", "gotham", "crime-alley")), 403, /places everybody knows/);
    });
    it("of boosters are read first", async () => {
      await pins.addPin(who.bruce, "gotham", shack);
      await db.user.update({ where: { id: who.harley.id }, data: { boosterTier: 2 } });
      await pins.addPin(who.harley, "gotham", { ...(shack as object), name: "Harley’s Roof" } as never);
      expect((await pins.pinQueue(10)).map((p) => p.name)).toEqual(["Harley’s Roof", "Waylon’s Shack"]);
    });
  });

  describe("Another year", () => {
    it("is told by the Time Stream, and says so when nothing was written", async () => {
      const eras = await db.timelineEra.findMany({ orderBy: { order: "asc" } });
      const era = eras.find((e) => e.startYear <= 10 && 10 <= e.endYear)!;
      const empty = await past.pastOn("earth", 10);
      expect(empty).toMatchObject({ year: 10, people: [], happening: [], era: { name: era.name } });
      await events.addFixedPoint(who.mod, { title: "The First Signal", description: "A light over the city, for the first time.", eraId: era.id, reference: "end", direction: "after", characterIds: [cast.batman, cast.robin], locationRegionId: at("gotham", "the-narrows") } as never);
      // Where he is today has nothing to do with it.
      await go("bruce", "batman", { regionId: METROPOLIS });
      const then = await past.pastOn("earth", 10);
      expect(then.people.map((p) => [p.name, p.at]).sort()).toEqual([["Batman", GOTHAM], ["Robin", GOTHAM]]);
      expect(then.happening.map((h) => h.title)).toEqual(["The First Signal"]);
      expect(then.control[GOTHAM]).toBe("gotham-knights");
      const city = await past.pastOn("gotham", 10);
      expect(city.people[0].at).toBe(at("gotham", "the-narrows"));
      expect((await past.pastOn("metropolis", 10)).people).toEqual([]);
      expect((await past.yearsOf()).last).toBe(Math.max(...eras.map((e) => e.endYear)));
    });
  });

  describe("The moderators’ side", () => {
    it("adds a place, changes it, hides it and takes it away again", async () => {
      const circle = { cx: 900, cy: 900, r: 60 };
      await refused(places.addPlace(who.bruce, "gotham", { name: "Old Mill", about: "", geometry: circle, color: "#886644", kind: "PLACE", isHidden: false }), 403);
      const { id, slug } = await places.addPlace(who.mod, "gotham", { name: "Old Mill", about: "", geometry: circle, color: "#886644", kind: "PLACE", isHidden: false });
      expect(slug).toBe("old-mill");
      expect((await places.addPlace(who.mod, "gotham", { name: "Old Mill", about: "", geometry: circle, color: "#886644", kind: "PLACE", isHidden: false })).slug).toBe("old-mill-2");
      await go("bruce", "batman", { regionId: id });
      expect((await on("gotham"))[0].at).toBe(id);
      await places.editPlace(who.mod, id, { geometry: { x: 100, y: 100, w: 80, h: 60 }, name: "The Mill" });
      expect(await db.mapRegion.findUniqueOrThrow({ where: { id } })).toMatchObject({ shapeType: "RECT", name: "The Mill" });
      await places.editPlace(who.mod, id, { isHidden: true });
      expect(await on("gotham")).toEqual([]);
      const dir = await shelf.directory();
      expect([view.worldView(dir, "gotham", null)!.places.some((p) => p.id === id), view.worldView(dir, "gotham", who.mod)!.places.some((p) => p.id === id)]).toEqual([false, true]);
      expect([await view.placeDetail(id, null), (await view.placeDetail(id, who.mod))!.place.hidden]).toEqual([null, true]);
      await places.deletePlace(who.mod, id);
      expect(await db.characterPresence.findUniqueOrThrow({ where: { characterId: cast.batman } })).toMatchObject({ mode: "UNKNOWN", regionId: null });
      await refused(places.deletePlace(who.mod, GOTHAM), 409, /whole world behind/);
      await refused(places.deletePlace(who.mod, at("gotham", "the-narrows")), 403, /Only an admin/);
    });
    it("can hide a door without closing the world behind it", async () => {
      await places.editPlace(who.mod, GOTHAM, { isHidden: true });
      await go("bruce", "batman", { regionId: at("gotham", "the-narrows") });
      expect([await on("earth"), (await on("gotham")).length]).toEqual([[], 1]);
    });
  });

  it("puts a place’s page together from everything else", async () => {
    await go("bruce", "batman", { regionId: at("gotham", "the-narrows") });
    await go("clark", "superman", { regionId: METROPOLIS });
    await go("clark", "superman", { mode: "IN_TRANSIT", toRegionId: GOTHAM });
    const going = await begin("bruce", "batman");
    const closed = await begin("bruce", "robin", { title: "Last Winter" });
    await db.thread.update({ where: { id: closed }, data: { locked: true } });
    const page = (await view.placePage("earth", "gotham-city", null))!;
    expect(page.people.map((p) => [p.name, p.inside])).toEqual([["Batman", "The Narrows"]]);
    expect(page.coming.map((p) => p.name)).toEqual(["Superman"]);
    expect(page.happening.map((h) => h.id)).toEqual([going]);
    expect(page.threads.map((t) => t.title)).toEqual(["Last Winter"]);
    expect(page.teams).toMatchObject([{ slug: "gotham-knights", count: 1 }]);
    expect(page.place).toMatchObject({ control: "gotham-knights", opens: { key: "gotham" } });
    expect(page.parts.length).toBeGreaterThan(5);
    expect(await view.placePage("earth", "krypton", null)).toBeNull();
    const card = (await view.personCard(cast.batman))!;
    expect(card).toMatchObject({ name: "Batman", player: "bruce", team: { slug: "gotham-knights" }, where: { place: "The Narrows, Gotham City" } });
    expect(card.scenes.map((s) => s.title)).toEqual(["The Long Night"]);
    expect((await view.teamOnTheMap("gotham-knights")).map((p) => p.name)).toEqual(["Gotham City", "The Narrows, Gotham City"]);
  });
});
