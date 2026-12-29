type Placed = { slug: string; section: string; inCharacter: boolean };

/** Groups boards under their headings, in the order the headings first appear. */
export function bySection<T extends { section: string }>(boards: T[]): { section: string; boards: T[] }[] {
  const sections = new Map<string, T[]>();
  for (const board of boards) sections.set(board.section, [...(sections.get(board.section) ?? []), board]);
  return [...sections].map(([section, list]) => ({ section, boards: list }));
}

/** Every board as the page lists them, one section after the other. */
export const inSections = <T extends { section: string }>(boards: T[]) => bySection(boards).flatMap((s) => s.boards);

/** Swaps two neighbours. Whoever is at the edge already stays there. */
function swap<T>(list: T[], at: number, by: -1 | 1): T[] {
  const to = at + by;
  if (at < 0 || to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[at], next[to]] = [next[to], next[at]];
  return next;
}

/** One board up or down, within its section. */
export const moveBoard = <T extends Placed>(boards: T[], slug: string, by: -1 | 1) =>
  bySection(boards).flatMap((s) => swap(s.boards, s.boards.findIndex((b) => b.slug === slug), by));

/** A whole section up or down, with everything in it. */
export function moveSection<T extends Placed>(boards: T[], section: string, by: -1 | 1) {
  const sections = bySection(boards);
  return swap(sections, sections.findIndex((s) => s.section === section), by).flatMap((s) => s.boards);
}

/**
 * Where a new board goes, or one that changed sections: last in its section. A section nobody has yet goes above the
 * first one that is out of character, unless it is out of character itself.
 */
export function settle<T extends Placed>(boards: T[], board: T): T[] {
  const sections = bySection(boards.filter((b) => b.slug !== board.slug));
  const own = sections.find((s) => s.section === board.section);
  if (own) own.boards.push(board);
  else {
    const outside = board.inCharacter ? sections.findIndex((s) => s.boards.every((b) => !b.inCharacter)) : -1;
    sections.splice(outside < 0 ? sections.length : outside, 0, { section: board.section, boards: [board] });
  }
  return sections.flatMap((s) => s.boards);
}
