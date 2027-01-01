/** Everything here also runs in the browser. */
export type Speaker = { id: string; name: string; alias: string | null; portraitUrl: string | null; isNpc: boolean; isSystemNpc: boolean; /** How big they are, where that matters. */ stats?: { scale: number } | null };

/** The three groups somebody chooses from, wherever they choose. Empty ones are left out. */
export const groupSpeakers = <T extends Pick<Speaker, "isNpc" | "isSystemNpc">>(all: T[]) =>
  [
    { key: "played" as const, label: "Your characters", list: all.filter((s) => !s.isNpc) },
    { key: "cast" as const, label: "Your NPCs", list: all.filter((s) => s.isNpc && !s.isSystemNpc) },
    { key: "forum" as const, label: "The forum’s NPCs", list: all.filter((s) => s.isSystemNpc) },
  ].filter((g) => g.list.length > 0);

/** Who speaks unless they choose somebody else: a character of theirs, or an NPC of theirs. Never one of the forum's. */
export const firstSpeaker = <T extends Pick<Speaker, "isNpc" | "isSystemNpc">>(all: T[]) => all.find((s) => !s.isNpc) ?? all.find((s) => !s.isSystemNpc) ?? null;
