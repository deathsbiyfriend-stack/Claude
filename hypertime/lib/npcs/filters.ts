import type { Prisma } from "../../generated/prisma/client";

/** NPCs whose player is banned for good. Nobody looks after them, so they are out of sight until an admin hands them to somebody. */
export const ADRIFT = { isNpc: true, isSystemNpc: false, droppedAt: null, user: { bans: { some: { liftedAt: null, until: null } } } } satisfies Prisma.CharacterWhereInput;

/** Whoever belongs in a public list. */
export const ON_SHOW = { approved: true, NOT: ADRIFT } satisfies Prisma.CharacterWhereInput;

/** Whom this player may write, fight and make history as: their own, and the forum's NPCs. */
export const mayPlay = (userId: string) => ({ OR: [{ userId, isSystemNpc: false }, { isSystemNpc: true }] }) satisfies Prisma.CharacterWhereInput;

/** Whom they may edit, dress up and delete. Any member of staff looks after the forum's NPCs. */
export const mayKeep = (viewer: { id: string; role: string }) => (viewer.role === "USER" ? { userId: viewer.id, isSystemNpc: false } : { OR: [{ userId: viewer.id }, { isSystemNpc: true }] }) satisfies Prisma.CharacterWhereInput;
