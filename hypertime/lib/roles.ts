import type { Role } from "../generated/prisma/enums";
import type { Settings } from "./settings";

export type Viewer = { id: string; username: string; email: string; role: Role; coins: number; /** How many of those came with a boost: see lib/boosters/purse.ts. */ boostCoins: number; boosterTier: number; avatarUrl: string | null; settings: Settings; needsConfirm: boolean };

export const isMod = (viewer: Pick<Viewer, "role"> | null | undefined) => viewer?.role === "MODERATOR" || viewer?.role === "ADMIN";
