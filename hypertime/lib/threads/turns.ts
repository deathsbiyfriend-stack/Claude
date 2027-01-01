/** Whose turn it is in a story, and how a story ends. Nothing here touches the database, so the pages can use it too. */

export const TURNS = ["needs_response", "waiting_on", "caught_up", "locked"] as const;
export type Turn = (typeof TURNS)[number];

export const TURN: Record<Turn, { label: string; /** As a heading over several threads. */ heading: string; title: string }> = {
  needs_response: { label: "Your turn", heading: "Your turn", title: "Somebody has written since you last did" },
  waiting_on: { label: "Their turn", heading: "Their turn", title: "You wrote last, so the others are up" },
  caught_up: { label: "Caught up", heading: "Caught up", title: "Nobody else is writing in this one" },
  locked: { label: "Locked", heading: "Locked", title: "This story is closed" },
};

/** One character in one thread. */
export type Role = { /** Who writes them there. */ playerId: string; /** Their player took them out, or gave them up. */ out: boolean };

/**
 * It is somebody's turn when another player has written in character since they last did. Two characters of the same
 * player never wait for each other, and words out of character move nothing.
 */
export function turnOf(me: Role, cast: Role[], newPosts: number, locked: boolean): Turn {
  if (locked) return "locked";
  if (newPosts > 0) return "needs_response";
  return others(me, cast).length > 0 ? "waiting_on" : "caught_up";
}

/** The people on the other side of a scene, as long as they are still in it. */
export const others = <R extends Role>(me: Role, cast: R[]) => cast.filter((r) => !r.out && r.playerId !== me.playerId);

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "Starfire", "Starfire and Cyborg", "Starfire, Cyborg and 3 more". */
export function inWords(names: string[], most = 3) {
  const shown = names.length > most ? [...names.slice(0, most - 1), `${names.length - most + 1} more`] : names;
  return shown.length < 2 ? (shown[0] ?? "") : `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
}

// ---- Endings

export const ENDINGS = ["THE_END", "CONTINUED"] as const;
export type Ending = (typeof ENDINGS)[number];
export const ENDING: Record<Ending, { words: string; hint: string }> = {
  THE_END: { words: "The end", hint: "This story is told." },
  CONTINUED: { words: "To be continued", hint: "There will be another thread. You can start it from here, and the two are linked." },
};
export const CLOSING_LIMIT = 200;
/** How long an author can take back their own lock. */
export const REOPEN_HOURS = 24;

export type LockedHow = "AUTHOR" | "STAFF" | "QUIET";
type Locked = { locked: boolean; lockedHow: string | null; lockedById: string | null; lockedAt: Date | string | null; authorId: string };

/** Whether this player may open a thread again, and until when if there is a limit. Moderators always may. */
export function mayReopen(thread: Locked, viewer: { id: string; role: string } | null, now = Date.now()): { may: boolean; until?: Date; why?: string } {
  if (!thread.locked || !viewer) return { may: false };
  if (viewer.role !== "USER") return { may: true };
  if (thread.authorId !== viewer.id) return { may: false, why: "Only the person who started this thread can open it again." };
  // Nobody decided that this one was over. It only went quiet.
  if (thread.lockedHow === "QUIET") return { may: true };
  if (thread.lockedById !== viewer.id || !thread.lockedAt) return { may: false, why: "A moderator locked this thread, so ask a moderator to open it again." };
  const until = new Date(new Date(thread.lockedAt).getTime() + REOPEN_HOURS * 3_600_000);
  return until.getTime() > now ? { may: true, until } : { may: false, why: `You could open it again for ${REOPEN_HOURS} hours, and that time has passed. Ask a moderator.` };
}

/** "The Long Night" becomes "The Long Night, part 2", and that becomes part 3. */
export function nextTitle(title: string, limit = 120) {
  const numbered = /^(.*?)(,? (?:part|chapter|issue) |,? #)(\d{1,4})$/i.exec(title.trim());
  const end = numbered ? `${numbered[2]}${Number(numbered[3]) + 1}` : ", part 2";
  return `${(numbered ? numbered[1] : title.trim()).slice(0, limit - end.length).trimEnd()}${end}`;
}

/** Asking the others to go on: not at once, and not every day. */
export const NUDGE = { afterDays: 2, restDays: 3 };
const DAY = 24 * 3_600_000;
export const mayNudge = (r: { lastPostAt: Date | string; nudgedAt: Date | string | null }, now = Date.now()) => now - new Date(r.lastPostAt).getTime() >= NUDGE.afterDays * DAY && (!r.nudgedAt || now - new Date(r.nudgedAt).getTime() >= NUDGE.restDays * DAY);
