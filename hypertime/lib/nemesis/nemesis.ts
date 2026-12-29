import { ApiError } from "../api";
import { pickStats } from "../attributes";
import { lockPlayer } from "../boosters/purse";
import { toAbilitySpecs } from "../fighters";
import { db, type Tx } from "../db";
import { finishDraft } from "../drafts";
import { queueChanged } from "../notify";
import { trustedWithNpcs } from "../npcs/cast";
import { readWeaknesses } from "../powers";
import type { Viewer } from "../roles";
import { allArenas } from "./arenas";
import { attackNamed, checksOf, fileProblems, readFile, type FileSubject, type ThreatFile } from "./file";
import type { Prisma } from "../../generated/prisma/client";

/** Choosing a character to be the villain, and the threat file that says how they fight. */
export const subjectInclude = { stats: true, abilities: { orderBy: { type: "asc" } } } satisfies Prisma.CharacterInclude;
type SubjectRow = Prisma.CharacterGetPayload<{ include: typeof subjectInclude }>;
const called = (c: { name: string; alias: string | null }) => c.alias || c.name;
export function subjectOf(c: SubjectRow): FileSubject {
  if (!c.stats) throw new ApiError(409, `${called(c)} has no stats.`);
  return { name: called(c), stats: pickStats(c.stats), abilities: toAbilitySpecs(c.abilities), weaknesses: readWeaknesses(c.weaknesses) };
}

type Logged = "NEMESIS_DESIGNATE" | "NEMESIS_UNDESIGNATE" | "NEMESIS_FILE_CREATE" | "NEMESIS_FILE_EDIT" | "NEMESIS_FILE_DELETE";
/** For the staff log. Saving the same file again and again is one line an hour. */
async function note(tx: Tx, viewer: Viewer, characterId: string, action: Logged) {
  const same = { moderatorId: viewer.id, targetType: "CHARACTER", targetId: characterId, action };
  if (action === "NEMESIS_FILE_EDIT" && (await tx.moderationAction.count({ where: { ...same, action: { in: ["NEMESIS_FILE_CREATE", action] }, createdAt: { gt: new Date(Date.now() - 3_600_000) } } })) > 0) return;
  await tx.moderationAction.create({ data: same });
}

/** Makes one of their characters or NPCs the player's Nemesis. Everybody has one at a time. */
export async function designate(viewer: Viewer, input: { characterId: string; replaceCurrent?: boolean }) {
  return db.$transaction(async (tx) => {
    await lockPlayer(tx, viewer.id);
    const c = await tx.character.findUnique({ where: { id: input.characterId } });
    if (!c || (c.userId !== viewer.id && !c.isSystemNpc)) throw new ApiError(404, "Choose one of your characters.");
    if (c.isSystemNpc) throw new ApiError(400, `${called(c)} belongs to the forum, so nobody can make them their Nemesis. Choose a character or an NPC of your own.`);
    if (c.droppedAt) throw new ApiError(400, `${called(c)} is no longer in play.`);
    if (!c.approved || c.moderationStatus !== "APPROVED") throw new ApiError(409, `${called(c)} has to be approved first.`);
    const now = await tx.character.findFirst({ where: { userId: viewer.id, isNemesis: true } });
    if (now?.id === c.id) return { characterId: c.id, isNemesis: true };
    if (now && !input.replaceCurrent) throw new ApiError(409, `${called(now)} is your Nemesis, and everybody has one. Let them stand down first, or have ${called(c)} take their place.`);
    if (now) {
      await tx.character.update({ where: { id: now.id }, data: { isNemesis: false } });
      await note(tx, viewer, now.id, "NEMESIS_UNDESIGNATE");
    }
    await tx.character.update({ where: { id: c.id }, data: { isNemesis: true } });
    await note(tx, viewer, c.id, "NEMESIS_DESIGNATE");
    return { characterId: c.id, isNemesis: true };
  });
}
/** They go back to being anybody. Their file and their record stay, and so does a fight that is going on. */
export async function standDown(viewer: Viewer, characterId?: string) {
  return db.$transaction(async (tx) => {
    await lockPlayer(tx, viewer.id);
    const c = await tx.character.findFirst({ where: { userId: viewer.id, isNemesis: true, id: characterId }, select: { id: true } });
    if (!c) throw new ApiError(409, "They are not your Nemesis.");
    await tx.character.update({ where: { id: c.id }, data: { isNemesis: false } });
    await note(tx, viewer, c.id, "NEMESIS_UNDESIGNATE");
    return { isNemesis: false };
  });
}

/** Somebody's Nemesis with their file, or null. */
export async function nemesisOf(userId: string, tx: Tx | typeof db = db) {
  const c = await tx.character.findFirst({ where: { userId, isNemesis: true }, include: { ...subjectInclude, threatFile: true, bossFights: { where: { outcome: null }, take: 1, select: { id: true, encounter: { select: { threadId: true } } } } } });
  if (!c) return null;
  const { threatFile, bossFights: [open], ...character } = c;
  const subject = subjectOf(character);
  const file = threatFile && readFile(threatFile.file);
  return {
    character: { id: c.id, name: called(c), portraitUrl: c.portraitUrl, isNpc: c.isNpc, approved: c.approved && c.moderationStatus === "APPROVED", wins: c.nemesisWins, losses: c.nemesisLosses },
    subject,
    file,
    status: threatFile?.moderationStatus ?? null,
    modComment: threatFile?.modComment ?? null,
    // Their sheet can change after the file was approved, and an attack it needs may have gone.
    problems: file ? fileProblems(file, subject) : [],
    fight: open ? { id: open.id, threadId: open.encounter.threadId } : null,
  };
}
export type MyNemesis = NonNullable<Awaited<ReturnType<typeof nemesisOf>>>;

/** The file as it is kept: with the names of their attacks spelled the way the sheet spells them, and nothing nobody uses. */
function tidy(file: ThreatFile, who: FileSubject): ThreatFile {
  const name = (n: string) => attackNamed(who.abilities, n)?.name ?? n;
  return {
    ...file,
    telegraph: file.telegraph && name(file.telegraph),
    legendary: file.legendary.map(name),
    phases: file.phases.map((p) => ({ ...p, moves: p.moves && p.moves.length > 0 ? p.moves.map(name) : null, when: p.when?.on === "landed" ? { ...p.when, ability: name(p.when.ability) } : p.when })),
    ways: file.ways.map((w) => (w.how === "riddle" ? { ...w, clues: w.clues.filter(Boolean) } : w)),
  };
}

/** Saves the file. Somebody the forum trusts can use it at once, and everybody else waits for a moderator, after every change. */
export async function saveFile(viewer: Viewer, input: ThreatFile) {
  const done = await db.$transaction(async (tx) => {
    await lockPlayer(tx, viewer.id);
    const c = await tx.character.findFirst({ where: { userId: viewer.id, isNemesis: true }, include: { ...subjectInclude, threatFile: true } });
    if (!c) throw new ApiError(409, "Choose your Nemesis first, on the page of one of your characters.");
    if (!c.approved) throw new ApiError(409, `${called(c)} has to be approved first.`);
    const who = subjectOf(c);
    const problems = fileProblems(input, who);
    const before = c.threatFile && readFile(c.threatFile.file);
    if (input.arena && !(await tx.bossArena.findFirst({ where: { key: input.arena, ...(before?.arena !== input.arena && { hidden: false }) } }))) problems.push({ at: "arena", message: "That arena is not on the list any more." });
    if (problems.length > 0) throw new ApiError(400, problems[0].message, Object.fromEntries(problems.reverse().map((p) => [p.at, p.message])));
    const file = tidy(input, who);
    const status = (await trustedWithNpcs(tx, viewer)) ? ("APPROVED" as const) : ("PENDING" as const);
    const data = { ownerId: viewer.id, tier: file.tier, file: file as unknown as Prisma.InputJsonObject, moderationStatus: status, modComment: null, submittedAt: new Date() };
    await tx.threatFile.upsert({ where: { characterId: c.id }, create: { characterId: c.id, ...data }, update: data });
    await note(tx, viewer, c.id, c.threatFile ? "NEMESIS_FILE_EDIT" : "NEMESIS_FILE_CREATE");
    return { characterId: c.id, status };
  });
  await finishDraft(viewer.id, `threat:${done.characterId}`);
  queueChanged();
  return done;
}

export async function deleteFile(viewer: Viewer) {
  const c = await db.character.findFirst({ where: { userId: viewer.id, isNemesis: true }, select: { id: true, name: true, alias: true, bossFights: { where: { outcome: null }, take: 1, select: { id: true } } } });
  if (!c) throw new ApiError(409, "You have no Nemesis.");
  if (c.bossFights.length > 0) throw new ApiError(409, `${called(c)} has a fight going. The file can go once that is over.`);
  await db.$transaction(async (tx) => {
    const { count } = await tx.threatFile.deleteMany({ where: { characterId: c.id } });
    if (count === 0) throw new ApiError(404, "There is no threat file yet.");
    await note(tx, viewer, c.id, "NEMESIS_FILE_DELETE");
  });
  queueChanged();
}

/** Files a moderator still has to read, boosters first, with every limit checked for them. */
export async function fileQueue(take = 50) {
  const [rows, total] = await Promise.all([
    db.threatFile.findMany({
      where: { moderationStatus: "PENDING", character: { droppedAt: null } },
      orderBy: [{ owner: { boosterTier: "desc" } }, { submittedAt: "asc" }],
      take,
      include: { owner: { select: { id: true, username: true, boosterTier: true } }, character: { include: subjectInclude } },
    }),
    db.threatFile.count({ where: { moderationStatus: "PENDING", character: { droppedAt: null } } }),
  ]);
  const [asked, arenas] = await Promise.all([
    db.moderationAction.findMany({ where: { targetType: "THREAT_FILE", action: "DENY", targetId: { in: rows.map((r) => r.id) } }, orderBy: { createdAt: "desc" }, distinct: ["targetId"], select: { targetId: true, comment: true } }),
    allArenas(),
  ]);
  return {
    total,
    files: rows.map(({ file: raw, character, ...r }) => {
      const [file, subject] = [readFile(raw), subjectOf(character)];
      return {
        id: r.id,
        updatedAt: r.updatedAt,
        submittedAt: r.submittedAt,
        owner: r.owner,
        character: { id: character.id, name: called(character), portraitUrl: character.portraitUrl, isNpc: character.isNpc, total: character.stats!.total, rank: character.stats!.rank },
        subject,
        file,
        arena: arenas.find((a) => a.key === file.arena) ?? null,
        checks: checksOf(file, subject),
        problems: fileProblems(file, subject),
        lastRequest: asked.find((a) => a.targetId === r.id)?.comment ?? null,
      };
    }),
  };
}
export type FileQueue = Awaited<ReturnType<typeof fileQueue>>["files"];
