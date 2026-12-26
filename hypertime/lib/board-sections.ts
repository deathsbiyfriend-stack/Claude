/** Groups boards under their headings, in the order the headings first appear. Out-of-character ones go last. */
export function bySection<T extends { section: string; inCharacter: boolean }>(boards: T[]): { section: string; boards: T[] }[] {
  const sections = new Map<string, T[]>();
  for (const board of boards) sections.set(board.section, [...(sections.get(board.section) ?? []), board]);
  return [...sections]
    .map(([section, list]) => ({ section, boards: list }))
    .sort((a, b) => Number(b.boards.some((x) => x.inCharacter)) - Number(a.boards.some((x) => x.inCharacter)));
}
