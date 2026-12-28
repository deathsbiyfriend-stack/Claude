import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ApiError } from "../api";
import { db } from "../db";
import { audit } from "../moderation";
import type { Viewer } from "../roles";
import { HANDLE_RULE, normalizeHandle } from "./handles";
import { readPhoneSwitches, savePhoneSwitches } from "./state";
import { LIMITS } from "./words";

/** The Phone tab of the admin page: the switches, the news desks, the ticks and the handles nobody may take. */
export async function phoneOffice() {
  const [switches, desks, verified, reserved, phones] = await Promise.all([
    readPhoneSwitches(),
    db.phoneAccount.findMany({ where: { characterId: null, closedAt: null }, orderBy: { createdAt: "asc" }, select: { id: true, handle: true, displayName: true, bio: true, _count: { select: { followers: true, posts: true } } } }),
    findPhones({ isVerified: true }),
    db.reservedHandle.findMany({ orderBy: { handleNorm: "asc" }, select: { handleNorm: true, reservedFor: true } }),
    db.phoneAccount.count({ where: { characterId: { not: null }, closedAt: null } }),
  ]);
  return { switches, desks: desks.map(({ _count, ...d }) => ({ ...d, followers: _count.followers, posts: _count.posts })), verified, reserved: reserved.map((r) => ({ handle: r.handleNorm, why: r.reservedFor })), phones };
}
export type PhoneOffice = Awaited<ReturnType<typeof phoneOffice>>;

async function findPhones(where: object) {
  const rows = await db.phoneAccount.findMany({ where: { characterId: { not: null }, closedAt: null, ...where }, orderBy: { handleNorm: "asc" }, take: 30, select: { id: true, handle: true, displayName: true, isVerified: true, handleChanged: true, character: { select: { user: { select: { username: true } } } } } });
  return rows.map(({ character, ...r }) => ({ ...r, player: character!.user.username }));
}
export type PhoneRow = Awaited<ReturnType<typeof findPhones>>[number];
/** By handle, by the name on the phone, or by who plays them. */
export const searchPhones = (q: string) => {
  const has = { contains: q.trim().replace(/^@/, "").slice(0, 60), mode: "insensitive" as const };
  return findPhones({ OR: [{ handle: has }, { displayName: has }, { character: { user: { username: has } } }] });
};

const handle = z.string().transform((s, ctx) => normalizeHandle(s) ?? (ctx.addIssue({ code: "custom", message: HANDLE_RULE }), z.NEVER));
const about = { name: z.string().trim().min(2, "Give it a name.").max(LIMITS.name), bio: z.string().trim().max(LIMITS.bio).default("") };
export const officeSchema = z.discriminatedUnion("do", [
  z.object({ do: z.literal("switch"), readFirst: z.boolean().optional(), newsroom: z.boolean().optional() }),
  z.object({ do: z.literal("verify"), id: z.uuid(), on: z.boolean() }),
  z.object({ do: z.literal("rename"), id: z.uuid() }),
  z.object({ do: z.literal("reserve"), handle, why: z.string().trim().max(80).default("") }),
  z.object({ do: z.literal("release"), handle }),
  z.object({ do: z.literal("desk"), handle, ...about }),
  z.object({ do: z.literal("deskEdit"), id: z.uuid(), ...about }),
  z.object({ do: z.literal("deskClose"), id: z.uuid() }),
]);

export async function runOffice(admin: Viewer, input: z.output<typeof officeSchema>) {
  const log = (action: string, targetId: string, comment?: string) => audit(admin.id, { targetType: "PHONE_ACCOUNT", targetId, action, comment });
  if (input.do === "switch") {
    const { readFirst, newsroom } = input;
    await savePhoneSwitches({ ...(readFirst !== undefined && { readFirst }), ...(newsroom !== undefined && { newsroom }) });
  } else if (input.do === "verify") {
    const { count } = await db.phoneAccount.updateMany({ where: { id: input.id, characterId: { not: null }, isVerified: !input.on }, data: { isVerified: input.on } });
    if (count > 0) await log(input.on ? "PHONE_VERIFY" : "PHONE_UNVERIFY", input.id);
  } else if (input.do === "rename") {
    await db.phoneAccount.updateMany({ where: { id: input.id }, data: { handleChanged: false } });
  } else if (input.do === "reserve") {
    const held = await db.phoneAccount.findUnique({ where: { handleNorm: input.handle }, select: { displayName: true } });
    if (held) throw new ApiError(409, `${held.displayName} has @${input.handle} already.`, { handle: `${held.displayName} has @${input.handle} already.` });
    const { count } = await db.reservedHandle.createMany({ data: [{ handleNorm: input.handle, reservedFor: input.why || null }], skipDuplicates: true });
    if (count === 0) throw new ApiError(409, "That handle is on the list already.", { handle: "It is on the list already." });
    await log("PHONE_RESERVE", randomUUID(), `@${input.handle}`);
  } else if (input.do === "release") {
    if (await db.phoneAccount.count({ where: { handleNorm: input.handle, characterId: null } })) throw new ApiError(409, "A news desk has that handle.");
    const { count } = await db.reservedHandle.deleteMany({ where: { handleNorm: input.handle } });
    if (count > 0) await log("PHONE_RELEASE", randomUUID(), `@${input.handle}`);
  } else if (input.do === "desk") {
    const held = await db.phoneAccount.findUnique({ where: { handleNorm: input.handle }, select: { displayName: true } });
    if (held) throw new ApiError(409, `${held.displayName} has @${input.handle} already.`, { handle: `${held.displayName} has @${input.handle} already.` });
    const desk = await db.$transaction(async (tx) => {
      await tx.reservedHandle.createMany({ data: [{ handleNorm: input.handle, reservedFor: input.name }], skipDuplicates: true });
      return tx.phoneAccount.create({ data: { handle: input.handle, handleNorm: input.handle, displayName: input.name, bio: input.bio || null, isVerified: true } });
    });
    await log("PHONE_DESK", desk.id);
  } else {
    const desk = await db.phoneAccount.findFirst({ where: { id: input.id, characterId: null, closedAt: null }, select: { id: true, handle: true } });
    if (!desk) throw new ApiError(404, "That news desk is gone.");
    if (input.do === "deskEdit") await db.phoneAccount.update({ where: { id: desk.id }, data: { displayName: input.name, bio: input.bio || null } });
    else {
      await db.user.updateMany({ where: { activePhoneId: desk.id }, data: { activePhoneId: null } });
      await db.phoneAccount.update({ where: { id: desk.id }, data: { closedAt: new Date(), handleNorm: null } });
    }
    await log(input.do === "deskEdit" ? "PHONE_DESK_EDIT" : "PHONE_DESK_CLOSE", desk.id);
  }
  return phoneOffice();
}
