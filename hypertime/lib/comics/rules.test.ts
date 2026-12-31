import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "../roles";
import type { NewRun } from "./schemas";

/**
 * The comic rack against a real database, so it only runs when it is given one it may fill:
 *   COMICS_TEST_DB=postgresql://… npx vitest run lib/comics
 * The database needs the migrations and nothing else.
 */
const TEST_DB = process.env.COMICS_TEST_DB;
if (TEST_DB) process.env.DATABASE_URL = TEST_DB;
vi.mock("../realtime", async (original) => ({ ...(await original<object>()), getIO: () => null, endSessions: () => undefined }));

const NAMES = ["ana", "bo", "cy", "dee", "mod", "admin"] as const;
type Name = (typeof NAMES)[number];
const DAY = 86_400_000;
const LINE = "Gotham is quiet tonight. Too quiet for somebody who has lived here this long.";
const said = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");

describe.skipIf(!TEST_DB)("The comic rack", { timeout: 30_000 }, () => {
  let db: typeof import("../db").db;
  let runs: typeof import("./runs");
  let issues: typeof import("./issues");
  let covers: typeof import("./covers");
  let inside: typeof import("./inside");
  let letters: typeof import("./letters-page");
  let orders: typeof import("./orders");
  let prizes: typeof import("./prizes");
  let pictures: typeof import("./pictures");
  let read: typeof import("./read");
  let desk: typeof import("./desk");
  let weave: typeof import("./weave");
  let access: typeof import("./access");
  let print: typeof import("./print");
  let design: typeof import("./cover-design");
  let schemas: typeof import("./schemas");
  let interior: typeof import("./interior");
  let presets: typeof import("./presets");
  let kinds: typeof import("./kinds");
  let moderation: typeof import("../moderation");
  let forum: typeof import("../forum");
  const people = {} as Record<Name, Viewer>;
  const faces = {} as Record<"batman" | "robin" | "flash", string>;
  let ours = false;

  const refused = async (work: Promise<unknown>, status: number | null, message?: RegExp) => {
    const error = (await work.then(() => null, (e) => e)) as { status?: number; message: string } | null;
    expect(error, "it went through").not.toBeNull();
    if (status) expect(error!.status, error!.message).toBe(status);
    if (message) expect(error!.message).toMatch(message);
  };
  let clock = Date.now() - 50 * DAY;
  const post = (threadId: string, who: Name, content: string, characterId: string | null = null, more: object = {}) => db.post.create({ data: { threadId, authorId: people[who].id, characterId, content, createdAt: new Date((clock += 1000)), ...more } });
  const thread = async (who: Name, title: string, characterId: string | null = null, content = LINE, category = "gotham") => {
    const t = await db.thread.create({ data: { title, category, authorId: people[who].id, createdAt: new Date((clock += 1000)) } });
    await post(t.id, who, content, characterId, { isOpening: true });
    return t.id;
  };
  const newRun = (over: Partial<NewRun> = {}): NewRun => schemas.newRunSchema.parse({ title: "The Long Night", type: "ONGOING_SERIES", codeRating: "TEEN", blurb: "Somebody is stealing the hours between midnight and one.", ...over });
  const make = async (who: Name = "ana", over: Partial<NewRun> = {}) => (await runs.createRun(people[who], newRun(over))).id;
  const add = (who: Name, runId: string, threadId: string, over: object = {}) => issues.addIssue(people[who], runId, schemas.issueSchema.parse({ threadId, ...over }));
  /** A comic that is out, with one issue. */
  const out = async (who: Name = "ana", over: Partial<NewRun> = {}, characterId: string | null = who === "ana" ? faces.batman : who === "bo" ? faces.flash : null) => {
    const id = await make(who, { ...over, threads: [await thread(who, `Night of ${randomUUID().slice(0, 6)}`, characterId)] });
    await db.comicRun.update({ where: { id }, data: { status: "SUBMITTED", submittedAt: new Date() } });
    await runs.publishRun(id);
    return id;
  };
  const run = (id: string) => db.comicRun.findUniqueOrThrow({ where: { id }, include: { issues: { orderBy: { issueNumber: "asc" } }, credits: { orderBy: { position: "asc" } } } });
  const issueOf = async (id: string) => (await run(id)).issues[0].id;
  const trusted = async (who: Name) => {
    const t = await thread(who, "Old times");
    await db.post.createMany({ data: Array.from({ length: 25 }, () => ({ threadId: t, authorId: people[who].id, content: LINE, moderationStatus: "APPROVED" as const })) });
  };
  const notesOf = async (who: Name) => (await db.notification.findMany({ where: { userId: people[who].id }, orderBy: { createdAt: "asc" } })).map((n) => `${n.title}|${n.body ?? ""}`);
  const coins = async (who: Name) => (await db.user.findUniqueOrThrow({ where: { id: people[who].id } })).coins;
  const paper = async (width = 700, height = 1050, color = "#8a1c2b") => new File([new Uint8Array(await sharp({ create: { width, height, channels: 3, background: color } }).png().toBuffer())], "art.png", { type: "image/png" });
  const cover = async (who: Name, over: { runId?: string | null; artId?: string | null; design?: object } = {}) =>
    (await covers.createCover(people[who], schemas.newCoverSchema.parse({ name: "A cover", layout: "SILVER", design: { ...design.fromTemplate("SILVER", { title: "The Long Night" }), ...over.design }, artId: over.artId ?? null, runId: over.runId ?? null }))).id;
  const rack = async (who: Name | null, f: object = {}) => (await read.listRuns(who && people[who], f)).runs.map((r) => r.id);
  const settle = async () => new Promise((r) => setTimeout(r, 50));

  beforeAll(async () => {
    ({ db } = await import("../db"));
    if (await db.user.count({ where: { NOT: { email: { endsWith: "@rack.example.com" } } } })) throw new Error("COMICS_TEST_DB is in use. Give this test an empty one.");
    ours = true;
    [runs, issues, covers, inside, letters, orders, prizes, pictures, read, desk, weave, access, print, design, schemas, interior, presets, kinds, moderation, forum] = await Promise.all([import("./runs"), import("./issues"), import("./covers"), import("./inside"), import("./letters-page"), import("./orders"), import("./prizes"), import("./pictures"), import("./read"), import("./desk"), import("./weave"), import("./access"), import("./print"), import("./cover-design"), import("./schemas"), import("./interior"), import("./presets"), import("./kinds"), import("../moderation"), import("../forum")]);
  });
  beforeEach(async () => {
    (globalThis as unknown as { rateBuckets?: Map<string, unknown> }).rateBuckets?.clear();
    await settle();
    weave.reweave();
    await db.moderationAction.deleteMany();
    await db.pulsePost.deleteMany();
    await db.timelineEvent.deleteMany();
    await db.comicWinner.deleteMany();
    await db.thread.deleteMany();
    await db.user.deleteMany();
    for (const [slug, inCharacter] of [["gotham", true], ["lounge", false]] as const) await db.board.upsert({ where: { slug }, update: {}, create: { slug, name: slug === "gotham" ? "Gotham" : "The Lounge", about: "Rain.", art: "/art/boards/gotham.webp", section: "Earth", order: 1, inCharacter } });
    for (const name of NAMES) {
      const user = await db.user.create({ data: { email: `${name}@rack.example.com`, username: name, passwordHash: "none", role: name === "mod" ? "MODERATOR" : name === "admin" ? "ADMIN" : "USER" } });
      people[name] = { ...user, settings: {} as Viewer["settings"], needsConfirm: false } as unknown as Viewer;
    }
    const face = async (who: Name, name: string, alias: string) => (await db.character.create({ data: { userId: people[who].id, name, alias, kind: "CANON", backstory: LINE, moderationStatus: "APPROVED", approved: true, portraitUrl: "/art/portraits/batman.webp" } })).id;
    faces.batman = await face("ana", "Bruce Wayne", "Batman");
    faces.robin = await face("ana", "Tim Drake", "Robin");
    faces.flash = await face("bo", "Barry Allen", "The Flash");
  });
  afterAll(async () => {
    if (!ours) return;
    await settle();
    await db.moderationAction.deleteMany();
    await db.pulsePost.deleteMany();
    await db.timelineEvent.deleteMany();
    await db.comicWinner.deleteMany();
    await db.thread.deleteMany();
    await db.user.deleteMany();
    await db.$disconnect();
  });

  describe("runs and issues", () => {
    it("take the empty choices of a form for no choice", () => {
      expect(newRun({ subtitle: "", series: "", faction: "", subImprintId: "" })).toMatchObject({ subtitle: null, series: null, faction: null, subImprintId: null });
      expect(schemas.newRunSchema.safeParse({ ...newRun(), subImprintId: "mine" }).success).toBe(false);
    });
    it("start as a draft with a cover, a house style and a writer (1)", async () => {
      const id = await make("ana", { preset: "NOIR", genres: ["Noir"] });
      const r = await run(id);
      expect([r.status, r.publisherImprint, r.houseStylePreset, r.tags]).toEqual(["DRAFT", "SKEPSEIS COMICS", "NOIR", ["Noir"]]);
      expect(r.coverId).not.toBeNull();
      expect(r.credits.map((c) => [c.userId, c.role])).toEqual([[people.ana.id, "WRITER"]]);
      expect(interior.readInterior(r.interior).page.paper).toBe(interior.PRESETS.find((p) => p.key === "NOIR")!.config.page.paper);
      // Nobody else sees a draft.
      expect(await read.getRun(id, people.bo)).toBeNull();
      expect(await read.getRun(id, null)).toBeNull();
      expect((await read.getRun(id, people.ana))?.gate).toBe(false);
      expect(await rack("ana")).toEqual([]);
    });
    it("turn threads into issues, and thank the writers (2, 3)", async () => {
      const id = await make();
      const t = await thread("bo", "Rooftops", faces.flash);
      await post(t, "ana", said(12), faces.batman);
      expect((await add("ana", id, t)).issueNumber).toBe(1);
      expect((await add("ana", id, await thread("ana", "Before", faces.batman), { issueNumber: 0, title: "Prologue" })).issueNumber).toBe(0);
      expect((await add("ana", id, await thread("ana", "After", faces.batman))).issueNumber).toBe(2);
      const r = await run(id);
      expect(r.issues.map((i) => i.issueNumber)).toEqual([0, 1, 2]);
      expect(r.credits.map((c) => c.userId).sort()).toEqual([people.ana.id, people.bo.id].sort());
      expect((await notesOf("bo")).some((n) => /Your thread is The Long Night #1/.test(n))).toBe(true);
      expect(r.issueCount).toBe(3);
      expect(r.issues[1].wordCount).toBe(kinds.countWords(LINE) + 12);
    });
    it("a thread is in one comic at most, and only a story can be (4)", async () => {
      const t = await thread("ana", "Rooftops", faces.batman);
      const id = await make("ana", { threads: [t] });
      const other = await make("ana", { title: "Another one" });
      await refused(add("ana", other, t), 409, /already The Long Night #1/);
      await refused(add("ana", id, t), 409, /already issue #1/);
      await refused(add("ana", id, await thread("ana", "Hello all", null, LINE, "lounge")), 422, /not a story/);
      await refused(add("ana", id, await thread("bo", "Not hers", faces.flash)), 403, /you wrote in/);
      await refused(add("bo", id, await thread("bo", "Not his comic", faces.flash)), 403);
      await refused(add("ana", id, await thread("ana", "Same number", faces.batman), { issueNumber: 1 }), 409, /#1 already/);
      // Two rows can never share a thread, whatever the code does.
      await expect(db.comicIssue.create({ data: { runId: other, threadId: t, issueNumber: 9 } })).rejects.toThrow();
    });
    it("a thread of a deleted comic is free again", async () => {
      const t = await thread("ana", "Rooftops", faces.batman);
      const id = await make("ana", { threads: [t] });
      await runs.deleteRun(people.ana, id);
      const other = await make("ana", { title: "Second try", threads: [t] });
      expect((await run(other)).issueCount).toBe(1);
    });
    it("issues change places and numbers without ever sharing one (5)", async () => {
      const id = await make("ana", { threads: [await thread("ana", "One", faces.batman), await thread("ana", "Two", faces.batman), await thread("ana", "Three", faces.batman)] });
      const before = (await run(id)).issues.map((i) => i.id);
      await issues.orderIssues(people.ana, id, [before[2], before[0], before[1]]);
      const after = await run(id);
      expect(after.issues.map((i) => i.id)).toEqual([before[2], before[0], before[1]]);
      expect(after.issues.map((i) => i.issueNumber)).toEqual([1, 2, 3]);
      await refused(issues.updateIssue(people.ana, before[0], { issueNumber: 3 }), 409);
      await issues.updateIssue(people.ana, before[0], { issueNumber: 10, title: "The big one" });
      expect((await run(id)).issues.at(-1)!.title).toBe("The big one");
      await refused(issues.orderIssues(people.ana, id, before.slice(1)), 409);
    });
    it("go to the editors, and out onto the rack (6, 7)", async () => {
      const id = await make("ana");
      await refused(runs.submitRun(people.ana, id), 422, /at least one issue/);
      await add("ana", id, await thread("ana", "Rooftops", faces.batman));
      expect(await runs.submitRun(people.ana, id)).toEqual({ status: "SUBMITTED" });
      expect((await desk.comicsWaiting()).comics).toBe(1);
      expect((await desk.comicQueue(10, { id: people.mod.id, role: "MODERATOR" })).runs.map((r) => r.id)).toEqual([id]);
      expect((await moderation.pendingCounts()).comics).toBe(1);
      await refused(moderation.review(people.ana, { targetType: "COMIC_RUN", targetId: id, action: "APPROVE" }), 403);
      const { updatedAt: seen } = await run(id);
      await moderation.review(people.mod, { targetType: "COMIC_RUN", targetId: id, action: "APPROVE", seen });
      const r = await run(id);
      expect([r.status, r.issues[0].publishedAt !== null, r.canonizedAt !== null]).toEqual(["CANON", true, true]);
      expect(await rack(null)).toEqual([id]);
      expect((await notesOf("ana")).some((n) => n.startsWith("Approved: The Long Night"))).toBe(true);
      expect(await db.moderationAction.count({ where: { targetType: "COMIC_RUN", action: "APPROVE" } })).toBe(1);
      await refused(moderation.review(people.mod, { targetType: "COMIC_RUN", targetId: id, action: "APPROVE" }), 409);
    });
    it("come back with a comment when they are turned down (8)", async () => {
      const id = await make("ana", { threads: [await thread("ana", "Rooftops", faces.batman)] });
      await runs.submitRun(people.ana, id);
      await moderation.review(people.mod, { targetType: "COMIC_RUN", targetId: id, action: "DENY", comment: "Tell us who is in it." });
      const r = await run(id);
      expect([r.status, r.modComment]).toEqual(["DRAFT", "Tell us who is in it."]);
      expect((await notesOf("ana")).some((n) => /Needs changes: The Long Night\|.*Tell us who is in it/.test(n))).toBe(true);
      const page = await read.getRun(id, people.ana);
      expect(page && !page.gate && page.comment).toBe("Tell us who is in it.");
    });
    it("a decision counts for the version somebody read, and posts in the thread do not change that", async () => {
      const t = await thread("ana", "Rooftops", faces.batman);
      const id = await make("ana", { threads: [t] });
      await runs.submitRun(people.ana, id);
      const { updatedAt: seen } = await run(id);
      await forum.onPosted((await post(t, "ana", said(40), faces.batman)).id);
      expect((await run(id)).updatedAt).toEqual(seen);
      await runs.updateRun(people.ana, id, { blurb: "Something else altogether, and nobody has read it." });
      await refused(moderation.review(people.mod, { targetType: "COMIC_RUN", targetId: id, action: "APPROVE", seen }), 409, /changed it/);
      expect(await runs.withdrawRun(people.ana, id)).toEqual({ status: "DRAFT" });
    });
    it("skip the desk for whoever has written enough, until one is turned down (9)", async () => {
      await trusted("ana");
      const id = await make("ana", { threads: [await thread("ana", "Rooftops", faces.batman)] });
      expect(await runs.submitRun(people.ana, id)).toEqual({ status: "CANON" });
      // A moderator can still send it back, and then the count starts again.
      await moderation.review(people.mod, { targetType: "COMIC_RUN", targetId: id, action: "DENY", comment: "No." });
      expect(await rack(null)).toEqual([]);
      expect(await runs.submitRun(people.ana, id)).toEqual({ status: "SUBMITTED" });
    });
    it("grow with their threads (10)", async () => {
      const t = await thread("ana", "Rooftops", faces.batman, said(10));
      const id = await make("ana", { threads: [t] });
      expect((await run(id)).wordCount).toBe(10);
      const { id: reply } = await forum.createPost(people.ana, { threadId: t, content: said(25), characterId: faces.batman });
      expect((await run(id)).wordCount).toBe(35);
      await forum.editPost(people.ana, reply, said(5));
      expect((await run(id)).wordCount).toBe(15);
      await moderation.review(people.mod, { targetType: "POST", targetId: reply, action: "DENY", comment: "No." });
      expect((await run(id)).wordCount).toBe(10);
      await moderation.review(people.mod, { targetType: "POST", targetId: reply, action: "APPROVE" });
      expect((await run(id)).wordCount).toBe(15);
      await forum.deletePost(people.ana, reply, null);
      expect((await run(id)).wordCount).toBe(10);
      // A word between players can stay out of the comic.
      const aside = await forum.createPost(people.ana, { threadId: t, content: said(7) });
      await issues.updateIssue(people.ana, await issueOf(id), { leaveOut: [aside.id] });
      expect((await run(id)).wordCount).toBe(10);
    });
    it("lose an issue when its thread is deleted", async () => {
      const id = await make("ana", { threads: [await thread("ana", "One", faces.batman), await thread("ana", "Two", faces.batman, said(9))] });
      const first = (await run(id)).issues[0];
      const opening = await db.post.findFirstOrThrow({ where: { threadId: first.threadId } });
      await forum.deletePost(people.ana, opening.id, null);
      const r = await run(id);
      expect([r.issueCount, r.wordCount, r.issues.length]).toEqual([1, 9, 1]);
    });
    it("leave the shelves for thirty days before they are gone (11, 12)", async () => {
      const id = await out();
      await orders.togglePull(people.bo, id);
      const threadId = (await run(id)).issues[0].threadId;
      await refused(runs.deleteRun(people.bo, id), 403);
      await runs.deleteRun(people.ana, id);
      expect(await rack("bo")).toEqual([]);
      expect(await read.getRun(id, people.bo)).toBeNull();
      expect((await db.comicIssue.findUnique({ where: { threadId } }))?.runId).toBe(id);
      expect((await read.longBox(people.ana)).deleted.map((d) => d.id)).toEqual([id]);
      await runs.restoreRun(people.ana, id);
      expect(await rack("bo")).toEqual([id]);
      await runs.deleteRun(people.ana, id);
      await runs.sweepRuns(new Date(Date.now() + 29 * DAY));
      expect(await db.comicRun.count({ where: { id } })).toBe(1);
      await runs.sweepRuns(new Date(Date.now() + 31 * DAY));
      expect(await db.comicRun.count({ where: { id } })).toBe(0);
      expect(await db.thread.count({ where: { id: threadId } })).toBe(1);

      const second = await out();
      await letters.writeLetter(people.bo, second, { subject: null, body: "I read it twice on the train.", issueId: null });
      await refused(runs.eraseRun(people.mod, second), 403);
      await runs.eraseRun(people.admin, second);
      expect(await Promise.all([db.comicRun.count({ where: { id: second } }), db.comicIssue.count({ where: { runId: second } }), db.comicLetter.count({ where: { runId: second } })])).toEqual([0, 0, 0]);
      expect((await notesOf("ana")).some((n) => /An admin deleted/.test(n))).toBe(true);
    });
    it("hold thirty thousand words an issue, and an annual twice as many (79)", async () => {
      const t = await thread("ana", "Very long", faces.batman, said(20_000));
      await post(t, "ana", said(20_000), faces.batman);
      const id = await make("ana");
      await refused(add("ana", id, t), 422, /40,000 words, and an issue holds 30,000.*An annual holds twice/);
      const annual = await make("ana", { type: "ANNUAL", title: "The Long Night Annual" });
      expect((await add("ana", annual, t)).issueNumber).toBe(1);
      expect((await print.factsFor(design.fromTemplate("GOLDEN", { title: "x" }), await db.comicRun.findUniqueOrThrow({ where: { id: annual }, select: print.factsRunSelect }), null, "x")).annual).toBe(true);
    });
    it("let whoever started a thread take it out again", async () => {
      const t = await thread("bo", "Rooftops", faces.flash);
      await post(t, "ana", LINE, faces.batman);
      const id = await make("ana", { threads: [t] });
      const issue = await issueOf(id);
      await refused(issues.removeIssue(people.cy, issue), 403);
      await issues.removeIssue(people.bo, issue);
      expect((await run(id)).issueCount).toBe(0);
      expect((await notesOf("ana")).some((n) => /#1 was taken out\|bo started/.test(n))).toBe(true);
    });
    it("a one-shot has one issue", async () => {
      const id = await make("ana", { type: "ONE_SHOT", threads: [await thread("ana", "One", faces.batman)] });
      await refused(add("ana", id, await thread("ana", "Two", faces.batman)), 409, /one-shot/);
      await runs.updateRun(people.ana, id, { type: "ARC" });
      await add("ana", id, await thread("ana", "Three", faces.batman));
      await refused(runs.updateRun(people.ana, id, { type: "ONE_SHOT" }), 409);
    });
    it("only say how they are going once they are out", async () => {
      const draft = await make("ana");
      await refused(runs.updateRun(people.ana, draft, { status: "ONGOING" }), 409, /not out yet/);
      const id = await out();
      await runs.updateRun(people.ana, id, { status: "COMPLETED" });
      expect((await run(id)).completedAt).not.toBeNull();
      expect((await read.listRuns(null, {}, true)).runs.map((r) => r.id)).toEqual([id]);
      await runs.updateRun(people.ana, id, { status: "ONGOING" });
      expect((await run(id)).completedAt).toBeNull();
      expect((await read.listRuns(null, {}, true)).runs).toEqual([]);
    });
  });

  describe("when a comic comes out", () => {
    it("everybody in it who is new to comics goes into the registry (68)", async () => {
      const t = await thread("ana", "Rooftops", faces.batman);
      await post(t, "bo", LINE, faces.flash);
      const id = await make("ana", { threads: [t, await thread("ana", "Second", faces.robin)] });
      expect(await db.comicFirstAppearance.count()).toBe(0);
      await runs.submitRun(people.ana, id);
      await runs.publishRun(id);
      const [one, two] = (await run(id)).issues;
      const first = async (c: string) => (await db.comicFirstAppearance.findUnique({ where: { characterId: c } }))?.issueId;
      expect([await first(faces.batman), await first(faces.flash), await first(faces.robin)]).toEqual([one.id, one.id, two.id]);
      expect((await read.firstAppearance(faces.flash, null))?.runTitle).toBe("The Long Night");
      expect((await read.firstAppearances(null, { q: "flash" })).rows.map((r) => r.character.called)).toEqual(["The Flash"]);
      // A second comic does not take that away, but it is next in line.
      const later = await out("bo", { title: "Speed" });
      expect(await first(faces.flash)).toBe(one.id);
      await runs.deleteRun(people.ana, id);
      expect(await first(faces.flash)).toBe((await run(later)).issues[0].id);
      expect(await first(faces.robin)).toBeUndefined();
      await runs.restoreRun(people.ana, id);
      expect(await first(faces.robin)).toBe(two.id);
      // Somebody who joins the thread later is in the comic too.
      const cat = await db.character.create({ data: { userId: people.ana.id, name: "Selina Kyle", kind: "CANON", backstory: LINE, moderationStatus: "APPROVED", approved: true } });
      await forum.createPost(people.ana, { threadId: t, content: LINE, characterId: cat.id });
      expect(await first(cat.id)).toBe(one.id);
    });
    it("it takes its place on the Time Stream and in the news, once", async () => {
      const id = await out();
      const events = await db.timelineEvent.findMany({ where: { runId: id }, include: { era: true } });
      expect(events.map((e) => [e.title, e.type, e.moderationStatus, e.era.protected, e.characterIds])).toEqual([["The Long Night", "RUN_EVENT", "APPROVED", true, [faces.batman]]]);
      expect(await db.pulsePost.count({ where: { comicRunId: id } })).toBe(1);
      await runs.sendBackRun(id, "One more look.");
      expect(await db.timelineEvent.count({ where: { runId: id } })).toBe(0);
      await runs.submitRun(people.ana, id);
      await runs.publishRun(id);
      expect(await db.timelineEvent.count({ where: { runId: id } })).toBe(1);
      expect(await db.pulsePost.count({ where: { comicRunId: id } })).toBe(1);
    });
    it("readers who pull it hear about every new issue (62, 67)", async () => {
      const id = await out();
      expect(await orders.togglePull(people.bo, id)).toEqual({ pulling: true });
      await add("ana", id, await thread("ana", "Second", faces.batman));
      expect((await notesOf("bo")).some((n) => n.startsWith("The Long Night #2 is out"))).toBe(true);
      const [pull] = await read.pullList(people.bo);
      expect([pull.id, pull.newest.map((n) => n.issueNumber)]).toEqual([id, [2, 1]]);
      expect(await orders.togglePull(people.bo, id)).toEqual({ pulling: false });
      await refused(orders.togglePull(people.bo, await make("ana", { title: "Draft" })), 404);
    });
    it("points at the boss who was beaten in it", async () => {
      const id = await out();
      const { threadId } = (await run(id)).issues[0];
      const encounter = await db.encounter.create({ data: { threadId, kind: "BOSS", status: "ENDED" } });
      await db.bossFight.create({ data: { encounterId: encounter.id, nemesisName: "Lex Luthor", ownerId: people.bo.id, tier: "ELITE", file: {}, seats: 3, hours: 24, outcome: "HEROES", settledAt: new Date() } });
      const page = await read.getRun(id, null);
      expect(page && !page.gate && page.issues[0].bosses.map((b) => [b.nemesisName, b.outcome])).toEqual([["Lex Luthor", "HEROES"]]);
    });
  });

  describe("comics for adults only (21)", () => {
    it("stay out of every list until somebody says that they are 18", async () => {
      const id = await out("ana", { codeRating: "ADULTS_ONLY" });
      expect(await rack(null)).toEqual([]);
      expect((await read.listRuns(people.bo)).held).toBe(1);
      expect(await read.getRun(id, people.bo)).toMatchObject({ gate: true });
      expect(await read.readIssue(await issueOf(id), people.bo)).toBe("adult");
      expect((await read.firstAppearances(people.bo)).rows).toEqual([]);
      expect((await weave.getWeave(people.bo)).nodes).toEqual([]);
      await refused(orders.togglePull(people.bo, id), 403, /18 or older/);
      await refused(letters.writeLetter(people.bo, id, { subject: null, body: "Let me in, please.", issueId: null }), 403);
      // Not in the news, and not told in full on the Time Stream.
      expect(await db.pulsePost.count({ where: { comicRunId: id } })).toBe(0);
      expect((await db.timelineEvent.findFirstOrThrow({ where: { runId: id } })).description).not.toMatch(/stealing the hours/);
      await access.confirmAdult(people.bo);
      expect(await rack("bo")).toEqual([id]);
      expect(await read.getRun(id, people.bo)).toMatchObject({ gate: false });
      expect((await weave.getWeave(people.bo)).nodes.map((n) => n.id)).toEqual([id]);
    });
  });

  describe("covers", () => {
    it("are printed, and printed again when what is on them changes (13, 15, 16, 19, 20)", async () => {
      const id = await make("ana");
      const { coverId } = await run(id);
      const first = await print.printCover(coverId!);
      expect(first).toMatch(/^\/api\/files\/.*\.webp$/);
      expect(await print.printCover(coverId!)).toBe(first);
      await inside.saveInterior(people.ana, id, { dress: { ...interior.DEFAULT_DRESS, price: "35 CENTS" } });
      const second = await print.printCover(coverId!);
      expect(second).not.toBe(first);
      await runs.updateRun(people.ana, id, { codeRating: "MATURE" });
      expect(await print.printCover(coverId!)).not.toBe(second);
      const row = await db.comicCover.findUniqueOrThrow({ where: { id: coverId! } });
      await covers.updateCover(people.ana, coverId!, schemas.coverInput.parse({ name: row.name, layout: "MODERN", design: design.fromTemplate("MODERN", { title: "The Long Night" }), artId: null, runId: id }));
      const after = await db.comicCover.findUniqueOrThrow({ where: { id: coverId! } });
      expect([after.layout, Object.keys(after.layersJson as object).length]).toEqual(["MODERN", 11]);
    });
    it("let the cover out together with its comic", async () => {
      const id = await make("ana", { threads: [await thread("ana", "Night one", faces.batman)] });
      const art = await pictures.addPicture(people.ana, await paper(), "COVER", "Rain");
      const other = await pictures.addPicture(people.ana, await paper(), "PIN_UP", "Fog");
      await runs.updateRun(people.ana, id, { coverId: await cover("ana", { runId: id, artId: art.id }) });
      await runs.submitRun(people.ana, id);
      expect((await desk.comicQueue(5, people.mod)).runs[0].cover?.waiting).toBe(true);
      await moderation.review(people.mod, { targetType: "COMIC_RUN", targetId: id, action: "APPROVE" });
      expect((await read.listRuns(null)).runs[0].cover?.waiting).toBe(false);
      expect((await db.comicPicture.findUniqueOrThrow({ where: { id: other.id } })).moderationStatus).toBe("PENDING");
    });
    it("show art only once a moderator has seen it (14)", async () => {
      const id = await out();
      await refused(pictures.addPicture(people.ana, await paper(300, 300), "COVER"), 422, /needs at least 650/);
      const art = await pictures.addPicture(people.ana, await paper(), "COVER", "Rain");
      expect(art.status).toBe("PENDING");
      const withArt = await cover("ana", { runId: id, artId: art.id });
      await runs.updateRun(people.ana, id, { coverId: withArt });
      const seen = async (who: Name | null) => (await read.listRuns(who && people[who])).runs[0].cover;
      expect([(await seen("ana"))?.waiting, await seen("bo"), await seen(null)]).toEqual([true, null, null]);
      expect((await desk.comicsWaiting()).comicArt).toBe(1);
      expect(await moderation.review(people.mod, { targetType: "COMIC_COVER", targetId: art.id, action: "APPROVE" })).toMatchObject({ coins: 20 });
      expect((await seen(null))?.src).toMatch(/webp$/);
      expect((await notesOf("ana")).some((n) => /Approved: a picture for your comics/.test(n))).toBe(true);
      // Changing their mind about it brings a moderator nothing.
      expect(await moderation.review(people.mod, { targetType: "COMIC_COVER", targetId: art.id, action: "DENY", comment: "Not ours." })).toMatchObject({ coins: 0 });
      expect(await seen(null)).toBeNull();
      await refused(covers.createCover(people.ana, schemas.newCoverSchema.parse({ name: "x", layout: "SILVER", design: design.fromTemplate("SILVER", { title: "x" }), artId: art.id, runId: null })), 409, /sent that picture back/);
      await refused(cover("bo", { artId: art.id }), 404);
      await trusted("bo");
      expect((await pictures.addPicture(people.bo, await paper(), "COVER")).status).toBe("APPROVED");
    });
    it("hang as variants, on foil if you like (17, 18)", async () => {
      const id = await out();
      const other = await cover("ana", { runId: id });
      await covers.addVariant(people.ana, id, { type: "ALT", label: "The quiet one", coverId: other, finish: null });
      await covers.addVariant(people.ana, id, { type: "FOIL", label: null, coverId: other, finish: null });
      const page = await read.getRun(id, null);
      expect(page && !page.gate && page.variants.map((v) => [v.type, v.finish, v.by])).toEqual([["ALT", null, "ana"], ["FOIL", "silver", "ana"]]);
      await refused(covers.addVariant(people.ana, id, { type: "FOIL", label: null, coverId: other, finish: "gold" }), 403, /from the shop/);
      await refused(covers.addVariant(people.ana, id, { type: "FOIL", label: null, coverId: other, finish: "ice" }), 422);
      const { id: gold } = await db.shopItem.findUniqueOrThrow({ where: { sku: "comic-finish-gold" } });
      await db.inventory.create({ data: { userId: people.ana.id, itemId: gold } });
      await covers.addVariant(people.ana, id, { type: "FOIL", label: null, coverId: other, finish: "gold" });
      await refused(covers.addVariant(people.bo, id, { type: "ALT", label: null, coverId: other, finish: null }), 403);
    });
    it("stay as long as they hang somewhere", async () => {
      const id = await make("ana");
      const { coverId } = await run(id);
      await refused(covers.deleteCover(people.ana, coverId!), 409, /still used for a comic/);
      const spare = await cover("ana");
      await refused(covers.deleteCover(people.bo, spare), 404);
      await covers.deleteCover(people.ana, spare);
      expect(await db.comicCover.count({ where: { id: spare } })).toBe(0);
      await refused(cover("ana", { design: { cast: { ids: [faces.flash], slot: "bottom", shape: "box" } } }), 422, /not in a comic of yours/);
    });
    it("carry an imprint, under the same publisher (22, 76, 77, 78)", async () => {
      const logo = await pictures.addPicture(people.ana, await paper(300, 200), "LOGO");
      const { id: imprint } = await orders.createImprint(people.ana, { name: "Rooftop Press", logoId: logo.id });
      await refused(orders.createImprint(people.ana, { name: "Rooftop Press", logoId: null }), 409);
      const id = await make("ana", { subImprintId: imprint });
      await refused(make("bo", { subImprintId: imprint }), 422, /not one of yours/);
      expect((await read.longBox(people.ana)).imprints.map((i) => [i.name, i.runs, !!i.logo])).toEqual([["Rooftop Press", 1, true]]);
      const facts = async () => print.factsFor(design.fromTemplate("SILVER", { title: "x" }), await db.comicRun.findUniqueOrThrow({ where: { id }, select: print.factsRunSelect }), null, "x");
      expect((await facts()).imprint).toEqual({ name: "Rooftop Press", logo: null });
      await moderation.review(people.mod, { targetType: "COMIC_COVER", targetId: logo.id, action: "APPROVE" });
      expect((await facts()).imprint?.logo?.href).toBe(logo.src);
      const page = await read.getRun(id, people.ana);
      expect(page && !page.gate && [page.publisher, page.imprint?.name]).toEqual(["SKEPSEIS COMICS", "Rooftop Press"]);
      await orders.deleteImprint(people.ana, imprint);
      expect((await run(id)).subImprintId).toBeNull();
    });
    it("lets go of pictures nobody uses, after a week", async () => {
      const spare = await pictures.addPicture(people.ana, await paper(), "COVER");
      const used = await pictures.addPicture(people.ana, await paper(700, 700), "COVER");
      await cover("ana", { artId: used.id });
      expect(await pictures.sweepPictures(new Date(Date.now() + 6 * DAY))).toBe(0);
      expect(await pictures.sweepPictures(new Date(Date.now() + 8 * DAY))).toBe(1);
      expect(await db.comicPicture.findUnique({ where: { id: spare.id } })).toBeNull();
    });
  });

  describe("the inside", () => {
    it("changes one tab at a time, and a house style changes how it looks (23–26, 44)", async () => {
      const id = await make("ana");
      const now = async () => interior.readInterior((await run(id)).interior);
      const start = await now();
      await inside.saveInterior(people.ana, id, { parts: { page: { ...start.page, shape: "WIDESCREEN", grid: "CLASSIC_6", gutter: "thick", border: "double" } } });
      expect((await now()).page).toMatchObject({ shape: "WIDESCREEN", grid: "CLASSIC_6", gutter: "thick", border: "double" });
      expect((await now()).lettering).toEqual(start.lettering);
      await inside.saveInterior(people.ana, id, { parts: { ads: { ...start.ads, on: false } } });
      await inside.saveInterior(people.ana, id, { preset: "SILVER_AGE" });
      const after = await now();
      const silver = interior.PRESETS.find((p) => p.key === "SILVER_AGE")!.config;
      expect([after.page, after.house, after.lettering, after.ads.on]).toEqual([silver.page, silver.house, silver.lettering, false]);
      expect((await run(id)).houseStylePreset).toBe("SILVER_AGE");
      await refused(inside.saveInterior(people.bo, id, { preset: "NOIR" }), 403);
      await refused(inside.saveInterior(people.ana, id, { preset: "NOPE" }), 422);
    });
    it("asks for fonts to be bought, as everywhere else", async () => {
      const { PAID_FONTS } = await import("../fonts");
      const id = await make("ana");
      const { house } = interior.readInterior((await run(id)).interior);
      await refused(inside.saveInterior(people.ana, id, { parts: { house: { ...house, heading: PAID_FONTS[0].key } } }), 403, /from the shop/);
    });
    it("has a splash, a recap, credits, ads, pin-ups and a soapbox (27–32)", async () => {
      await trusted("ana");
      const id = await out();
      await add("ana", id, await thread("ana", "Second", faces.batman), { nextIssueTeaser: "Somebody is on the roof." });
      const [one, two] = (await run(id)).issues.map((i) => i.id);
      const art = await pictures.addPicture(people.ana, await paper(), "SPLASH");
      await inside.saveSplash(people.ana, two, schemas.splashSchema.parse({ pictureId: art.id, caption: "Midnight.", style: "FRAMED", focusX: 20, focusY: 80 }));
      await inside.addPinUp(people.ana, two, { pictureId: art.id, caption: "On patrol", artistCredit: "Ana", pinUpType: "SOLO" });
      await inside.addAd(people.ana, id, { headline: "Buy a hat", body: "Any hat.", pictureId: null, placement: "MID" });
      await inside.saveInterior(people.ana, id, { soapbox: { title: "Hello", body: "Thank you for reading this far.", signature: "Ana", pictureId: null } });
      await inside.addCredit(people.ana, id, { role: "ART", username: "bo", name: null });
      await inside.addCredit(people.ana, id, { role: "LETTERS", username: null, name: "Somebody’s sister" });
      await refused(inside.addCredit(people.ana, id, { role: "ART", username: "nobody-here", name: null }), 422);
      expect(schemas.creditSchema.safeParse({ role: "CATERING", username: "bo" }).success).toBe(false);

      const issue = await read.readIssue(two, null);
      if (!issue || issue === "adult") throw new Error("not readable");
      expect(issue.splash).toMatchObject({ caption: "Midnight.", style: "FRAMED", focusX: 20, focusY: 80 });
      expect(issue.pinUps.map((p) => p.caption)).toEqual(["On patrol"]);
      expect(issue.ads.mid.map((a) => a.headline)).toEqual(["Buy a hat"]);
      expect(issue.soapbox?.signature).toBe("Ana");
      expect(issue.credits.map((c) => [c.role, c.names.map((n) => n.name)])).toEqual([["WRITER", ["ana"]], ["ART", ["bo"]], ["LETTERS", ["Somebody’s sister"]]]);
      expect(issue.recap).toMatchObject({ own: false });
      expect(issue.recap!.text).toMatch(/stealing the hours[\s\S]*Issue #1 left us here/);
      expect(issue.teaser).toBe("Somebody is on the roof.");
      await inside.saveRecap(people.ana, two, { overrideBody: "They lost.", isDisabled: false });
      expect(await read.readIssue(two, null)).toMatchObject({ recap: { text: "They lost.", own: true } });
      await inside.saveRecap(people.ana, two, { overrideBody: null, isDisabled: true });
      expect(await read.readIssue(two, null)).toMatchObject({ recap: null });
      // The first issue has no yesterday, but it does have an ad for the second.
      const first = await read.readIssue(one, null);
      expect(first && first !== "adult" && [first.recap, first.ads.end.map((a) => a.kind), first.next?.number]).toEqual([null, ["next"], 2]);
      expect(issue.ads.end.map((a) => a.kind)).toEqual(["subscribe"]);
    });
    it("holds an ad back until it has been read (30)", async () => {
      const id = await out();
      const { id: ad, moderationStatus } = await inside.addAd(people.ana, id, { headline: "Buy a hat", body: null, pictureId: null, placement: "END" });
      expect(moderationStatus).toBe("PENDING");
      const ads = async (who: Name | null) => {
        const issue = await read.readIssue(await issueOf(id), who && people[who]);
        return issue && issue !== "adult" ? issue.ads.end.filter((a) => a.kind === "custom").length : null;
      };
      expect([await ads(null), await ads("ana")]).toEqual([0, 1]);
      await moderation.review(people.mod, { targetType: "COMIC_AD", targetId: ad, action: "APPROVE" });
      expect(await ads(null)).toBe(1);
      expect((await inside.updateAd(people.ana, ad, { headline: "Buy a hat", body: null, pictureId: null, placement: "BACK" })).moderationStatus).toBe("APPROVED");
      expect((await inside.updateAd(people.ana, ad, { headline: "Buy two hats", body: null, pictureId: null, placement: "BACK" })).moderationStatus).toBe("PENDING");
    });
  });

  describe("reading", () => {
    it("keeps your place in each comic, and knows what you finished (42, 43)", async () => {
      const id = await out();
      await add("ana", id, await thread("ana", "Second", faces.batman));
      const [one, two] = (await run(id)).issues.map((i) => i.id);
      expect(await orders.bookmark(people.bo, { runId: id })).toMatchObject({ issueId: null, read: [] });
      await orders.saveBookmark(people.bo, { runId: id }, { issueId: one, place: 0.4, done: false });
      expect(await orders.bookmark(people.bo, { runId: id })).toMatchObject({ issueId: one, place: 0.4, read: [] });
      await orders.saveBookmark(people.bo, { runId: id }, { issueId: one, place: 1, done: true });
      await orders.saveBookmark(people.bo, { runId: id }, { issueId: two, place: 0, done: false });
      const head = await read.readerHead({ runId: id }, people.bo);
      expect(head && head !== "adult" && [head.issues.map((i) => i.number), head.mark?.issueId, head.mark?.read]).toEqual([[1, 2], two, [one]]);
      expect((await read.keepReading(people.bo, 3)).map((k) => [k.title, k.read, k.of])).toEqual([["The Long Night", 1, 2]]);
      await orders.saveBookmark(people.bo, { runId: id }, { issueId: two, place: 1, done: true });
      expect(await read.keepReading(people.bo, 3)).toEqual([]);
      await refused(orders.saveBookmark(people.bo, { runId: id }, { issueId: await issueOf(await out("bo", { title: "Other" })), place: 0, done: false }), 404);
    });
    it("goes on with the next issue once one is finished", () => {
      const at = (issueId: string | null, place: number, read: string[]) => orders.leftOff(["a", "b", "c"], { issueId, place, read });
      expect(orders.leftOff(["a"], null)).toBeNull();
      expect(at(null, 0, [])).toBeNull();
      expect(at("b", 0.4, ["a"])).toEqual({ issueId: "b", place: 0.4 });
      expect(at("a", 1, ["a"])).toEqual({ issueId: "b", place: 0 });
      expect(at("a", 1, ["a", "b"])).toEqual({ issueId: "c", place: 0 });
      // Reading one again, in the middle of it.
      expect(at("a", 0.5, ["a"])).toEqual({ issueId: "a", place: 0.5 });
      expect(at("c", 1, ["c"])).toEqual({ issueId: "c", place: 1 });
      expect(at("c", 1, ["a", "b", "c"])).toBeNull();
      // It was taken out of the list.
      expect(at("x", 0.5, [])).toBeNull();
    });
    it("hides an issue whose thread was taken down", async () => {
      const id = await out();
      const { threadId, id: issue } = (await run(id)).issues[0];
      await db.post.updateMany({ where: { threadId }, data: { moderationStatus: "DENIED" } });
      expect(await read.readIssue(issue, null)).toBeNull();
      const page = await read.getRun(id, null);
      expect(page && !page.gate && [page.issues.length, page.hidden]).toEqual([0, 1]);
    });
  });

  describe("the letters page", () => {
    const note = { subject: "Page nine", body: "I had to put it down and walk around the room.", issueId: null };
    it("goes from the reader to the maker and into print (45, 46, 47, 48)", async () => {
      const id = await out();
      const { id: letter } = await letters.writeLetter(people.bo, id, note);
      expect((await notesOf("ana")).some((n) => /A letter for "The Long Night"\|bo wrote/.test(n))).toBe(true);
      expect(await letters.printedLetters(id)).toEqual([]);
      await refused(letters.publishLetter(people.bo, letter), 403);
      await refused(letters.publishLetter(people.admin, letter), 403);
      await letters.answerLetter(people.ana, letter, "So did we.");
      expect((await notesOf("bo")).some((n) => /answered your letter\|So did we/.test(n))).toBe(true);
      await letters.publishLetter(people.ana, letter);
      expect((await letters.printedLetters(id)).map((l) => [l.subject, l.response, l.author.username])).toEqual([["Page nine", "So did we.", "bo"]]);
      expect((await notesOf("bo")).some((n) => /Your letter is in/.test(n))).toBe(true);
      const page = await read.readIssue(await issueOf(id), null);
      expect(page && page !== "adult" && page.letters.length).toBe(1);
      await letters.declineLetter(people.ana, letter);
      expect(await letters.printedLetters(id)).toEqual([]);
    });
    it("is closed for drafts, for the maker, and for whoever writes too much (49)", async () => {
      const draft = await make("ana");
      await refused(letters.writeLetter(people.bo, draft, note), 404);
      await refused(letters.writeLetter(people.mod, draft, note), 403, /not out yet/);
      const id = await out();
      await refused(letters.writeLetter(people.ana, id, note), 403, /your own comic/);
      for (let i = 0; i < 3; i++) await letters.writeLetter(people.bo, id, note);
      await refused(letters.writeLetter(people.bo, id, note), 409, /waiting/);
      await runs.updateRun(people.ana, id, { status: "HIATUS" });
      await refused(letters.writeLetter(people.cy, id, note), 403, /at the moment/);
    });
    it("can be reported, and a moderator decides", async () => {
      const id = await out();
      const { id: letter } = await letters.writeLetter(people.bo, id, note);
      await letters.publishLetter(people.ana, letter);
      await letters.reportLetter(people.cy, letter, "This is about me.");
      expect((await desk.comicsWaiting()).comics).toBe(1);
      expect((await desk.comicQueue(10, { id: people.mod.id, role: "MODERATOR" })).letters.map((l) => l.reportNote)).toEqual(["This is about me."]);
      await letters.keepLetter(people.mod, letter);
      expect((await desk.comicsWaiting()).comics).toBe(0);
      await letters.removeLetter(people.mod, letter, "Unkind.");
      expect((await notesOf("bo")).some((n) => /was removed\|Unkind/.test(n))).toBe(true);
      await refused(letters.removeLetter(people.cy, (await letters.writeLetter(people.bo, id, note)).id), 403);
    });
  });

  describe("votes and prizes", () => {
    it("Cover of the Month: one vote each, never for yourself, and the winner is paid once (64, 80)", async () => {
      const [a, b] = [await out("ana"), await out("bo", { title: "Speed" })];
      for (const id of [a, b]) await print.printCover((await run(id)).coverId!);
      const [ca, cb] = [(await run(a)).coverId!, (await run(b)).coverId!];
      const last = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 15));
      await refused(prizes.vote(people.ana, "COVER", ca, false, last), 403, /themselves/);
      await prizes.vote(people.ana, "COVER", cb, false, last);
      await prizes.vote(people.cy, "COVER", cb, false, last);
      expect(await prizes.vote(people.cy, "COVER", ca, false, last)).toEqual({ voted: ca });
      await prizes.vote(people.dee, "COVER", ca, false, last);
      expect(await db.comicVote.count()).toBe(3);
      expect(await prizes.settleMonths()).toBe(1);
      expect(await prizes.settleMonths()).toBe(0);
      const won = await read.lastWinner("COVER", null);
      expect([won?.title, won?.username, won?.votes, !!won?.cover]).toEqual(["The Long Night", "ana", 2, true]);
      expect(await coins("ana")).toBe(50);
      expect(await db.comicAward.count({ where: { userId: people.ana.id, kind: "COVER_OF_THE_MONTH" } })).toBe(1);
      expect((await notesOf("ana")).some((n) => /You won Cover of the Month/.test(n))).toBe(true);
      // It has had its turn, and it stays on the wall.
      await refused(prizes.vote(people.cy, "COVER", ca, false), 404);
      await db.comicRun.update({ where: { id: a }, data: { coverId: null } });
      await refused(covers.deleteCover(people.ana, ca), 409, /Cover of the Month/);
      expect(await prizes.vote(people.cy, "COVER", cb, false)).toEqual({ voted: cb });
      expect(await prizes.vote(people.cy, "COVER", cb, false)).toEqual({ voted: null });
    });
    it("Letter of the Month: ties go to the letter that had its votes first (50)", async () => {
      const id = await out();
      const write = async (who: Name, body: string) => {
        const l = await letters.writeLetter(people[who], id, { subject: body, body: `${body} and nothing but that.`, issueId: null });
        await letters.publishLetter(people.ana, l.id);
        return l.id;
      };
      const [one, two] = [await write("bo", "First"), await write("cy", "Second")];
      const last = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 15);
      await prizes.vote(people.dee, "LETTER", two, false, new Date(last));
      await prizes.vote(people.ana, "LETTER", one, false, new Date(last + DAY));
      await prizes.settleMonths();
      expect((await read.lastWinner("LETTER", null))?.title).toBe("Second");
      expect([await coins("cy"), await coins("bo")]).toEqual([50, 0]);
      expect((await letters.printedLetters(id)).find((l) => l.id === two)?.won).toBe(kinds.monthOf(new Date(last)));
    });
    it("something that left the shelves cannot win", async () => {
      const [a, b] = [await out("ana"), await out("bo", { title: "Speed" })];
      for (const id of [a, b]) await print.printCover((await run(id)).coverId!);
      const last = new Date(Date.now() - 32 * DAY);
      for (const who of ["cy", "dee"] as const) await prizes.vote(people[who], "COVER", (await run(a)).coverId!, false, last);
      await prizes.vote(people.ana, "COVER", (await run(b)).coverId!, false, last);
      await runs.deleteRun(people.ana, a);
      await prizes.settleMonths();
      expect((await read.lastWinner("COVER", null))?.title).toBe("Speed");
    });
    it("No-Prizes: three a month, judged by a moderator, paid once (69, 70)", async () => {
      const id = await out();
      const report = { runId: id, issueId: null, description: "On page three the cape is on the other shoulder.", explanation: "It was a mirror." };
      await refused(prizes.reportError(people.ana, report), 403, /You worked on this/);
      const { id: one } = await prizes.reportError(people.bo, report);
      expect((await desk.comicsWaiting()).noPrizes).toBe(1);
      await prizes.reportError(people.bo, report);
      await prizes.reportError(people.bo, report);
      await refused(prizes.reportError(people.bo, report), 429, /3 a month/);
      await refused(prizes.judgeError(people.cy, one, "VERIFIED", null), 403);
      await moderation.review(people.mod, { targetType: "NO_PRIZE", targetId: one, action: "APPROVE" });
      expect(await coins("bo")).toBe(50);
      await refused(moderation.review(people.mod, { targetType: "NO_PRIZE", targetId: one, action: "APPROVE" }), 409);
      expect(await coins("bo")).toBe(50);
      expect(await db.comicAward.count({ where: { userId: people.bo.id, kind: "NO_PRIZE" } })).toBe(1);
      const hall = await read.noPrizes(null);
      expect([hall.rows.length, hall.best.map((b) => [b.username, b.count])]).toEqual([1, [["bo", 1]]]);
      expect(await prizes.reportError(people.bo, report, new Date(Date.now() + 32 * DAY))).toHaveProperty("id");
    });
    it("the newsstand has room for five (65)", async () => {
      const ids: string[] = [];
      for (let i = 0; i < 6; i++) ids.push(await out("ana", { title: `Book ${i}` }));
      for (const runId of ids.slice(0, 5)) await prizes.addPick(people.mod, { runId, blurb: "You will not put it down." });
      await refused(prizes.addPick(people.mod, { runId: ids[5], blurb: "You will not put it down." }), 409, /room for 5/);
      await refused(prizes.addPick(people.mod, { runId: ids[0], blurb: "You will not put it down." }), 409, /already/);
      const { picks } = await read.newsstand(null);
      expect(picks.map((p) => p.run.title)).toEqual(ids.slice(0, 5).map((_, i) => `Book ${i}`));
      await prizes.removePick(people.mod, picks[0].id);
      expect((await read.newsstand(null)).picks.length).toBe(4);
    });
  });

  describe("reading orders and trade paperbacks", () => {
    it("lead through several comics, and count as finished when everything is read (56, 57, 58, 60)", async () => {
      const [a, b] = [await out("ana"), await out("bo", { title: "Speed" })];
      const [ia, ib] = [await issueOf(a), await issueOf(b)];
      const { id } = await orders.createOrder(people.cy, { title: "The night it all began", description: "Two comics, one night." });
      const { id: first } = await orders.addEntry(people.cy, id, { issueId: ia, note: "Start here." });
      await orders.addEntry(people.cy, id, { issueId: ib, note: null });
      await refused(orders.addEntry(people.cy, id, { issueId: ib, note: null }), 409);
      await refused(orders.addEntry(people.bo, id, { issueId: ib, note: null }), 403);
      await refused(orders.addEntry(people.cy, id, { issueId: (await run(await make("ana", { title: "Draft", threads: [await thread("ana", "Hidden", faces.batman)] }))).issues[0].id, note: null }), 422, /not out/);
      const order = async () => (await read.getOrder(id, people.dee))!;
      expect((await order()).entries.map((e) => [e.runTitle, e.number, e.note])).toEqual([["The Long Night", 1, "Start here."], ["Speed", 1, null]]);
      await orders.saveEntries(people.cy, id, { entries: [{ issueId: ib, note: "Actually, here." }, { issueId: ia, note: null }] });
      expect((await order()).entries.map((e) => e.runTitle)).toEqual(["Speed", "The Long Night"]);
      await orders.saveBookmark(people.dee, { orderId: id }, { issueId: ib, place: 1, done: true });
      expect((await order()).entries.map((e) => e.read)).toEqual([true, false]);
      expect((await read.keepReading(people.dee, 5)).map((k) => [k.title, k.read, k.of])).toEqual([["The night it all began", 1, 2]]);
      // The same issue read in its own comic is another bookmark.
      expect(await orders.bookmark(people.dee, { runId: b })).toMatchObject({ issueId: null });
      expect(first).toBeTruthy();
    });
    it("are voted on, and made official by moderators (59)", async () => {
      const { id } = await orders.createOrder(people.cy, { title: "The night it all began", description: "One comic, one night." });
      await orders.addEntry(people.cy, id, { issueId: await issueOf(await out()), note: null });
      await refused(orders.voteOrder(people.cy, id, true), 403);
      expect(await orders.voteOrder(people.bo, id, true)).toEqual({ up: 1, down: 0, mine: true });
      expect(await orders.voteOrder(people.bo, id, false)).toEqual({ up: 0, down: 1, mine: false });
      expect(await orders.voteOrder(people.bo, id, null)).toEqual({ up: 0, down: 0, mine: null });
      expect((await read.frontOfRack(null)).orders).toEqual([]);
      await orders.markOfficial(people.mod, id, true);
      expect((await read.frontOfRack(null)).orders.map((o) => o.id)).toEqual([id]);
      expect((await notesOf("cy")).some((n) => /is an official reading order/.test(n))).toBe(true);
    });
    it("collect what somebody made, in a book with a volume and no price (71, 72, 74, 75)", async () => {
      const [a, b] = [await out("ana"), await out("ana", { title: "Second Series" })];
      const other = await out("bo", { title: "Speed" });
      const { id } = await orders.createTrade(people.ana, { title: "Nights", subtitle: null, spineText: "NIGHTS", backBlurb: "All of them.", volumeNumber: 2, extras: { pinUps: true, soapbox: false, covers: true } });
      await refused(orders.addTradeEntry(people.ana, id, await issueOf(other)), 422, /make a reading order/);
      await orders.updateTrade(people.ana, id, { issues: [await issueOf(b), await issueOf(a)] });
      await refused(orders.updateTrade(people.bo, id, { title: "Mine" }), 403);
      const book = (await read.getTrade(id, null))!;
      expect([book.entries.map((e) => e.runTitle), book.volumeNumber, book.backBlurb, book.extras.soapbox]).toEqual([["Second Series", "The Long Night"], 2, "All of them.", false]);
      const { layersJson } = await db.comicCover.findUniqueOrThrow({ where: { id: (await db.comicTradePaperback.findUniqueOrThrow({ where: { id } })).coverId! } });
      expect(layersJson).toMatchObject({ book: true, dress: { number: "2" } });
      expect((await read.listTrades(null)).map((t) => t.id)).toEqual([id]);
      expect((await read.longBox(people.ana)).trades.map((t) => t.id)).toEqual([id]);
      const page = await read.getRun(a, null);
      expect(page && !page.gate && page.trades.map((t) => t.title)).toEqual(["Nights"]);
    });
  });

  describe("the rest of the forum", () => {
    it("a thread says which issue it is, and offers itself while it is none (2)", async () => {
      const { comicOfThread } = await import("./around");
      const t = await thread("ana", "Rooftops", faces.batman);
      expect(await comicOfThread(people.ana, { id: t })).toEqual({ issue: null, offer: true });
      // Somebody who did not write in it cannot use it.
      expect((await comicOfThread(people.cy, { id: t })).offer).toBe(false);
      expect((await comicOfThread(null, { id: t })).offer).toBe(false);
      const id = await make("ana", { threads: [t] });
      expect((await comicOfThread(people.ana, { id: t })).issue).toMatchObject({ runId: id, number: 1, draft: true });
      expect((await comicOfThread(people.bo, { id: t })).issue).toBeNull();
      await db.comicRun.update({ where: { id }, data: { status: "SUBMITTED", submittedAt: new Date() } });
      await runs.publishRun(id);
      expect((await comicOfThread(null, { id: t })).issue).toMatchObject({ title: "The Long Night", draft: false, read: `/comics/runs/${id}/read?issue=1` });
      await runs.deleteRun(people.ana, id);
      expect(await comicOfThread(people.ana, { id: t })).toEqual({ issue: null, offer: true });
    });
    it("one for adults is not named to anybody who has not said that they are", async () => {
      const { comicOfThread, comicOfEvent, comicsOf } = await import("./around");
      const id = await out("ana", { codeRating: "ADULTS_ONLY" });
      const { threadId } = await db.comicIssue.findFirstOrThrow({ where: { runId: id } });
      expect((await comicOfThread(people.bo, { id: threadId })).issue).toBeNull();
      expect((await comicOfThread(people.ana, { id: threadId })).issue).not.toBeNull();
      expect(await comicOfEvent(null, { runId: id, threadId })).toBeNull();
      expect((await comicsOf(people.ana.id, people.bo)).runs).toEqual([]);
      await access.confirmAdult(people.bo);
      expect((await comicsOf(people.ana.id, { ...people.bo })).runs.map((r) => r.id)).toEqual([id]);
    });
    it("its event on the Time Stream leads to it, and so does one that tells the same thread", async () => {
      const { comicOfEvent } = await import("./around");
      const id = await out("ana");
      const { threadId } = await db.comicIssue.findFirstOrThrow({ where: { runId: id } });
      expect(await comicOfEvent(null, { runId: id, threadId: null })).toEqual({ title: "The Long Night", href: `/comics/runs/${id}` });
      expect(await comicOfEvent(null, { runId: null, threadId })).toEqual({ title: "The Long Night #1", href: `/comics/runs/${id}/read?issue=1` });
      expect(await comicOfEvent(null, { runId: null, threadId: null })).toBeNull();
    });
    it("the front page shows the winner of last month and what is new, once each (80)", async () => {
      const { comicsForHome } = await import("./around");
      const [first, second] = [await out("ana"), await out("bo", { title: "Second" })];
      const { coverId } = await run(first);
      const now = new Date();
      const month = kinds.monthBefore(kinds.monthOf(now));
      expect((await comicsForHome(null)).winner).toBeNull();
      await db.comicWinner.create({ data: { kind: "COVER", month, coverId, title: "The Long Night", username: "ana", runId: first, votes: 3 } });
      await db.comicCover.update({ where: { id: coverId! }, data: { print: "/api/files/test.webp" } });
      const home = await comicsForHome(null);
      expect([home.winner?.runId, home.fresh.map((r) => r.id)]).toEqual([first, [second]]);
      // A month later it has had its time.
      expect((await comicsForHome(null, new Date(now.getTime() + 32 * DAY))).winner).toBeNull();
    });
    it("a finish that goes back leaves its covers on the plain one", async () => {
      const { refund } = await import("../purchases");
      const { buyItem } = await import("../economy");
      const { FINISHES } = await import("./finishes");
      const gold = FINISHES.find((f) => f.key === "gold")!;
      const item = await db.shopItem.upsert({ where: { sku: gold.sku }, update: {}, create: { sku: gold.sku, name: gold.name, description: gold.about, type: "COSMETIC", cosmeticType: "COMIC", cost: 200, design: { finish: "gold" } } });
      await db.user.update({ where: { id: people.ana.id }, data: { coins: 500 } });
      const id = await out("ana");
      const { coverId } = await run(id);
      const input = schemas.variantSchema.parse({ type: "FOIL", coverId, finish: "gold" });
      await refused(covers.addVariant(people.ana, id, input), 403, /shop/);
      await buyItem(people.ana.id, { itemId: item.id });
      expect(await coins("ana")).toBe(300);
      await covers.addVariant(people.ana, id, input);
      const purchase = await db.purchase.findFirstOrThrow({ where: { userId: people.ana.id } });
      await refund(people.ana.id, purchase.id, 200);
      expect(await coins("ana")).toBe(500);
      expect((await db.comicVariant.findFirstOrThrow({ where: { runId: id } })).finish).toBe("silver");
    });
  });

  describe("the weave and the rack", () => {
    it("ties comics together by people, history, teams and crossovers (51, 53)", async () => {
      const a = await out("ana", { faction: "gotham-knights" });
      const b = await out("ana", { title: "Second Series", faction: "gotham-knights" });
      const c = await out("bo", { title: "Speed", crossovers: [a] });
      const era = await db.timelineEra.findFirstOrThrow({ where: { protected: true } });
      await db.timelineEvent.create({ data: { eraId: era.id, title: "The race", description: LINE, sortOrder: 1, authorId: people.ana.id, characterIds: [faces.batman, faces.flash], moderationStatus: "APPROVED" } });
      weave.reweave();
      const w = await weave.getWeave(null);
      expect(w.nodes.map((n) => n.id).sort()).toEqual([a, b, c].sort());
      const edge = (x: string, y: string) => w.edges.find((e) => [e.a, e.b].sort().join() === [x, y].sort().join());
      expect(edge(a, b)).toMatchObject({ cast: ["Batman"], faction: true, crossover: false });
      expect(edge(a, c)).toMatchObject({ cast: [], events: ["The race"], faction: false, crossover: true });
      expect(w.factions.map((f) => f.slug)).toEqual(["gotham-knights"]);
      expect(w.nodes.every((n) => n.eras.includes(era.id))).toBe(true);
      await runs.deleteRun(people.ana, b);
      expect((await weave.getWeave(null)).nodes.length).toBe(2);
      // A comic on hiatus has left the weave, but not the rack.
      await db.comicRun.update({ where: { id: c }, data: { status: "HIATUS" } });
      weave.reweave();
      expect((await weave.getWeave(null)).nodes.map((n) => n.id)).toEqual([a]);
    });
    it("is sorted and filtered (61, 63, 66)", async () => {
      const a = await out("ana", { title: "Arkham", genres: ["Horror"], faction: "gotham-knights", threads: [] });
      const b = await out("bo", { title: "Bolt", type: "ANNUAL" });
      await orders.togglePull(people.cy, a);
      expect(await rack(null)).toEqual([b, a]);
      expect(await rack(null, { sort: "title" })).toEqual([a, b]);
      expect(await rack(null, { sort: "popular" })).toEqual([a, b]);
      expect(await rack(null, { genre: "Horror" })).toEqual([a]);
      expect(await rack(null, { type: "ANNUAL" })).toEqual([b]);
      expect(await rack(null, { faction: "gotham-knights" })).toEqual([a]);
      expect(await rack(null, { q: "bol" })).toEqual([b]);
      expect(await rack(null, { q: "ana" })).toEqual([a]);
      expect((await read.frontOfRack(null)).annuals.map((r) => r.id)).toEqual([b]);
      await add("ana", a, await thread("ana", "Second", faces.batman));
      expect(await rack(null)).toEqual([a, b]);
    });
    it("knows the six house styles, exactly as they are in the code", async () => {
      const rows = await db.comicInteriorPreset.findMany({ orderBy: { order: "asc" } });
      expect(rows.map((r) => [r.key, r.name, r.order, r.config])).toEqual(presets.presetRows.map((p) => [p.key, p.name, p.order, p.config]));
      const { COMIC_STOCK } = await import("./finishes");
      const stock = await db.shopItem.findMany({ where: { cosmeticType: "COMIC" }, orderBy: { cost: "asc" } });
      expect(stock.map((s) => [s.sku, s.name, s.cost, s.design]).sort()).toEqual(COMIC_STOCK.map((s) => [s.sku, s.name, s.cost, s.design]).sort());
      // The shop shows them, and nobody has published anything yet.
      expect(await db.comicRun.count()).toBe(0);
    });
  });
});
