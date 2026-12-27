/** How the website reaches the bot. Both run in one process, but Next.js bundles its own copy of every module. */
export type Check = { ok: boolean; label: string; fix?: string };
/** `fault` is why he cannot sign in, in words for an admin. */
export type Report = { online: boolean; fault: string | null; server: string | null; invite: string | null; /** Whether Discord tells him who joins and who boosts. */ arrivals: boolean; checks: Check[] };
export type Skeets = { wake: () => void; report: () => Promise<Report> };

const holder = globalThis as unknown as { skeets?: Skeets };

export const setSkeets = (skeets: Skeets | undefined) => void (holder.skeets = skeets);
export const getSkeets = () => holder.skeets;

/** Something changed that Discord may want to hear about. Does nothing while the bot is off. */
export const wakeSkeets = () => holder.skeets?.wake();

export const skeetsEnabled = () => Boolean(process.env.DISCORD_BOT_TOKEN);
