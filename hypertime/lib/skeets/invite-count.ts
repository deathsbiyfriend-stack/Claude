/**
 * Whose link did somebody use? Discord never says. It does count how often each link has been used, so Skeets remembers
 * the counts and looks again when somebody arrives. This file only compares. lib/skeets/invites.ts does the looking.
 */
export type Link = {
  uses: number;
  /** How many people it is good for, or 0 for everybody. */
  max: number;
  /** Who gets the thanks, by their Discord id. Null for a link nobody can be thanked for. */
  by: string | null;
  born: number;
  /** When it runs out, or null. */
  dies: number | null;
};
export type Links = Record<string, Link>;
export type Use = { code: string; by: string | null; at: number };
/** What the links said the last time he looked. `spare` is for uses he saw before Discord told him who had come. */
export type Count = { at: number; links: Links; spare: Use[] };

/** Discord tells him who came within seconds. A use that is older than this belongs to somebody who has left again. */
export const SPARE_FOR = 30_000;
/** Discord's clock and this one do not agree to the second. */
const SLACK = 60_000;

/** Once for every person who used a link since the last look. */
function usesSince(was: Count, links: Links, at: number): Use[] {
  return Object.entries(links).flatMap(([code, link]) => {
    // A link he sees for the first time may be years old, and what it counted until now says nothing about today.
    const before = was.links[code]?.uses ?? (link.born > was.at - SLACK ? 0 : link.uses);
    return Array.from({ length: Math.max(0, link.uses - before) }, () => ({ code, by: link.by, at }));
  });
}

/** A link for a fixed number of people is gone as soon as the last of them has used it. */
const usedUp = (was: Count, links: Links, at: number): Use[] =>
  Object.entries(was.links).flatMap(([code, link]) => (!links[code] && link.max > 0 && link.uses === link.max - 1 && (link.dies === null || link.dies > at) ? [{ code, by: link.by, at }] : []));

const oneOwner = (uses: Use[]) => uses.every((u) => u.by === uses[0].by);

/** The first of these uses, as many as there are people. None when more people used links than came, and not all of one owner. */
const share = (uses: Use[], people: number) => (uses.length <= people || oneOwner(uses) ? uses.slice(0, people) : []);

/**
 * Hands the uses since the last look to the people who arrived since then. Fewer uses than people means that some of them
 * came another way, or that Discord is still counting. When there are too many to say whose is whose, nobody gets one yet.
 */
export function match(was: Count, now: { at: number; links: Links }, people: number): { count: Count; used: Use[] } {
  // Another copy of Skeets has looked since, and has seen everything this look can tell.
  const stale = now.at < was.at;
  const links = stale ? was.links : now.links;
  const at = Math.max(was.at, now.at);
  const used: Use[] = [];
  const spare: Use[] = [];
  // The newest first. What is left from an earlier look may belong to somebody who never stayed.
  for (const uses of [stale ? [] : usesSince(was, links, at), was.spare.filter((u) => at - u.at < SPARE_FOR)]) {
    const mine = share(uses, people - used.length);
    used.push(...mine);
    spare.push(...uses.slice(mine.length));
  }
  if (!stale) used.push(...share(usedUp(was, links, at), people - used.length));
  return { count: { at, links, spare }, used };
}
