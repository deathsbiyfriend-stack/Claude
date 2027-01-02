import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "../roles";
import type { Me } from "./accounts";
import type { PhoneEvent } from "./view";

/**
 * The rules of the phone against a real database, so it only runs when it is given one it may fill:
 *   PHONE_TEST_DB=postgresql://… npx vitest run lib/phone
 * The database needs the migrations and nothing else.
 */
const TEST_DB = process.env.PHONE_TEST_DB;
if (TEST_DB) process.env.DATABASE_URL = TEST_DB;

/** Stands in for the live connection, and writes down who was told what. */
const told: { room: string; event: string; data: PhoneEvent }[] = [];
const io = { to: (room: string) => ({ emit: (event: string, data: PhoneEvent) => void told.push({ room, event, data }) }), in: () => ({ disconnectSockets: () => undefined, socketsLeave: () => undefined }), sockets: { adapter: { rooms: new Map() } } };
vi.mock("../realtime", async (original) => ({ ...(await original<object>()), getIO: () => io, endSessions: () => undefined }));

const NAMES = ["dick", "kory", "vic", "gar", "rachel", "wally", "mod", "admin"] as const;
type Name = (typeof NAMES)[number];

describe.skipIf(!TEST_DB)("the phone", { timeout: 20_000 }, () => {
  let db: typeof import("../db").db;
  let accounts: typeof import("./accounts");
  let pulse: typeof import("./pulse");
  let statuses: typeof import("./statuses");
  let chats: typeof import("./chats");
  let groups: typeof import("./groups");
  let notes: typeof import("./notes");
  let reports: typeof import("./reports");
  let desk: typeof import("./desk");
  let news: typeof import("./newsroom");
  let videos: typeof import("./videos");
  let clips: typeof import("../clips");
  let state: typeof import("./state");
  let office: typeof import("./admin");
  let home: typeof import("./home");
  let review: typeof import("../moderation").review;
  let claims: typeof import("../claims");
  const people = {} as Record<Name, Viewer>;
  const phones = {} as Record<Name, Me>;
  let ours = false;

  const refused = async (work: Promise<unknown>, status: number, message?: RegExp) => {
    const error = (await work.then(() => null, (e) => e)) as { status?: number; message: string } | null;
    expect(error, "it went through").not.toBeNull();
    expect(error!.status, error!.message).toBe(status);
    if (message) expect(error!.message).toMatch(message);
  };
  const post = (me: Me, content: string, more: object = {}) => pulse.createPost(me, pulse.postSchema.parse({ content, ...more }));
  const say = (me: Me, threadId: string, content: string, more: object = {}) => chats.sendMessage(me, threadId, chats.messageSchema.parse({ content, ...more }));
  const notesOf = async (me: Me) => (await notes.listNotes(me, null)).notes;
  const texts = async (me: Me, threadId: string) => (await chats.listMessages(me, threadId, null)).messages.map((m) => m.text);
  const inFeed = async (me: Me, id: string) => (await pulse.feed(me, "everyone", null)).posts.some((p) => p.id === id);
  const heard = (type: PhoneEvent["type"]) => told.filter((t) => t.event === "phone" && t.data.type === type).flatMap((t) => t.data.for).sort();
  const picture = async (me: Me, file = `/api/files/${randomUUID()}.webp`, slot = "PHOTO") => (await db.pulseImage.create({ data: { accountId: me.id, slot, file, width: 800, height: 600, blur: "data:," } })).id;
  const hero = async (viewer: Viewer, name: string, alias: string | null = null) => {
    const c = await db.character.create({ data: { userId: viewer.id, name, alias, backstory: "Long.", moderationStatus: "PENDING", approved: false, stats: { create: {} } } });
    await review(people.admin, { targetType: "CHARACTER", targetId: c.id, action: "APPROVE" });
    return c.id;
  };
  const phoneOf = async (viewer: Viewer, characterId: string): Promise<Me> => {
    const a = await db.phoneAccount.findUniqueOrThrow({ where: { characterId } });
    return { id: a.id, userId: viewer.id, viewer, handle: a.handle, name: a.displayName, characterId };
  };
  const friends = async (a: Me, b: Me) => {
    await pulse.follow(a, b.handle, true);
    await pulse.follow(b, a.handle, true);
  };
  const group = async (owner: Me, ...others: Me[]) => (await groups.createGroup(owner, { participantHandles: others.map((o) => o.handle) })).id;

  beforeAll(async () => {
    ({ db } = await import("../db"));
    if (await db.user.count({ where: { NOT: { email: { endsWith: "@phone.example.com" } } } })) throw new Error("PHONE_TEST_DB is in use. Give this test an empty one.");
    ours = true;
    [accounts, pulse, statuses, chats, groups, notes, reports, desk, news, state, claims, office, home, videos, clips] = await Promise.all([import("./accounts"), import("./pulse"), import("./statuses"), import("./chats"), import("./groups"), import("./notes"), import("./reports"), import("./desk"), import("./newsroom"), import("./state"), import("../claims"), import("./admin"), import("./home"), import("./videos"), import("../clips")]);
    ({ review } = await import("../moderation"));
    await db.user.deleteMany();
    await db.pulsePost.deleteMany({ where: { NOT: { newsKey: { startsWith: "welcome:" } } } });
    for (const name of NAMES) {
      const user = await db.user.create({ data: { email: `${name}@phone.example.com`, username: name, passwordHash: "none", role: name === "mod" ? "MODERATOR" : name === "admin" ? "ADMIN" : "USER" } });
      people[name] = { ...user, settings: {} as Viewer["settings"], needsConfirm: false } as unknown as Viewer;
    }
    const called: Record<Name, string> = { dick: "Nightwing", kory: "Starfire", vic: "Cyborg", gar: "Beast Boy", rachel: "Raven", wally: "The Flash", mod: "Oracle", admin: "Batman" };
    for (const name of NAMES) phones[name] = await phoneOf(people[name], await hero(people[name], `${called[name]} himself`, called[name]));
  });
  beforeEach(() => {
    // The limits on how fast somebody can write are not what this is about.
    (globalThis as unknown as { rateBuckets: Map<string, unknown> }).rateBuckets.clear();
    told.length = 0;
  });
  afterAll(async () => {
    if (!ours) return;
    await db.user.deleteMany();
    await db.pulsePost.deleteMany({ where: { NOT: { newsKey: { startsWith: "welcome:" } } } });
    await state.savePhoneSwitches({ readFirst: false, newsroom: true });
    await db.$disconnect();
  });

  describe("accounts", () => {
    it("comes with three news desks, their posts and the reserved handles", async () => {
      expect(await db.phoneAccount.findMany({ where: { characterId: null }, orderBy: { handle: "asc" }, select: { handle: true, isVerified: true, posts: { where: { newsKey: { startsWith: "welcome" } }, select: { moderationStatus: true } } } })).toEqual(["dailyplanet", "gothamgazette", "wgbsofficial"].map((handle) => ({ handle, isVerified: true, posts: [{ moderationStatus: "APPROVED" }] })));
      expect((await db.reservedHandle.findMany({ orderBy: { handleNorm: "asc" } })).map((r) => r.handleNorm)).toEqual(["admin", "dailyplanet", "gothamgazette", "pulse", "support", "wgbsofficial"]);
      expect(await db.shopItem.count({ where: { cosmeticType: "PHONE" } })).toBeGreaterThanOrEqual(7);
    });
    it("gives a character a phone the moment they are approved, with the first handle that is free", async () => {
      expect(phones.dick).toMatchObject({ handle: "nightwing", name: "Nightwing" });
      const second = await phoneOf(people.kory, await hero(people.kory, "Somebody else", "Nightwing"));
      expect(second.handle).toBe("nightwing_2");
      expect(await db.pulseFollow.count({ where: { followerId: second.id, following: { characterId: null } } })).toBe(3);
      expect((await accounts.minePhones(people.kory)).map((a) => a.handle).sort()).toEqual(["nightwing_2", "starfire"]);
      expect((await phoneOf(people.vic, await hero(people.vic, "Admin"))).handle).toBe("admin_2");
    });
    it("shows somebody without a character nothing, and gives a missing phone out on the spot", async () => {
      const late = await db.character.create({ data: { userId: people.gar.id, name: "Late", backstory: "x", approved: true, moderationStatus: "APPROVED", claimedAs: "Late" } });
      const opened = await accounts.openPhone(people.gar);
      expect(opened.accounts.map((a) => a.name)).toContain("Late");
      expect(opened.activeId).not.toBeNull();
      await db.character.delete({ where: { id: late.id } });
      const guest = await db.user.create({ data: { email: "nobody@phone.example.com", username: "nobody", passwordHash: "none" } });
      expect(await accounts.openPhone({ ...people.gar, id: guest.id })).toMatchObject({ accounts: [], activeId: null });
      await db.user.delete({ where: { id: guest.id } });
    });
    it("lets a handle be changed once, and never to one that is reserved or taken", async () => {
      const me = phones.rachel;
      expect(await accounts.checkHandle("DailyPlanet")).toMatchObject({ available: false, reserved: true });
      expect(await accounts.checkHandle("nightwing")).toMatchObject({ available: false, heldBy: { handle: "nightwing", displayName: "Nightwing" } });
      await refused(accounts.changeAccount(me, { handle: "support" }), 409, /reserved/);
      await refused(accounts.changeAccount(me, { handle: "@Nightwing" }), 409, /belongs to Nightwing/);
      await refused(accounts.changeAccount(me, { handle: "explore" }), 422);
      expect(await accounts.changeAccount(me, { handle: "@Raven.Roth" })).toMatchObject({ handle: "raven.roth", handleChanged: true });
      await refused(accounts.changeAccount(me, { handle: "raven" }), 409, /only be changed once/);
      phones.rachel = { ...me, handle: "raven.roth" };
    });
    it("only wears what is theirs", async () => {
      const me = phones.dick;
      await refused(accounts.changeAccount(me, { skinKey: "gotham" }), 403);
      const item = await db.shopItem.findUniqueOrThrow({ where: { sku: "phone-gotham" } });
      await db.inventory.create({ data: { userId: me.userId, itemId: item.id, quantity: 1 } });
      expect(await accounts.changeAccount(me, { skinKey: "gotham" })).toMatchObject({ skin: "gotham" });
      await refused(accounts.changeAccount(me, { skinKey: "guardian" }), 403, /boosters/);
      const guardian = { ...me, viewer: { ...me.viewer, boosterTier: 3 } as Viewer };
      expect(await accounts.changeAccount(guardian, { skinKey: "guardian" })).toMatchObject({ skin: "guardian" });
      expect((await accounts.minePhones(people.dick)).find((a) => a.id === me.id)!.skin).toBe("borderless");
    });
    it("switches a phone off when the character leaves, and on again when they return", async () => {
      const id = await hero(people.wally, "Kid Flash");
      const kid = await phoneOf(people.wally, id);
      const g = await group(kid, phones.dick, phones.kory);
      const chat = (await chats.openChat(phones.dick, kid.handle)).id;
      await claims.rejectCharacter(people.admin, id, "Not yet.");
      expect(await db.phoneAccount.findUniqueOrThrow({ where: { id: kid.id } })).toMatchObject({ handleNorm: null, closedAt: expect.any(Date) });
      expect((await chats.readChat(phones.dick, g)).owner).toBe(phones.dick.id);
      await refused(say(phones.dick, chat, "Hello?"), 403, /not in service/);
      expect((await accounts.minePhones(people.wally)).map((a) => a.id)).not.toContain(kid.id);
      const other = await phoneOf(people.gar, await hero(people.gar, "Kid Flash"));
      expect(other.handle).toBe("kidflash");
      await db.character.update({ where: { id }, data: { moderationStatus: "PENDING" } });
      await review(people.admin, { targetType: "CHARACTER", targetId: id, action: "APPROVE" });
      expect(await db.phoneAccount.findUniqueOrThrow({ where: { id: kid.id } })).toMatchObject({ handle: "kidflash_2", closedAt: null });
      expect(await accounts.settlePhones()).toBe(0);
    });
    it("goes with a character who is deleted", async () => {
      const c = await db.character.create({ data: { userId: people.gar.id, name: "Passing by", backstory: "x", approved: true, moderationStatus: "APPROVED", claimedAs: "Passing by" } });
      await accounts.settlePhone(c.id);
      const phone = await db.phoneAccount.findUniqueOrThrow({ where: { characterId: c.id } });
      await accounts.pickUp(people.gar, phone.id);
      await db.character.delete({ where: { id: c.id } });
      expect(await db.phoneAccount.count({ where: { id: phone.id } })).toBe(0);
      expect((await db.user.findUniqueOrThrow({ where: { id: people.gar.id } })).activePhoneId).toBeNull();
      await refused(accounts.pickUp(people.gar, phones.dick.id), 404);
    });
  });

  describe("Pulse", () => {
    it("puts a post up at once, and tells whoever is named", async () => {
      const p = await post(phones.dick, "Rooftop tonight, @Starfire? #Titans");
      expect(p).toMatchObject({ status: "APPROVED", mine: true, likes: 0 });
      expect(await inFeed(phones.vic, p.id)).toBe(true);
      expect((await notesOf(phones.kory))[0]).toMatchObject({ type: "MENTION", actor: { handle: "nightwing" }, href: `/phone/pulse/${p.id}` });
      expect(told.some((t) => t.event === "pulse:new")).toBe(true);
    });
    it("waits for a moderator only when an admin wants that, and never for people they trust", async () => {
      await state.savePhoneSwitches({ readFirst: true });
      const waiting = await post(phones.kory, "First words @cyborg");
      expect(waiting.status).toBe("PENDING");
      expect([await inFeed(phones.kory, waiting.id), await inFeed(phones.vic, waiting.id)]).toEqual([true, false]);
      expect((await desk.phoneQueue(people.mod)).posts.map((p) => p.id)).toContain(waiting.id);
      expect((await notesOf(phones.vic)).filter((n) => n.type === "MENTION" && n.actor?.handle === "starfire")).toHaveLength(0);
      await desk.reviewPulse(people.mod, { what: "post", id: waiting.id, action: "APPROVE", comment: "" });
      expect(await inFeed(phones.vic, waiting.id)).toBe(true);
      expect((await notesOf(phones.kory))[0]).toMatchObject({ type: "POST_APPROVED" });
      expect((await notesOf(phones.vic))[0]).toMatchObject({ type: "MENTION" });

      const thread = await db.thread.create({ data: { title: "Long story", category: "gotham", authorId: people.vic.id } });
      await db.post.createMany({ data: Array.from({ length: pulse.TRUSTED_POSTS }, (_, i) => ({ threadId: thread.id, authorId: people.vic.id, content: "x", moderationStatus: "APPROVED" as const, isOpening: i === 0 })) });
      const trusted = await post(phones.vic, "Trusted");
      expect(trusted.status).toBe("APPROVED");
      expect((await pulse.addComment(phones.vic, waiting.id, { content: "Me too" })).status).toBe("APPROVED");
      expect((await pulse.addComment(phones.gar, waiting.id, { content: "And me" })).status).toBe("PENDING");
      expect((await statuses.addStatus(phones.gar, pulse.statusSchema.parse({ content: "Hello" }))).status).toBe("PENDING");
      await refused(desk.reviewPulse(people.mod, { what: "post", id: trusted.id, action: "DENY", comment: "" }), 422);
      await desk.reviewPulse(people.mod, { what: "post", id: trusted.id, action: "DENY", comment: "Not in a post, please." });
      expect((await notesOf(phones.vic))[0]).toMatchObject({ type: "POST_DENIED", text: "Not in a post, please." });
      expect(await inFeed(phones.gar, trusted.id)).toBe(false);
      expect((await post(phones.vic, "Again")).status).toBe("PENDING");
      expect((await post(phones.mod, "Staff")).status).toBe("APPROVED");
      await state.savePhoneSwitches({ readFirst: false });
      await db.thread.delete({ where: { id: thread.id } });
    });
    it("keeps moderators off their own posts, and moderators off an admin's", async () => {
      const [own, admins] = [await post(phones.mod, "Mine"), await post(phones.admin, "I am vengeance.")];
      await refused(desk.reviewPulse(people.mod, { what: "post", id: own.id, action: "DENY", comment: "Because." }), 403);
      await refused(desk.reviewPulse(people.mod, { what: "post", id: admins.id, action: "DENY", comment: "Because." }), 403);
      await refused(desk.reviewPulse(people.dick, { what: "post", id: own.id, action: "DENY", comment: "Because." }), 403);
    });
    it("counts a like once, and takes it back", async () => {
      const p = await post(phones.dick, "Like this");
      expect(await pulse.likePost(phones.gar, p.id)).toEqual({ liked: true, likes: 1 });
      expect(await pulse.likePost(phones.gar, p.id, true)).toEqual({ liked: true, likes: 1 });
      expect((await notesOf(phones.dick)).filter((n) => n.type === "LIKE" && n.href.endsWith(p.id))).toHaveLength(1);
      expect(await pulse.likePost(phones.gar, p.id)).toEqual({ liked: false, likes: 0 });
      expect((await notesOf(phones.dick)).filter((n) => n.type === "LIKE" && n.href.endsWith(p.id))).toHaveLength(0);
      const c = await pulse.addComment(phones.gar, p.id, { content: "Dude." });
      expect((await notesOf(phones.dick))[0]).toMatchObject({ type: "COMMENT", text: "Dude.", actor: { handle: "beastboy" } });
      await refused(pulse.deleteComment(phones.kory, c.id), 404);
      await pulse.deleteComment(phones.dick, c.id);
      expect((await pulse.listComments(phones.gar, p.id, null)).comments).toHaveLength(0);
    });
    it("runs polls: one vote each, numbers after voting, closed when the time is up", async () => {
      expect(() => pulse.postSchema.parse({ content: "x", poll: { options: ["One"], days: 1 } })).toThrow();
      expect(() => pulse.postSchema.parse({ content: "x", poll: { options: ["One", "Two"], days: 8 } })).toThrow();
      expect(() => pulse.postSchema.parse({ content: "x", images: [{ id: randomUUID() }], poll: { options: ["One", "Two"], days: 1 } })).toThrow();
      const p = await post(phones.dick, "Pizza?", { poll: { options: ["Yes", "Obviously", "Vegan"], days: 1 } });
      const seen = (await pulse.readPost(phones.gar, p.id)).poll!;
      expect(seen.options.map((o) => o.votes)).toEqual([null, null, null]);
      const both = await Promise.allSettled([pulse.vote(phones.gar, seen.id, seen.options[2].id), pulse.vote(phones.gar, seen.id, seen.options[0].id)]);
      expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect((await pulse.readPost(phones.gar, p.id)).poll).toMatchObject({ total: 1, closed: false });
      await refused(pulse.vote(phones.gar, seen.id, seen.options[1].id), 409, /already voted/);
      await db.pulsePoll.update({ where: { id: seen.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
      await refused(pulse.vote(phones.vic, seen.id, seen.options[1].id), 409, /closed/);
      const over = (await pulse.readPost(phones.vic, p.id)).poll!;
      expect(over.closed).toBe(true);
      expect(over.options.reduce((n, o) => n + o.votes!, 0)).toBe(1);
    });
    it("shows friends what is for friends, and nobody else", async () => {
      const p = await post(phones.dick, "Just us", { visibility: "FRIENDS" });
      expect(await inFeed(phones.kory, p.id)).toBe(false);
      expect(await pulse.follow(phones.kory, "nightwing")).toEqual({ following: true, mutual: false });
      expect((await notesOf(phones.dick))[0]).toMatchObject({ type: "FOLLOW", actor: { handle: "starfire" }, href: "/phone/pulse/starfire" });
      expect(await inFeed(phones.kory, p.id)).toBe(false);
      await refused(pulse.likePost(phones.kory, p.id), 404);
      expect(await pulse.follow(phones.dick, "starfire")).toEqual({ following: true, mutual: true });
      expect(await inFeed(phones.kory, p.id)).toBe(true);
      expect(await pulse.profile(phones.kory, "nightwing")).toMatchObject({ following: true, followsMe: true, mine: false, counts: { mutuals: 1 } });
      expect((await pulse.circle(phones.vic, "nightwing", "mutuals")).map((f) => f.handle)).toEqual(["starfire"]);
      expect((await pulse.latestPosts(50)).map((x) => x.id)).not.toContain(p.id);
      await refused(pulse.follow(phones.dick, "nightwing"), 422);
    });
    it("finds people, words and tags", async () => {
      const p = await post(phones.dick, "The #Blüdhaven harbour smells of 100% fish");
      expect((await pulse.search(phones.gar, "harbour smells")).posts.map((x) => x.id)).toEqual([p.id]);
      expect((await pulse.search(phones.gar, "100%")).posts.map((x) => x.id)).toEqual([p.id]);
      expect((await pulse.search(phones.gar, "@nightw")).people.map((f) => f.face.handle)).toContain("nightwing");
      expect(await pulse.search(phones.gar, "#blüd")).toMatchObject({ people: [], tags: [{ tag: "blüdhaven", posts: 1 }] });
      await pulse.likePost(phones.vic, p.id, true);
      const found = await pulse.explore(phones.gar);
      expect(found.posts.map((x) => x.id)).toContain(p.id);
      expect(found.people.length).toBeLessThanOrEqual(10);
      expect(found.people.every((x) => x.face.id !== phones.gar.id)).toBe(true);
      expect(await pulse.heartbeat()).toHaveLength(24);
    });
    it("comes in pages without missing or repeating anything", async () => {
      for (let i = 0; i < 20; i++) await db.pulsePost.create({ data: { authorId: phones.gar.id, content: `Page ${i}`, createdAt: new Date(Date.now() - i * 1000) } });
      const ids: string[] = [];
      let before: string | null = null;
      for (let page = 0; page < 5; page++) {
        const { posts, more }: Awaited<ReturnType<typeof pulse.feed>> = await pulse.feed(phones.gar, "everyone", before);
        ids.push(...posts.map((p) => p.id));
        before = ids.at(-1)!;
        if (!more) break;
      }
      expect(new Set(ids).size).toBe(ids.length);
      expect((await pulse.profileTab(phones.vic, "beastboy", "posts", null)).more).toBe(true);
      await db.pulsePost.deleteMany({ where: { content: { startsWith: "Page " } } });
    });
    it("uses a picture once, and only one of your own", async () => {
      const [id, theirs] = [await picture(phones.dick), await picture(phones.kory)];
      await refused(post(phones.dick, "Not mine", { images: [{ id: theirs }] }), 422);
      const p = await post(phones.dick, "", { images: [{ id, focalX: 0.2, focalY: 0.9, alt: "A roof" }] });
      expect(p.images[0]).toMatchObject({ focalX: 0.2, focalY: 0.9, alt: "A roof" });
      await refused(post(phones.dick, "Twice", { images: [{ id }] }), 422);
      expect((await pulse.photos(phones.dick, null)).photos.map((x) => x.id)).toEqual([id]);
      await refused(pulse.deletePost(phones.kory, p.id), 404);
      await pulse.deletePost(phones.dick, p.id);
      expect(await db.pulseImage.count({ where: { id } })).toBe(0);
    });
    const film = async (name: string, type = "video/mp4") => new File([new Uint8Array(await readFile(`lib/phone/fixtures/${name}`))], name, { type });
    it("keeps a clip without where it was filmed, sends it in pieces, and takes it away with the post", async () => {
      expect((await readFile("lib/phone/fixtures/walk.mov")).includes("+51.5007")).toBe(true);
      const { video, id, ...cover } = await videos.saveClip(phones.dick, await film("walk.mov", "video/quicktime"), null);
      expect(video).toMatchObject({ seconds: 2, youtube: null, src: expect.stringMatching(/\.mp4$/) });
      expect(cover).toMatchObject({ width: 96, height: 128 });
      const name = video!.src!.split("/").pop()!;
      const all = await clips.sendClip(new Request("http://localhost/"), name);
      const bytes = Buffer.from(await all.arrayBuffer());
      expect([all.status, all.headers.get("content-type"), Number(all.headers.get("content-length"))]).toEqual([200, "video/mp4", bytes.length]);
      for (const trace of ["+51.5007", "Home video"]) expect(bytes.includes(trace)).toBe(false);
      const part = await clips.sendClip(new Request("http://localhost/", { headers: { range: "bytes=100-199" } }), name);
      expect([part.status, part.headers.get("content-range")]).toEqual([206, `bytes 100-199/${bytes.length}`]);
      expect(Buffer.from(await part.arrayBuffer()).equals(bytes.subarray(100, 200))).toBe(true);
      expect((await clips.sendClip(new Request("http://localhost/", { headers: { range: `bytes=${bytes.length}-` } }), name)).status).toBe(416);

      await refused(post(phones.dick, "Both", { images: [{ id }, { id: await picture(phones.dick) }] }), 422, /not both/);
      const p = await post(phones.dick, "Watch this", { images: [{ id, alt: "A test card" }] });
      await refused(pulse.addComment(phones.dick, p.id, pulse.commentSchema.parse({ content: "", image: { id: (await videos.saveClip(phones.dick, await film("wave.webm", "video/webm"), null)).id } })), 422, /posts and stories/);
      expect(p.images).toMatchObject([{ alt: "A test card", video: { seconds: 2 } }]);
      await pulse.deletePost(phones.dick, p.id);
      expect(await db.upload.count({ where: { name } })).toBe(0);
      expect((await clips.sendClip(new Request("http://localhost/"), name)).status).toBe(404);
    });
    it("refuses what no phone can play, what is too long, and what is no video", async () => {
      await refused(videos.saveClip(phones.dick, await film("new-iphone.mov"), null), 415, /Chrome or Safari/);
      await refused(videos.saveClip(phones.dick, await film("long.mp4"), null), 422, /60 seconds/);
      await refused(videos.saveClip(phones.dick, new File(["hello"], "a.mp4"), null), 415);
      await refused(videos.saveYouTube(phones.dick, "https://example.com/watch?v=abc"), 422);
    });
    it("keeps the cover of a video on YouTube, and lets it into a post but not into a story", async () => {
      vi.stubGlobal("fetch", async (url: string) => (String(url).includes("oembed") ? Response.json({ title: "A trailer" }) : new Response(null, { status: 404 })));
      const v = await videos.saveYouTube(phones.dick, "https://youtu.be/dQw4w9WgXcQ?t=43").finally(() => vi.unstubAllGlobals());
      expect(v).toMatchObject({ alt: "A trailer", width: 1080, video: { youtube: "dQw4w9WgXcQ:43", src: null, seconds: null } });
      await refused(statuses.addStatus(phones.dick, pulse.statusSchema.parse({ content: "", image: { id: v.id } })), 422, /from your phone/);
      const p = await post(phones.dick, "", { images: [{ id: v.id }] });
      await reports.reportPulse(phones.kory, "post", p.id, "I do not like it.");
      const item = (await desk.phoneQueue(people.mod)).reports.at(-1)!;
      expect(item.snapshot).toMatchObject({ images: [v.src, expect.stringMatching(/youtube\.com\/watch\?v=dQw4w9WgXcQ/)] });
      await reports.closeReport(people.mod, item.id, { action: "DISMISS", comment: "", days: null });
    });
    it("answers comments one level deep, tells whoever is answered, and leaves a gap where one was", async () => {
      const say = (me: Me, content: string, answers?: string) => pulse.addComment(me, p.id, pulse.commentSchema.parse({ content, answers }));
      const p = await post(phones.dick, "Ask me anything");
      const first = await say(phones.kory, "Anything?");
      const answer = await say(phones.dick, "Almost.", first.id);
      const deep = await say(phones.gar, "Is it me, @starfire?", answer.id);
      expect([answer.parentId, deep.parentId, answer.answers, deep.answers?.handle]).toEqual([first.id, first.id, null, "nightwing"]);
      const about = async (me: Me) => (await notesOf(me)).filter((n) => n.href.endsWith(p.id)).map((n) => n.type);
      expect(await about(phones.kory)).toEqual(["MENTION", "REPLY"]);
      // Once, although it is under a post of theirs as well.
      expect(await about(phones.dick)).toEqual(["REPLY", "COMMENT"]);
      for (let i = 0; i < 3; i++) await say(phones.vic, `Plus ${i}`, first.id);
      const [top] = (await pulse.listComments(phones.rachel, p.id, null)).comments;
      expect([top.replies.map((r) => r.text), top.more]).toEqual([["Almost.", "Is it me, @starfire?"], 3]);
      expect((await pulse.listReplies(phones.rachel, first.id, top.replies[1].id)).replies.map((r) => r.text)).toEqual(["Plus 0", "Plus 1", "Plus 2"]);
      expect((await pulse.readPost(phones.rachel, p.id)).comments).toBe(6);

      await refused(pulse.deleteComment(phones.gar, first.id), 404);
      await pulse.deleteComment(phones.kory, first.id);
      const [gap] = (await pulse.listComments(phones.rachel, p.id, null)).comments;
      expect(gap).toMatchObject({ gone: true, text: "", author: { handle: "" }, mine: false, more: 3 });
      expect((await pulse.readPost(phones.rachel, p.id)).comments).toBe(5);
      await refused(say(phones.rachel, "Who was that?", first.id), 404);
      for (const r of await db.pulseComment.findMany({ where: { parentId: first.id } })) await pulse.deleteComment(phones.dick, r.id);
      expect(await db.pulseComment.count({ where: { postId: p.id } })).toBe(0);
    });
    it("takes the answers down with a comment that a moderator takes down", async () => {
      const p = await post(phones.dick, "Be nice");
      const rude = await pulse.addComment(phones.gar, p.id, { content: "No", image: null });
      await pulse.addComment(phones.vic, p.id, { content: "Ha", image: null, answers: rude.id });
      await reports.reportPulse(phones.kory, "comment", rude.id, "He is not nice.");
      const item = (await desk.phoneQueue(people.mod)).reports.at(-1)!;
      await reports.closeReport(people.mod, item.id, { action: "REMOVE", comment: "Be nice.", days: null });
      expect((await pulse.listComments(phones.kory, p.id, null)).comments).toHaveLength(0);
      expect((await pulse.readPost(phones.kory, p.id)).comments).toBe(0);
    });
    it("keeps two players apart once one of them blocks the other", async () => {
      await friends(phones.wally, phones.rachel);
      const p = await post(phones.wally, "Catch me");
      const chat = (await chats.openChat(phones.rachel, "theflash")).id;
      await pulse.block(phones.wally, phones.rachel.handle, true);
      expect(await db.pulseFollow.count({ where: { followerId: phones.rachel.id, followingId: phones.wally.id } })).toBe(0);
      expect(await inFeed(phones.rachel, p.id)).toBe(false);
      await refused(pulse.follow(phones.rachel, "theflash", true), 403);
      await refused(pulse.profile(phones.rachel, "theflash"), 404);
      await refused(say(phones.rachel, chat, "Hey"), 403, /not taking messages/);
      await refused(say(phones.wally, chat, "Hey"), 403, /You blocked/);
      await refused(groups.createGroup(phones.rachel, { participantHandles: ["theflash", "nightwing"] }), 422);
      expect((await pulse.contacts(phones.rachel, "")).map((f) => f.handle)).not.toContain("theflash");
      expect((await pulse.profile(phones.wally, phones.rachel.handle)).blocked).toBe(true);
      await pulse.block(phones.wally, phones.rachel.handle, false);
      await say(phones.rachel, chat, "Hey");
    });
    it("gives a story a colour and a lettering, and nothing else", async () => {
      const s = await statuses.addStatus(phones.dick, pulse.statusSchema.parse({ content: "Blue", ground: "#1d4ed8", font: "marker" }));
      expect(s).toMatchObject({ ground: "#1d4ed8", font: "marker" });
      for (const bad of [{ ground: "red" }, { ground: "url(x)" }, { font: "comic" }]) expect(pulse.statusSchema.safeParse({ content: "Blue", ...bad }).success).toBe(false);
      await statuses.deleteStatus(phones.dick, s.id);
    });
    it("sends an answer to a story as a message, which shows the story for as long as it is up", async () => {
      const s = await statuses.addStatus(phones.dick, pulse.statusSchema.parse({ content: "Rooftops", ground: "gotham" }));
      await refused(statuses.answerStatus(phones.dick, s.id, { content: "Me" }), 422);
      const { threadId, message } = await statuses.answerStatus(phones.kory, s.id, { content: "❤️" });
      expect(threadId).toBe((await chats.openChat(phones.kory, "nightwing")).id);
      expect(message).toMatchObject({ text: "❤️", story: { now: { id: s.id, text: "Rooftops", ground: "gotham" } } });
      expect((await notesOf(phones.dick))[0]).toMatchObject({ type: "DM", story: true });
      await say(phones.kory, threadId, "And hello");
      expect((await notesOf(phones.dick))[0]).toMatchObject({ type: "DM", story: false });
      const shown = async () => (await chats.listMessages(phones.dick, threadId, null)).messages.find((m) => m.id === message.id)!.story;
      await db.pulseStatus.update({ where: { id: s.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
      expect(await shown()).toEqual({ now: null });
      await refused(statuses.answerStatus(phones.kory, s.id, { content: "Late" }), 404);
      await statuses.deleteStatus(phones.dick, s.id);
      expect(await shown()).toEqual({ now: null });
    });
    it("lets go of the clip of a story a day after the story, and keeps the rest", async () => {
      const clip = await videos.saveClip(phones.dick, await film("wave.webm", "video/webm"), null);
      const s = await statuses.addStatus(phones.dick, pulse.statusSchema.parse({ content: "", image: { id: clip.id } }));
      const name = s.image!.video!.src!.split("/").pop()!;
      await reports.reportPulse(phones.kory, "status", s.id, "Too bright.");
      const item = (await desk.phoneQueue(people.mod)).reports.at(-1)!;
      expect(item.snapshot).toMatchObject({ what: "status", images: [s.image!.src, s.image!.video!.src] });
      const sweep = (days: number) => statuses.sweepStatuses(new Date(Date.now() + days * 24 * 60 * 60_000));
      await sweep(3);
      // Somebody still has to look at it.
      expect(await db.upload.count({ where: { name } })).toBe(1);
      await reports.closeReport(people.mod, item.id, { action: "DISMISS", comment: "", days: null });
      expect(await db.upload.count({ where: { name } })).toBe(0);
      expect(await db.pulseStatus.count({ where: { id: s.id } })).toBe(1);
      await sweep(40);
      expect(await db.pulseImage.count({ where: { id: clip.id } })).toBe(0);
    });
    it("shows a story for a day, counts who looked, and keeps the row", async () => {
      const s = await statuses.addStatus(phones.dick, pulse.statusSchema.parse({ content: "On patrol" }));
      const mine = (await statuses.statusStrip(phones.kory)).find((r) => r.face.handle === "nightwing")!;
      expect(mine.statuses[0]).toMatchObject({ id: s.id, seen: false, seenBy: null });
      await Promise.all([statuses.viewStatus(phones.kory, s.id), statuses.viewStatus(phones.kory, s.id)]);
      await statuses.likeStatus(phones.kory, s.id, true);
      expect((await statuses.statusStrip(phones.dick))[0]).toMatchObject({ mine: true, statuses: [{ seenBy: [{ face: { handle: "starfire" }, liked: true }] }] });
      expect((await notesOf(phones.dick))[0]).toMatchObject({ type: "STATUS_LIKE" });
      await db.pulseStatus.update({ where: { id: s.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
      expect((await statuses.statusStrip(phones.kory)).flatMap((r) => r.statuses)).toHaveLength(0);
      await refused(statuses.viewStatus(phones.kory, s.id), 404);
      await statuses.sweepStatuses();
      expect(await db.pulseStatus.count({ where: { id: s.id } })).toBe(1);
      await statuses.sweepStatuses(new Date(Date.now() + 31 * 24 * 60 * 60_000));
      expect(await db.pulseStatus.count({ where: { id: s.id } })).toBe(0);
    });
  });

  describe("chats between two", () => {
    it("there is one, whoever starts it and however often", async () => {
      const [a, b] = await Promise.all([chats.openChat(phones.dick, "beastboy"), chats.openChat(phones.gar, "nightwing")]);
      expect(a.id).toBe(b.id);
      expect((await chats.openChat(phones.gar, "@NightWing")).id).toBe(a.id);
      expect(await db.phoneDMThreadParticipant.count({ where: { threadId: a.id } })).toBe(2);
      await refused(chats.readChat(phones.kory, a.id), 403);
      await refused(chats.listMessages(phones.admin, a.id, null), 403);
      await refused(groups.removeMember(phones.dick, a.id, phones.dick.id), 400);
    });
    it("rings once, says when it was read, and tells only the two of them", async () => {
      const { id } = await chats.openChat(phones.dick, "beastboy");
      await say(phones.dick, id, "Movie night?");
      await say(phones.dick, id, "Bring tofu.");
      expect(heard("dm:message")).toEqual([phones.dick.id, phones.dick.id, phones.gar.id, phones.gar.id].sort());
      expect((await notesOf(phones.gar)).filter((n) => n.type === "DM" && !n.read)).toHaveLength(1);
      expect(await db.notification.count({ where: { userId: people.gar.id, type: "PHONE", readAt: null, href: { contains: id } } })).toBe(1);
      expect((await db.notification.findFirstOrThrow({ where: { userId: people.gar.id, type: "PHONE", href: { contains: id } } })).body).not.toMatch(/Movie|tofu/);
      expect((await chats.listChats(phones.gar)).find((c) => c.id === id)).toMatchObject({ title: "Nightwing", unread: 2, last: { text: "Bring tofu.", mine: false } });
      expect((await accounts.unreadOf([phones.gar.id])).get(phones.gar.id)!.messages).toBeGreaterThanOrEqual(2);
      await chats.markRead(phones.gar, id);
      expect(heard("dm:read")).toEqual([phones.dick.id, phones.gar.id].sort());
      const read = (await chats.readChat(phones.dick, id)).members.find((m) => m.id === phones.gar.id)!.readAt!;
      expect(read > (await chats.listMessages(phones.dick, id, null)).messages.at(-1)!.at).toBe(true);
      expect((await chats.listChats(phones.gar)).find((c) => c.id === id)!.unread).toBe(0);
      expect((await chats.listChats(phones.dick, "tofu")).map((c) => c.id)).toEqual([id]);
      expect((await chats.listChats(phones.dick, "beast")).map((c) => c.id)).toEqual([id]);
    });
    it("lets only the writer change a message, and keeps every version", async () => {
      const { id } = await chats.openChat(phones.dick, "beastboy");
      const m = await say(phones.dick, id, "One");
      await refused(chats.editMessage(phones.gar, m.id, "Mine now"), 403);
      expect(await chats.editMessage(phones.dick, m.id, "Two")).toMatchObject({ text: "Two", edits: 1, at: m.at });
      expect(await chats.editMessage(phones.dick, m.id, "Three")).toMatchObject({ text: "Three", edits: 2 });
      expect(heard("dm:edit")).toHaveLength(4);
      const history = await chats.messageHistory(people.dick, phones.dick, m.id);
      expect([history.now.text, ...history.before.map((b) => b.text)]).toEqual(["Three", "Two", "One"]);
      await refused(chats.messageHistory(people.gar, phones.gar, m.id), 403);
      await refused(chats.messageHistory(people.mod, phones.mod, m.id), 403);
      await reports.reportMessage(phones.gar, m.id, "This is not okay.");
      expect((await chats.messageHistory(people.mod, null, m.id)).before).toHaveLength(2);
      await db.phoneReport.deleteMany();
    });
    it("deletes for everybody, without a trace on the phone and without losing it", async () => {
      const { id } = await chats.openChat(phones.dick, "beastboy");
      const file = await picture(phones.dick);
      const m = await say(phones.dick, id, "Secret", { image: { id: file } });
      await refused(chats.deleteMessage(phones.gar, m.id), 403);
      expect(await chats.deleteMessage(phones.dick, m.id)).toMatchObject({ deleted: true, text: "", image: null });
      expect(heard("dm:delete")).toEqual([phones.dick.id, phones.gar.id].sort());
      expect(JSON.stringify(await chats.listMessages(phones.gar, id, null))).not.toContain("Secret");
      expect(await db.phoneMessage.findUniqueOrThrow({ where: { id: m.id }, include: { image: true } })).toMatchObject({ content: "Secret", image: { id: file } });
      expect((await chats.listChats(phones.gar)).find((c) => c.id === id)!.last!.text).toBe("Message deleted");
      await refused(chats.editMessage(phones.dick, m.id, "Back"), 409);
      await refused(chats.react(phones.gar, m.id, "👍"), 409);
    });
    it("lets people answer with one reaction each", async () => {
      const { id } = await chats.openChat(phones.dick, "beastboy");
      const m = await say(phones.dick, id, "Dinner is served");
      await chats.react(phones.gar, m.id, "❤️");
      expect((await chats.react(phones.gar, m.id, "😂")).reactions).toEqual([{ emoji: "😂", by: [phones.gar.id] }]);
      expect((await chats.react(phones.gar, m.id, null)).reactions).toEqual([]);
      await refused(chats.react(phones.kory, m.id, "👍"), 403);
    });
    it("tells the other one that somebody is typing, and nobody else", async () => {
      const { id } = await chats.openChat(phones.dick, "beastboy");
      await chats.sayTyping(phones.dick, id);
      expect(heard("dm:typing")).toEqual([phones.gar.id]);
      await refused(chats.sayTyping(phones.kory, id), 403);
    });
    it("stays quiet when it is muted", async () => {
      const { id } = await chats.openChat(phones.dick, "beastboy");
      await chats.markRead(phones.gar, id);
      await chats.muteChat(phones.gar, id, true);
      await say(phones.dick, id, "Psst");
      expect((await notesOf(phones.gar)).filter((n) => n.type === "DM" && !n.read)).toHaveLength(0);
      await chats.muteChat(phones.gar, id, false);
    });
  });

  describe("groups", () => {
    it("need three people and hold fifteen", async () => {
      await refused(groups.createGroup(phones.dick, { participantHandles: ["starfire"] }), 400, /at least three/);
      await refused(groups.createGroup(phones.dick, { participantHandles: ["starfire", "@Starfire", "nightwing"] }), 400);
      const extras = await Promise.all(Array.from({ length: 13 }, async (_, i) => (await db.phoneAccount.create({ data: { character: { create: { userId: people.wally.id, name: `Extra ${i}`, backstory: "x", approved: true, moderationStatus: "APPROVED", claimedAs: `Extra ${i}` } }, handle: `extra${i}`, handleNorm: `extra${i}`, displayName: `Extra ${i}` } })).handle));
      await refused(groups.createGroup(phones.dick, { participantHandles: [...extras, "starfire", "cyborg"] }), 400, /at most 15/);
      const { id } = await groups.createGroup(phones.dick, { participantHandles: [...extras, "starfire"] });
      expect((await chats.readChat(phones.kory, id)).members).toHaveLength(15);
      await refused(groups.addMembers(phones.kory, id, ["cyborg"]), 400, /at most 15/);
      await refused(groups.addMembers(phones.kory, id, ["nobody_here"]), 422);
      await db.phoneDMThread.delete({ where: { id } });
      await db.character.deleteMany({ where: { name: { startsWith: "Extra " } } });
    });
    it("start with an owner and a line that says so, which nobody can report or change", async () => {
      const id = await group(phones.dick, phones.kory, phones.vic);
      const chat = await chats.readChat(phones.vic, id);
      expect(chat).toMatchObject({ kind: "GROUP", owner: phones.dick.id });
      const [line] = (await chats.listMessages(phones.vic, id, null)).messages;
      expect(line).toMatchObject({ system: true, text: "Nightwing started the group with Starfire and Cyborg." });
      await refused(reports.reportMessage(phones.vic, line.id, "What is this"), 400);
      await refused(chats.react(phones.vic, line.id, "👍"), 403);
      await refused(chats.editMessage(phones.dick, line.id, "Ha"), 403);
      await refused(chats.deleteMessage(phones.dick, line.id), 403);
    });
    it("let anybody add, only the owner remove, and give a seat back", async () => {
      const id = await group(phones.dick, phones.kory, phones.vic);
      expect(await groups.addMembers(phones.vic, id, ["beastboy", "starfire"])).toEqual({ added: true });
      expect(await groups.addMembers(phones.vic, id, ["beastboy"])).toEqual({ added: false });
      expect(heard("dm:member_added")).toContain(phones.gar.id);
      await refused(groups.removeMember(phones.vic, id, phones.gar.id), 403, /owner/);
      const mine = await say(phones.gar, id, "I was here");
      const seat = await db.phoneDMThreadParticipant.findUniqueOrThrow({ where: { threadId_accountId: { threadId: id, accountId: phones.gar.id } } });
      told.length = 0;
      await groups.removeMember(phones.dick, id, phones.gar.id);
      expect(told.filter((t) => t.data.type === "dm:member_removed" && t.data.for.includes(phones.gar.id)).map((t) => t.data)).toEqual([{ type: "dm:member_removed", threadId: id, out: true, for: [phones.gar.id] }]);
      for (const work of [() => chats.readChat(phones.gar, id), () => chats.listMessages(phones.gar, id, null), () => say(phones.gar, id, "Hey"), () => groups.addMembers(phones.gar, id, ["beastboy"]), () => chats.editMessage(phones.gar, mine.id, "x"), () => chats.deleteMessage(phones.gar, mine.id), () => chats.markRead(phones.gar, id), () => reports.reportGroup(phones.gar, id, "Unfair, all of it")]) await refused(work(), 403);
      told.length = 0;
      await say(phones.dick, id, "He is gone");
      expect(heard("dm:message")).not.toContain(phones.gar.id);
      expect((await chats.listChats(phones.gar)).map((c) => c.id)).not.toContain(id);
      await groups.addMembers(phones.kory, id, ["beastboy"]);
      expect(await db.phoneDMThreadParticipant.findUniqueOrThrow({ where: { threadId_accountId: { threadId: id, accountId: phones.gar.id } } })).toMatchObject({ id: seat.id, joinedAt: seat.joinedAt, leftAt: null, role: "MEMBER" });
      expect(await texts(phones.gar, id)).toContain("He is gone");
    });
    it("pass to whoever has been there longest, and close behind the last one", async () => {
      const id = await group(phones.dick, phones.kory, phones.vic);
      await groups.removeMember(phones.dick, id, phones.dick.id);
      expect((await chats.readChat(phones.vic, id)).owner).toBe(phones.kory.id);
      expect((await texts(phones.vic, id)).slice(-2)).toEqual(["Starfire runs the group now.", "Nightwing left."]);
      await groups.removeMember(phones.vic, id, phones.vic.id);
      await groups.removeMember(phones.kory, id, phones.kory.id);
      expect((await db.phoneDMThread.findUniqueOrThrow({ where: { id } })).archivedAt).not.toBeNull();
      for (const me of [phones.dick, phones.kory, phones.vic]) expect((await chats.listChats(me)).map((c) => c.id)).not.toContain(id);
      await refused(chats.readChat(phones.kory, id), 410);
    });
    it("never have two owners, or none, when everybody moves at once", async () => {
      const id = await group(phones.dick, phones.kory, phones.vic, phones.gar);
      await Promise.all([groups.removeMember(phones.dick, id, phones.dick.id), groups.removeMember(phones.kory, id, phones.kory.id), groups.addMembers(phones.vic, id, [phones.rachel.handle])]);
      expect(await db.phoneDMThreadParticipant.count({ where: { threadId: id, leftAt: null, role: "OWNER" } })).toBe(1);
      expect((await chats.readChat(phones.vic, id)).members).toHaveLength(3);
    });
    it("have a name and a picture that only the owner changes", async () => {
      const id = await group(phones.dick, phones.kory, phones.vic);
      await refused(groups.changeGroup(phones.vic, id, { name: "Mine" }), 403);
      await groups.changeGroup(phones.dick, id, { name: "Titans Tower" });
      expect(heard("dm:name_changed")).toHaveLength(3);
      const [first, second] = [await picture(phones.dick), await picture(phones.dick)];
      await groups.changeGroup(phones.dick, id, { avatarImageId: first });
      await groups.changeGroup(phones.dick, id, { avatarImageId: second });
      expect(await db.pulseImage.count({ where: { id: first } })).toBe(0);
      expect(await chats.readChat(phones.vic, id)).toMatchObject({ name: "Titans Tower", picture: { id: second } });
      expect((await texts(phones.vic, id)).slice(1)).toEqual(["Nightwing named the group “Titans Tower”.", "Nightwing changed the picture of the group.", "Nightwing changed the picture of the group."]);
      await say(phones.kory, id, "Everybody, @cyborg most of all");
      expect((await notesOf(phones.vic))[0]).toMatchObject({ type: "MENTION", href: `/phone/messages/${id}` });
      expect((await notesOf(phones.dick))[0].type).not.toBe("MENTION");
    });
    it("can grow out of a chat between two, with everything they said", async () => {
      const { id } = await chats.openChat(phones.kory, "raven.roth");
      await say(phones.kory, id, "Before");
      await refused(groups.addMembers(phones.kory, id, ["cyborg"]), 400);
      await refused(groups.upgradeChat(phones.kory, id, ["raven.roth"]), 400);
      await groups.upgradeChat(phones.kory, id, ["cyborg", "beastboy"]);
      expect(heard("dm:upgraded_to_group")).toHaveLength(4);
      expect(await chats.readChat(phones.vic, id)).toMatchObject({ kind: "GROUP", owner: phones.kory.id });
      expect(await texts(phones.vic, id)).toEqual(["Before", "Starfire turned this into a group and added Cyborg and Beast Boy. They can read everything above."]);
      await refused(groups.upgradeChat(phones.kory, id, ["nightwing"]), 400);
      const again = await chats.openChat(phones.kory, "raven.roth");
      expect(again).toMatchObject({ made: true });
      expect(again.id).not.toBe(id);
      const desk = (await chats.openChat(phones.kory, "dailyplanet")).id;
      await refused(groups.upgradeChat(phones.kory, desk, ["cyborg"]), 400);
    });
  });

  describe("the home screen", () => {
    const cards = async (me: Me) => {
      const { news, chats: lines } = await home.homeScreen(me);
      return { news, chats: lines.map((c) => c.title) };
    };
    const lineOf = async (me: Me, id: string) => (await chats.listChats(me)).find((c) => c.id === id)!;

    it("lets go of a chat until somebody writes in it again, without reading or losing it", async () => {
      const { id } = await chats.openChat(phones.dick, phones.kory.handle);
      const { id: other } = await chats.openChat(phones.dick, phones.vic.handle);
      const { id: older } = await chats.openChat(phones.dick, phones.gar.handle);
      for (const [who, where] of [[phones.gar, older], [phones.vic, other], [phones.kory, id]] as const) await say(who, where, "Are you there?");
      const titles = (await home.homeScreen(phones.dick)).chats.map((c) => c.id);
      expect(titles).toEqual([id, other]);

      const line = await lineOf(phones.dick, id);
      await home.clearHome(phones.dick, { chats: [{ id, at: line.at }] });
      // The older one does not move up, the chat is still in Messages, and it is still unread there.
      expect((await home.homeScreen(phones.dick)).chats.map((c) => c.id)).toEqual([other]);
      expect(await lineOf(phones.dick, id)).toMatchObject({ unread: line.unread, cleared: true });
      // Nobody else's phone knows.
      expect((await home.homeScreen(phones.kory)).chats.map((c) => c.id)).toContain(id);

      await say(phones.kory, id, "Hello?");
      expect((await home.homeScreen(phones.dick)).chats.map((c) => c.id)).toEqual([id, other]);
    });

    it("keeps a message that came in while the card was on its way out", async () => {
      const { id } = await chats.openChat(phones.dick, phones.kory.handle);
      await say(phones.kory, id, "First");
      const { at } = await lineOf(phones.dick, id);
      await new Promise((r) => setTimeout(r, 5));
      await say(phones.kory, id, "Second");
      await home.clearHome(phones.dick, { chats: [{ id, at }] });
      expect((await home.homeScreen(phones.dick)).chats.map((c) => c.id)).toContain(id);
      // A clock that runs ahead does not hide what is still to come.
      await home.clearHome(phones.dick, { chats: [{ id, at: new Date(Date.now() + 60 * 60_000).toISOString() }] });
      await new Promise((r) => setTimeout(r, 5));
      await say(phones.kory, id, "Third");
      expect((await home.homeScreen(phones.dick)).chats.map((c) => c.id)).toContain(id);
    });

    it("lets go of the Pulse card until the next headline", async () => {
      const gazette = await db.phoneAccount.findFirstOrThrow({ where: { characterId: null, closedAt: null }, select: { id: true } });
      const headline = (content: string) => db.pulsePost.create({ data: { authorId: gazette.id, content } });
      await headline("Bridge reopens");
      const before = await home.homeScreen(phones.dick);
      expect(before.news).toBe(true);
      await home.clearHome(phones.dick, { news: before.headline!.at, chats: [] });
      expect((await cards(phones.dick)).news).toBe(false);
      expect((await cards(phones.kory)).news).toBe(true);
      await new Promise((r) => setTimeout(r, 5));
      const next = await headline("Bridge closes");
      expect((await cards(phones.dick)).news).toBe(true);
      await db.pulsePost.delete({ where: { id: next.id } });
    });

    it("only clears a phone's own cards and notifications", async () => {
      const { id } = await chats.openChat(phones.kory, phones.vic.handle);
      await say(phones.vic, id, "Pizza?");
      const line = await lineOf(phones.kory, id);
      await home.clearHome(phones.dick, { chats: [{ id, at: line.at }] });
      expect((await lineOf(phones.kory, id)).cleared).toBe(false);

      const mine = await post(phones.kory, "Hello, Earth.");
      await pulse.likePost(phones.vic, mine.id);
      const [like] = await notesOf(phones.kory);
      await notes.dropNote(phones.dick, like.id);
      expect((await notesOf(phones.kory)).map((n) => n.id)).toContain(like.id);
      await notes.dropNote(phones.kory, like.id);
      await notes.dropNote(phones.kory, like.id);
      expect((await notesOf(phones.kory)).map((n) => n.id)).not.toContain(like.id);
    });
  });

  describe("reports", () => {
    it("keep the message as it was, whatever happens to it later", async () => {
      const { id } = await chats.openChat(phones.dick, "beastboy");
      const m = await say(phones.dick, id, "Nasty");
      await chats.editMessage(phones.dick, m.id, "Nastier");
      const before = await db.notification.count({ where: { userId: people.dick.id } });
      await reports.reportMessage(phones.gar, m.id, "He is being nasty.");
      await refused(reports.reportMessage(phones.gar, m.id, "Really nasty."), 409);
      await refused(reports.reportMessage(phones.kory, m.id, "Let me in"), 403);
      await chats.editMessage(phones.dick, m.id, "Nice");
      await chats.deleteMessage(phones.dick, m.id);
      const item = (await desk.phoneQueue(people.mod)).reports.find((r) => r.kind === "DM_REPORT")!;
      expect(item).toMatchObject({ reported: { username: "dick" }, reporter: "gar", snapshot: { what: "message", message: { text: "Nastier", editCount: 1, isDeleted: false, edits: [{ text: "Nasty" }] } } });
      expect(await db.notification.count({ where: { userId: people.dick.id } })).toBe(before);
      await refused(reports.closeReport(people.dick, item.id, { action: "DISMISS", comment: "", days: null }), 403);
      const both = await Promise.allSettled([reports.closeReport(people.mod, item.id, { action: "WARN", comment: "Keep it kind.", days: null }), reports.closeReport(people.admin, item.id, { action: "WARN", comment: "Keep it kind.", days: null })]);
      expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(await db.notification.count({ where: { userId: people.dick.id, title: "A warning from the moderators" } })).toBe(1);
      expect(await db.moderationAction.count({ where: { targetId: item.id, action: "DM_REPORT_WARN" } })).toBe(1);
    });
    it("show a deleted message as it was written", async () => {
      const { id } = await chats.openChat(phones.dick, "beastboy");
      const m = await say(phones.dick, id, "Regret");
      await chats.deleteMessage(phones.dick, m.id);
      await reports.reportMessage(phones.gar, m.id, "Too late, I saw it.");
      const item = (await desk.phoneQueue(people.mod)).reports.at(-1)!;
      expect(item.snapshot).toMatchObject({ message: { text: "Regret", isDeleted: true } });
      await reports.closeReport(people.mod, item.id, { action: "DISMISS", comment: "", days: null });
    });
    it("of a group hold its last twenty messages, and a ban reaches the right person", async () => {
      const id = await group(phones.kory, phones.vic, phones.wally);
      for (let i = 0; i < 22; i++) await db.phoneMessage.create({ data: { threadId: id, senderId: phones.wally.id, content: `Fast ${i}`, createdAt: new Date(Date.now() + i) } });
      await reports.reportGroup(phones.vic, id, "He will not stop.");
      const item = (await desk.phoneQueue(people.mod)).reports.find((r) => r.kind === "GROUP_REPORT")!;
      expect(item.snapshot).toMatchObject({ what: "group", chat: { people: expect.arrayContaining([expect.objectContaining({ handle: "theflash" })]) } });
      expect(item.snapshot.what === "group" && item.snapshot.messages.map((m) => m.text)).toEqual(Array.from({ length: 20 }, (_, i) => `Fast ${i + 2}`));
      await reports.closeReport(people.mod, item.id, { action: "BAN", comment: "Flooding a group.", days: 1, userId: people.wally.id });
      expect(await db.ban.count({ where: { userId: people.wally.id } })).toBe(1);
      await db.ban.deleteMany();
    });
    it("can clear a wallpaper and take a post down", async () => {
      const wall = await picture(phones.dick, undefined, "PHONE_WALLPAPER");
      await accounts.setWallpaper(phones.dick, wall);
      expect((await accounts.minePhones(people.dick)).find((a) => a.id === phones.dick.id)!.wallpaper!.id).toBe(wall);
      expect((await desk.phoneQueue(people.mod)).reports).toHaveLength(0);
      await reports.reportWallpaper(phones.kory, phones.dick.id, "Too much skin.");
      const p = await post(phones.dick, "Rude words");
      await reports.reportPulse(phones.kory, "post", p.id, "Rude words.");
      await refused(reports.reportPulse(phones.dick, "post", p.id, "My own words"), 422);
      const queue = (await desk.phoneQueue(people.mod)).reports;
      for (const r of queue) await reports.closeReport(people.mod, r.id, { action: "REMOVE", comment: "Not here, please.", days: null });
      expect((await db.phoneAccount.findUniqueOrThrow({ where: { id: phones.dick.id } })).wallpaperImageId).toBeNull();
      expect(await db.pulsePost.findUniqueOrThrow({ where: { id: p.id } })).toMatchObject({ moderationStatus: "DENIED", modComment: "Not here, please." });
      expect((await desk.phoneQueue(people.mod)).reports).toHaveLength(0);
    });
  });

  describe("the newsroom", () => {
    const headline = async (key: string) => db.pulsePost.findUnique({ where: { newsKey: key }, include: { author: { select: { handle: true } } } });
    beforeEach(() => db.pulsePost.deleteMany({ where: { newsKey: { not: null }, NOT: { newsKey: { startsWith: "welcome:" } } } }));
    const story = async (category: string) => (await db.thread.create({ data: { title: "A story", category, authorId: people.dick.id, posts: { create: { authorId: people.dick.id, characterId: phones.dick.characterId, content: "It begins.", isOpening: true, moderationStatus: "APPROVED" } } } })).id;
    it("reports a new story once, from the right desk, and takes it back with the story", async () => {
      const [gotham, lounge] = [await story("gotham"), await story("lounge")];
      await Promise.all([news.newStory(gotham), news.newStory(gotham)]);
      await news.newStory(lounge);
      const post = (await headline(`thread:${gotham}`))!;
      expect(post).toMatchObject({ author: { handle: "gothamgazette" }, writtenById: null });
      expect(post.content).toMatch(/@nightwing/);
      expect(await headline(`thread:${lounge}`)).toBeNull();
      expect((await pulse.readPost(phones.gar, post.id)).attached).toMatchObject({ kind: "thread", title: "A story", href: `/threads/${gotham}` });
      await db.post.updateMany({ where: { threadId: gotham }, data: { moderationStatus: "DENIED" } });
      expect(await inFeed(phones.gar, post.id)).toBe(false);
      await db.thread.deleteMany({ where: { id: { in: [gotham, lounge] } } });
      expect((await pulse.latestPosts(20)).map((p) => p.id)).not.toContain(post.id);
      expect((await pulse.latestPosts(20)).length).toBeGreaterThanOrEqual(3);
    });
    it("reports fights and new faces, but not too many, and not at all when it is off", async () => {
      const threadId = await story("metropolis");
      const fight = await db.encounter.create({ data: { threadId, status: "ENDED", winnerId: phones.gar.characterId, combatants: { create: [phones.dick, phones.gar].map((p, i) => ({ characterId: p.characterId!, challenger: i === 0, hp: 1, maxHp: 1, energy: 1, maxEnergy: 1 })) } } });
      await news.fightOver(fight.id, "won");
      expect(await headline(`fight:${fight.id}`)).toMatchObject({ author: { handle: "wgbsofficial" }, content: expect.stringMatching(/@beastboy.+@nightwing|@nightwing.+@beastboy/) });
      await state.savePhoneSwitches({ newsroom: false });
      await news.newFace(phones.vic.characterId!);
      expect(await headline(`face:${phones.vic.characterId}`)).toBeNull();
      await state.savePhoneSwitches({ newsroom: true });
      for (const name of NAMES) await news.newFace(phones[name].characterId!);
      expect(await db.pulsePost.count({ where: { newsKey: { startsWith: "face:" } } })).toBe(news.HEADLINES_AN_HOUR - 1);
      await db.thread.delete({ where: { id: threadId } });
    });
  });

  describe("the admin page", () => {
    const run = (input: object) => office.runOffice(people.admin, office.officeSchema.parse(input));
    it("turns the switches, one without touching the other", async () => {
      expect((await run({ do: "switch", readFirst: true })).switches).toEqual({ readFirst: true, newsroom: true });
      expect((await run({ do: "switch", newsroom: false })).switches).toEqual({ readFirst: true, newsroom: false });
      expect((await run({ do: "switch", readFirst: false, newsroom: true })).switches).toEqual({ readFirst: false, newsroom: true });
    });
    it("gives a tick to a character, takes it back, and writes that down once", async () => {
      const seen = () => db.moderationAction.count({ where: { targetId: phones.gar.id, action: { startsWith: "PHONE_" } } });
      expect((await run({ do: "verify", id: phones.gar.id, on: true })).verified.map((p) => p.handle)).toEqual([phones.gar.handle]);
      await run({ do: "verify", id: phones.gar.id, on: true });
      expect(await seen()).toBe(1);
      expect((await run({ do: "verify", id: phones.gar.id, on: false })).verified).toEqual([]);
      expect(await seen()).toBe(2);
      const news = await db.phoneAccount.findUniqueOrThrow({ where: { handleNorm: "dailyplanet" } });
      await run({ do: "verify", id: news.id, on: false });
      expect((await db.phoneAccount.findUniqueOrThrow({ where: { id: news.id } })).isVerified).toBe(true);
    });
    it("lets somebody change their handle once more", async () => {
      await db.phoneAccount.update({ where: { id: phones.vic.id }, data: { handleChanged: true } });
      await refused(accounts.changeAccount(phones.vic, { handle: "booyah" }), 409, /only be changed once/);
      await run({ do: "rename", id: phones.vic.id });
      expect((await accounts.changeAccount(phones.vic, { handle: "booyah" })).handle).toBe("booyah");
      await run({ do: "rename", id: phones.vic.id });
      phones.vic = { ...phones.vic, handle: (await accounts.changeAccount(phones.vic, { handle: "cyborg" })).handle };
    });
    it("keeps handles back, and frees them again, but not the one of a news desk", async () => {
      expect((await run({ do: "reserve", handle: "@TheMonitor", why: "For the next event" })).reserved).toContainEqual({ handle: "themonitor", why: "For the next event" });
      await refused(run({ do: "reserve", handle: "themonitor" }), 409, /list already/);
      await refused(run({ do: "reserve", handle: "nightwing" }), 409, /Nightwing has @nightwing/);
      expect(await accounts.checkHandle("themonitor")).toMatchObject({ available: false, reserved: true });
      await refused(run({ do: "release", handle: "dailyplanet" }), 409);
      await run({ do: "release", handle: "themonitor" });
      expect(await accounts.checkHandle("themonitor")).toMatchObject({ available: true });
      expect(office.officeSchema.safeParse({ do: "reserve", handle: "no spaces, please" }).success).toBe(false);
    });
    it("opens a news desk that an admin can write as, and closes it without losing its posts", async () => {
      await refused(run({ do: "desk", name: "Nightwing News", handle: "nightwing" }), 409);
      const made = (await run({ do: "desk", name: "Central City Citizen", handle: "centralcitizen", bio: "Fast news." })).desks.find((d) => d.handle === "centralcitizen")!;
      expect(made).toMatchObject({ displayName: "Central City Citizen", bio: "Fast news.", posts: 0 });
      expect((await accounts.minePhones(people.admin)).map((a) => a.handle)).toContain("centralcitizen");
      expect((await accounts.minePhones(people.mod)).map((a) => a.handle)).not.toContain("centralcitizen");
      const me: Me = { id: made.id, userId: people.admin.id, viewer: people.admin, handle: made.handle, name: made.displayName, characterId: null };
      const { id } = await post(me, "The Flash was early for once.");
      expect((await run({ do: "deskEdit", id: made.id, name: "The Citizen", bio: "" })).desks.find((d) => d.id === made.id)).toMatchObject({ displayName: "The Citizen", bio: null, posts: 1 });
      expect((await run({ do: "deskClose", id: made.id })).desks.map((d) => d.id)).not.toContain(made.id);
      expect(await db.pulsePost.count({ where: { id } })).toBe(1);
      expect((await accounts.minePhones(people.admin)).map((a) => a.handle)).not.toContain("centralcitizen");
      await refused(run({ do: "deskClose", id: phones.gar.id }), 404);
      await db.phoneAccount.delete({ where: { id: made.id } });
      await db.reservedHandle.delete({ where: { handleNorm: "centralcitizen" } });
    });
    it("finds a phone by handle, by name and by player", async () => {
      for (const q of ["@NIGHTW", "nightwing", "dick"]) expect((await office.searchPhones(q)).map((p) => p.handle), q).toContain("nightwing");
      expect(await office.searchPhones("Daily Planet")).toEqual([]);
    });
  });

  describe("what the forum and Skeets show of it", () => {
    it("a profile by handle or by name, but not to somebody who is blocked", async () => {
      expect(await pulse.publicProfile(null, "@nightwing")).toMatchObject({ face: { handle: "nightwing", name: "Nightwing" }, character: { id: phones.dick.characterId } });
      expect((await pulse.publicProfile(null, "the flash")).face.handle).toBe(phones.wally.handle);
      expect(await pulse.publicProfile(people.gar.id, "dailyplanet")).toMatchObject({ face: { handle: "dailyplanet" }, character: null });
      await refused(pulse.publicProfile(null, "nobody at all"), 404);
      await pulse.block(phones.dick, phones.gar.handle, true);
      await refused(pulse.publicProfile(people.gar.id, "nightwing"), 404);
      expect((await pulse.handleChoices(people.gar.id, "night")).map((c) => c.handle)).not.toContain("nightwing");
      expect((await pulse.handleChoices(people.kory.id, "night")).map((c) => c.handle)).toContain("nightwing");
      await pulse.block(phones.dick, phones.gar.handle, false);
    });
    it("a handle on the character page while the phone is in service, and how often a thread came up", async () => {
      expect(await home.phoneOf(phones.dick.characterId!)).toEqual({ handle: "nightwing", verified: false });
      expect(await home.phoneOf(randomUUID())).toBeNull();
      const thread = await db.thread.create({ data: { title: "A story", category: "gotham", authorId: people.dick.id, posts: { create: { authorId: people.dick.id, characterId: phones.dick.characterId, content: "It begins.", isOpening: true, moderationStatus: "APPROVED" } } } });
      await post(phones.dick, "Read this one.", { threadId: thread.id });
      expect(await home.talkOf(thread.id)).toBe(1);
      await db.thread.delete({ where: { id: thread.id } });
    });
  });
});
