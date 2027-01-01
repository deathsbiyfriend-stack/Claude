import type { Prisma } from "../../generated/prisma/client";

/** Who writes this character in this thread. A forum NPC belongs to whoever wrote as them last. */
export const playerOf = (p: { lastById: string; character: { userId: string; isSystemNpc: boolean } }) => (p.character.isSystemNpc ? p.lastById : p.character.userId);

/** The characters of one player, wherever they are. */
export const partsOf = (userId: string) => ({ OR: [{ character: { userId, isSystemNpc: false, droppedAt: null } }, { lastById: userId, character: { isSystemNpc: true, droppedAt: null } }] }) satisfies Prisma.ThreadParticipantWhereInput;

/** Still in the scene: nobody took them out of it, and somebody still plays them. */
export const STILL_IN = { leftAt: null, character: { droppedAt: null } } satisfies Prisma.ThreadParticipantWhereInput;
export const WHOSE = { characterId: true, lastById: true, lastPostAt: true, character: { select: { name: true, alias: true, userId: true, isSystemNpc: true } } } satisfies Prisma.ThreadParticipantSelect;
