import type { ModerationStatus, TimelineEventType } from "../../generated/prisma/enums";

/** What the page of the Time Stream works with. Safe in the browser. */
export type StreamEra = { id: string; name: string; startYear: number; endYear: number; description: string; order: number; color: string; protected: boolean };
export type StreamEvent = {
  id: string;
  eraId: string;
  branchId: string | null;
  type: TimelineEventType;
  title: string;
  /** The start of the description, as plain words. The rest is read when somebody opens it. */
  excerpt: string;
  dateLabel: string | null;
  /** The team it belongs to: its own, or the main team of the first character in it. */
  faction: string | null;
  characterIds: string[];
  causedBy: string | null;
  author: string;
  mine: boolean;
  status: ModerationStatus;
};
export type StreamFace = { id: string; name: string; portraitUrl: string | null; npc?: boolean };
export type StreamTeam = { slug: string; name: string; color: string };
export type StreamBranch = { id: string; name: string; description: string; splitEventId: string; parentBranchId: string | null; archived: boolean };
export type Stream = {
  eras: StreamEra[];
  /** In order: era by era, and inside each by its place. */
  events: StreamEvent[];
  faces: Record<string, StreamFace>;
  teams: StreamTeam[];
  /** Null while branches are asleep. */
  branches: StreamBranch[] | null;
};

export const years = (era: Pick<StreamEra, "startYear" | "endYear">) => `${era.startYear}–${era.endYear}`;

export const FIXED_POINT_WORDS = "Fixed Point — this always happened";
export const fixedPointWarning = (names: string[]) => `This era contains a Fixed Point — ${names.join(", ")}. Make sure your event is consistent.`;

export const KINDS = [
  { value: "EVENT", label: "Event" },
  { value: "FIXED_POINT", label: "Fixed Point" },
  { value: "RUN_EVENT", label: "Run Event" },
] as const;
export const kindLabel = (type: TimelineEventType) => (type === "FLASHPOINT" ? "Flashpoint" : KINDS.find((k) => k.value === type)!.label);

export type Filter = { era: string | null; faction: string | null; character: string | null; /** Empty means all of them. */ types: string[] };
export const matches = (e: Pick<StreamEvent, "eraId" | "faction" | "characterIds" | "type">, f: Filter) =>
  (!f.era || e.eraId === f.era) && (!f.faction || e.faction === f.faction) && (!f.character || e.characterIds.includes(f.character)) && (f.types.length === 0 || f.types.includes(e.type));

/** Everything that led to this event and everything that came of it, itself included. */
export function storyOf(events: Pick<StreamEvent, "id" | "causedBy">[], id: string): Set<string> {
  const causes = new Map(events.map((e) => [e.id, e.causedBy]));
  const effects = new Map<string, string[]>();
  for (const e of events) if (e.causedBy) effects.set(e.causedBy, [...(effects.get(e.causedBy) ?? []), e.id]);
  const story = new Set<string>();
  for (let at: string | null | undefined = id; at && causes.has(at) && !story.has(at); at = causes.get(at)) story.add(at);
  const next = [id];
  for (let at = next.pop(); at; at = next.pop()) {
    for (const effect of effects.get(at) ?? []) {
      if (story.has(effect)) continue;
      story.add(effect);
      next.push(effect);
    }
  }
  return story;
}

/** The course of events along one branch: what came before it left, and then its own. Null is the main stream. */
export function courseOf(stream: Pick<Stream, "events" | "branches">, branch: string | null): StreamEvent[] {
  const own = stream.events.filter((e) => e.branchId === branch);
  const at = stream.branches?.find((b) => b.id === branch);
  if (!at) return own;
  const before = courseOf(stream, at.parentBranchId);
  return [...before.slice(0, before.findIndex((e) => e.id === at.splitEventId) + 1), ...own];
}
