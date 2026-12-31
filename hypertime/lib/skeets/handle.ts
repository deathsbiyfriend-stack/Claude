/** How the website reaches the bot. Both run in one process, but Next.js bundles its own copy of every module. */
export type Check = { ok: boolean; label: string; fix?: string };
/** `fault` is why he cannot sign in, in words for an admin. */
export type Report = { online: boolean; fault: string | null; server: string | null; invite: string | null; /** Whether Discord tells him who joins and who boosts. */ arrivals: boolean; checks: Check[] };

/** A choice in his role menus and the role behind it. `people` is null when Discord did not say. */
export type RoleRow = {
  choice: string;
  emoji: string | null;
  /** Staff do not want it in the menu. */
  leftOut: boolean;
  role: { id: string; name: string; people: number | null } | null;
  /** Why he cannot hand that role out. */
  wrong: string | null;
  /** Other roles in the server for the same thing, with the channels that have rules for them. */
  doubles: { id: string; name: string; people: number | null; rooms: string[] }[];
};
export type RoleDesk = {
  /** He may make a role for a choice that has none. */
  making: boolean;
  groups: { label: string; rows: RoleRow[] }[];
  /** Roles nothing uses yet. */
  free: { id: string; name: string }[];
  tooHigh: string[];
  teams: { all: number; ready: number };
};
/** The two sides have their own copy of every class, so what went wrong travels as words. */
export type RoleDone = { error?: string; role?: string; moved?: number };

export type Skeets = {
  wake: () => void;
  report: () => Promise<Report>;
  roleDesk: () => Promise<RoleDesk | null>;
  /** `to` is a role's id, "new" or "none". */
  putRole: (choice: string, to: string) => Promise<RoleDone>;
  foldRole: (choice: string, from: string, by: string) => Promise<RoleDone>;
  letMake: (making: boolean) => Promise<RoleDone>;
};

const holder = globalThis as unknown as { skeets?: Skeets };

export const setSkeets = (skeets: Skeets | undefined) => void (holder.skeets = skeets);
export const getSkeets = () => holder.skeets;

/** Something changed that Discord may want to hear about. Does nothing while the bot is off. */
export const wakeSkeets = () => holder.skeets?.wake();

export const skeetsEnabled = () => Boolean(process.env.DISCORD_BOT_TOKEN);
