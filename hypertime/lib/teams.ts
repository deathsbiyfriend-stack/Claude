/** A character's teams, in order: the main one first, and after it the sub-teams. Safe in the browser. */

export const MOST_TEAMS = 5;
export const TEAM_MOVES = ["join", "main", "leave"] as const;
export type TeamMove = (typeof TEAM_MOVES)[number];

/** For reading them from the database in that order. */
export const byPlace = { place: "asc" } as const;

/** The first team somebody joins is their main one. When they leave it, the next in line takes its place. */
export function moveTeam(held: readonly string[], id: string, move: TeamMove): string[] {
  const others = held.filter((t) => t !== id);
  if (move === "leave") return others;
  if (move === "main") return [id, ...others];
  return held.includes(id) ? [...held] : [...held, id];
}

/** "Justice League, also Gotham Knights and Teen Titans" */
export const teamLine = ([main, ...rest]: string[]) => (main ? `${main}${rest.length > 0 ? `, also ${new Intl.ListFormat("en-GB", { type: "conjunction" }).format(rest)}` : ""}` : "");
