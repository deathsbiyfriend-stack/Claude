import { z } from "zod";
import { Prisma } from "../../generated/prisma/client";
import { ApiError } from "../api";
import { db, type Tx } from "../db";
import type { Viewer } from "../roles";
import { byPlace } from "../teams";
import { handleFrom, HANDLE_RULE, normalizeHandle, withNumber } from "./handles";
import { dropImages } from "./images";
import { HEX, PAID_SKINS, SKIN_KEYS, mayWear, skinOf, wornSkin } from "./skins";
import { phoneSettings, readPhoneSettings } from "./state";
import { faceSelect, pictureSelect, toFace, toPicture, type Mine, type Unread } from "./view";
import { LIMITS } from "./words";

/** A character keeps their phone for as long as they are in play. Having their sheet read again does not switch it off. */
const IN_PLAY = { claimedAs: { not: null }, droppedAt: null } satisfies Prisma.CharacterWhereInput;
/** The phones somebody may pick up: those of their characters, and for admins the news desks too. */
export const heldBy = (viewer: Pick<Viewer, "id" | "role">): Prisma.PhoneAccountWhereInput => ({ closedAt: null, OR: [{ character: { userId: viewer.id, ...IN_PLAY } }, ...(viewer.role === "ADMIN" ? [{ characterId: null }] : [])] });

/** One phone in somebody's hand. */
export type Me = { id: string; userId: string; viewer: Viewer; handle: string; name: string; characterId: string | null };

// ---- Getting a phone, and giving it back

const taken = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/** The first handle that is still free: nightwing, nightwing_2 and so on. `save` fails when somebody takes it in the same moment. */
async function claimHandle(start: string, save: (handle: string) => Promise<unknown>) {
  for (let n = 1; n < 1000; n++) {
    const handle = withNumber(start, n);
    const [reserved, held] = await Promise.all([db.reservedHandle.count({ where: { handleNorm: handle } }), db.phoneAccount.count({ where: { handleNorm: handle } })]);
    if (reserved + held > 0) continue;
    try {
      await save(handle);
      return handle;
    } catch (e) {
      if (!taken(e)) throw e;
    }
  }
  throw new Error(`No handle left for ${start}`);
}

/**
 * Brings one character's phone in line with the character. In play, they have one: a new one, or their old one switched on
 * again. Otherwise it is switched off, and its handle is free for whoever plays them next. Safe to call at any time.
 */
export async function settlePhone(characterId: string) {
  const character = await db.character.findUnique({ where: { id: characterId }, select: { id: true, name: true, alias: true, claimedAs: true, droppedAt: true, phone: { select: { id: true, handle: true, closedAt: true } } } });
  if (!character) return;
  const inPlay = character.claimedAs !== null && character.droppedAt === null;
  const { phone } = character;
  if (inPlay && !phone) {
    const name = (character.alias || character.name).slice(0, LIMITS.name);
    const desks = await db.phoneAccount.findMany({ where: { characterId: null, closedAt: null }, select: { id: true } });
    // Another copy of this may get there first. Then the character has a phone, which is all we wanted.
    await claimHandle(handleFrom(name, character.id), async (handle) => {
      if (await db.phoneAccount.count({ where: { characterId } })) return;
      await db.phoneAccount.create({ data: { characterId, handle, handleNorm: handle, displayName: name, following: { create: desks.map((d) => ({ followingId: d.id })) } } });
    });
  } else if (inPlay && phone?.closedAt) {
    await claimHandle(phone.handle, (handle) => db.phoneAccount.update({ where: { id: phone.id }, data: { handle, handleNorm: handle, closedAt: null } }));
  } else if (!inPlay && phone && !phone.closedAt) {
    await db.phoneAccount.update({ where: { id: phone.id }, data: { handleNorm: null, closedAt: new Date(), heldBy: { set: [] } } });
    const { leaveEveryGroup } = await import("./groups");
    await leaveEveryGroup(phone.id);
  }
}

/** Looks after whoever was missed: everybody already in play on the day the phone arrived, most of all. */
export async function settlePhones() {
  const waiting = await db.character.findMany({
    where: { OR: [{ ...IN_PLAY, OR: [{ phone: null }, { phone: { closedAt: { not: null } } }] }, { NOT: IN_PLAY, phone: { closedAt: null } }] },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  for (const { id } of waiting) await settlePhone(id);
  return waiting.length;
}

// ---- Your phones

const mineSelect = {
  ...faceSelect,
  bio: true, isPrivate: true, handleChanged: true, settings: true, skinKey: true, accentColor: true,
  wallpaper: { select: pictureSelect },
  character: {
    select: {
      portraitUrl: true,
      memberships: { orderBy: byPlace, take: 1, select: { faction: { select: { name: true, slug: true, color: true } } } },
      combatants: { where: { encounter: { status: "ACTIVE" } }, take: 1, orderBy: { encounter: { updatedAt: "desc" } }, select: { energy: true, maxEnergy: true } },
    },
  },
} satisfies Prisma.PhoneAccountSelect;

export async function skinsOwned(userId: string, tx: Tx | typeof db = db): Promise<Set<string>> {
  return new Set((await tx.inventory.findMany({ where: { userId, item: { cosmeticType: "PHONE" } }, select: { item: { select: { sku: true } } } })).map((i) => i.item.sku));
}

/** What nobody has looked at yet, for each account. */
export async function unreadOf(ids: string[]): Promise<Map<string, Unread>> {
  const counts = new Map(ids.map((id) => [id, { pulse: 0, messages: 0 }]));
  if (ids.length === 0) return counts;
  const [notes, messages] = await Promise.all([
    db.phoneNotification.groupBy({ by: ["accountId"], where: { accountId: { in: ids }, readAt: null, type: { not: "DM" } }, _count: { _all: true } }),
    db.$queryRaw<{ id: string; n: bigint }[]>`
      SELECT p."accountId"::text AS id, count(*) AS n FROM phone_dm_participants p JOIN phone_messages m ON m."threadId" = p."threadId"
      WHERE p."accountId" = ANY(${ids}::uuid[]) AND p."leftAt" IS NULL AND NOT p.muted AND m.type = 'TEXT' AND m."deletedAt" IS NULL AND m."senderId" <> p."accountId" AND m."createdAt" > coalesce(p."lastReadAt", p."joinedAt")
      GROUP BY 1`,
  ]);
  for (const n of notes) counts.get(n.accountId)!.pulse = n._count._all;
  for (const m of messages) counts.get(m.id)!.messages = Number(m.n);
  return counts;
}

export async function minePhones(viewer: Pick<Viewer, "id" | "role" | "boosterTier">): Promise<Mine[]> {
  const [rows, owned] = await Promise.all([db.phoneAccount.findMany({ where: heldBy(viewer), select: mineSelect }), skinsOwned(viewer.id)]);
  const unread = await unreadOf(rows.map((r) => r.id));
  return rows
    .map((r) => {
      const fight = r.character?.combatants[0];
      return {
        ...toFace(r),
        characterId: r.characterId,
        bio: r.bio ?? "",
        isPrivate: r.isPrivate,
        handleChanged: r.handleChanged,
        settings: readPhoneSettings(r.settings),
        skin: wornSkin(r.skinKey, owned, viewer.boosterTier).key,
        accent: r.accentColor,
        wallpaper: r.wallpaper && toPicture(r.wallpaper),
        battery: fight ? Math.round((100 * fight.energy) / Math.max(1, fight.maxEnergy)) : 100,
        fighting: Boolean(fight),
        team: r.character?.memberships[0]?.faction ?? null,
        unread: unread.get(r.id)!,
      };
    })
    .sort((a, b) => Number(a.desk) - Number(b.desk) || a.name.localeCompare(b.name));
}

/** Everything unread on all of somebody's own characters, for the button at the top of the forum. */
export async function unreadForUser(userId: string) {
  const own = await db.phoneAccount.findMany({ where: { closedAt: null, character: { userId, ...IN_PLAY } }, select: { id: true } });
  return [...(await unreadOf(own.map((a) => a.id))).values()].reduce((sum, u) => sum + u.pulse + u.messages, 0);
}

/** Everything the phone needs before it can show its first screen. `as` is whose phone a link was meant for. */
export async function openPhone(viewer: Viewer, as?: string | null) {
  // Somebody may be approved and here before the job that hands out phones has run.
  const without = await db.character.findMany({ where: { userId: viewer.id, ...IN_PLAY, OR: [{ phone: null }, { phone: { closedAt: { not: null } } }] }, select: { id: true } });
  for (const { id } of without) await settlePhone(id);
  const [accounts, { activePhoneId }, desks] = await Promise.all([minePhones(viewer), db.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { activePhoneId: true } }), viewer.role === "ADMIN" ? db.character.count({ where: { userId: viewer.id, ...IN_PLAY } }) : 0]);
  const active = accounts.find((a) => a.id === as) ?? accounts.find((a) => a.id === activePhoneId) ?? accounts.find((a) => !a.desk) ?? accounts[0] ?? null;
  if (active && active.id !== activePhoneId) await db.user.update({ where: { id: viewer.id }, data: { activePhoneId: active.id } });
  return { accounts, activeId: active?.id ?? null, characters: desks };
}

export async function pickUp(viewer: Viewer, accountId: string | null) {
  if (accountId && !(await db.phoneAccount.count({ where: { id: accountId, ...heldBy(viewer) } }))) throw new ApiError(404, "That is not one of your phones.");
  await db.user.update({ where: { id: viewer.id }, data: { activePhoneId: accountId } });
  return { activeId: accountId };
}

// ---- Settings

export const accountPatch = z.object({
  displayName: z.string().trim().min(1, "Your name cannot be empty.").max(LIMITS.name, `Your name can be at most ${LIMITS.name} characters.`).optional(),
  handle: z.string().max(60).optional(),
  bio: z.string().trim().max(LIMITS.bio, `Your bio can be at most ${LIMITS.bio} characters.`).optional(),
  skinKey: z.enum(SKIN_KEYS).optional(),
  accentColor: z.string().regex(HEX, "Pick a colour.").nullable().optional(),
  isPrivate: z.boolean().optional(),
  wallpaper: z.null().optional(),
  settings: phoneSettings.partial().optional(),
});

/** Whether a handle can be had, and if not, who has it. */
export async function checkHandle(raw: string, exceptId?: string) {
  const handle = normalizeHandle(raw);
  if (!handle) return { available: false as const, handle: null, why: HANDLE_RULE };
  const [reserved, held] = await Promise.all([db.reservedHandle.findUnique({ where: { handleNorm: handle } }), db.phoneAccount.findUnique({ where: { handleNorm: handle }, select: { id: true, handle: true, displayName: true } })]);
  if (held?.id === exceptId && held) return { available: true as const, handle };
  if (reserved) return { available: false as const, handle, reserved: true, why: `@${handle} is reserved.` };
  if (held) return { available: false as const, handle, heldBy: { handle: held.handle, displayName: held.displayName }, why: `@${handle} belongs to ${held.displayName}.` };
  return { available: true as const, handle };
}

export async function changeAccount(me: Me, patch: z.output<typeof accountPatch>) {
  const { settings, wallpaper, bio, handle: wanted, skinKey, ...plain } = patch;
  const before = await db.phoneAccount.findUniqueOrThrow({ where: { id: me.id }, select: { handle: true, handleChanged: true, settings: true, wallpaperImageId: true } });
  const data: Prisma.PhoneAccountUpdateInput = { ...plain };
  if (bio !== undefined) data.bio = bio || null;
  if (settings) data.settings = { ...readPhoneSettings(before.settings), ...settings };
  if (skinKey) {
    const skin = skinOf(skinKey)!;
    if (!mayWear(skin, await skinsOwned(me.userId), me.viewer.boosterTier)) throw new ApiError(403, skin.booster ? `${skin.name} is lent to boosters of the highest tier.` : `You do not own the ${skin.name} phone. It is in the shop.`);
    data.skinKey = skinKey;
  }
  if (wanted !== undefined && normalizeHandle(wanted) !== before.handle) {
    if (before.handleChanged) throw new ApiError(409, "Your handle can only be changed once, and you have done that.", { handle: "It can only be changed once." });
    const check = await checkHandle(wanted, me.id);
    if (!check.available) throw new ApiError(check.handle ? 409 : 422, check.why, { handle: check.why });
    Object.assign(data, { handle: check.handle, handleNorm: check.handle, handleChanged: true });
  }
  try {
    // Two tabs at once: only one of them changes the handle.
    const { count } = await db.phoneAccount.updateMany({ where: { id: me.id, ...(data.handleChanged && { handleChanged: false }) }, data: data as Prisma.PhoneAccountUpdateManyMutationInput });
    if (count === 0) throw new ApiError(409, "Your handle can only be changed once, and you have done that.", { handle: "It can only be changed once." });
  } catch (e) {
    if (taken(e)) throw new ApiError(409, "Somebody took that handle a moment ago.", { handle: "Somebody took this a moment ago." });
    throw e;
  }
  if (wallpaper === null && before.wallpaperImageId) await dropImages([before.wallpaperImageId]);
  return (await minePhones(me.viewer)).find((a) => a.id === me.id)!;
}

/** The skins of the phone, and what each one costs somebody who does not have it yet. */
export async function skinShelf(viewer: Pick<Viewer, "id" | "boosterTier">) {
  const [owned, items] = await Promise.all([skinsOwned(viewer.id), db.shopItem.findMany({ where: { sku: { in: PAID_SKINS.map((s) => s.sku) } }, select: { id: true, sku: true, cost: true, available: true } })]);
  return { owned: [...owned], prices: Object.fromEntries(items.filter((i) => i.available).map((i) => [i.sku, { id: i.id, cost: i.cost }])) };
}

/** Puts a new wallpaper up. The one before it goes. */
export async function setWallpaper(me: Me, imageId: string) {
  const { wallpaperImageId: before } = await db.phoneAccount.findUniqueOrThrow({ where: { id: me.id }, select: { wallpaperImageId: true } });
  await db.phoneAccount.update({ where: { id: me.id }, data: { wallpaperImageId: imageId } });
  if (before && before !== imageId) await dropImages([before]);
}
