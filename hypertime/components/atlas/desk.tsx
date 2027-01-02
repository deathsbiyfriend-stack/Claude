"use client";
import { createContext, useContext } from "react";
import type { Happening } from "@/lib/atlas/happening";
import type { Person } from "@/lib/atlas/people";
import type { PinView } from "@/lib/atlas/pins";
import type { MyPlace } from "@/lib/atlas/presence";
import { DISPUTED, INDEPENDENT, LONER, type Whereabouts } from "@/lib/atlas/rules";
import type { Geometry, Spot } from "@/lib/atlas/shapes";
import type { AtlasView, PlaceView, TeamView, WorldView } from "@/lib/atlas/view";
import type { Mover } from "./whereabouts";

/** What lies open next to the map. */
export type Open =
  | { kind: "person" | "place" | "pin" | "happening"; id: string }
  | { kind: "crowd"; people: string[]; title: string }
  | { kind: "pin-form"; id?: string }
  | { kind: "place-form"; id?: string }
  | { kind: "notice-form"; placeId: string };
/** What a form is drawing on the map while it is being filled in. */
export type Sketch = { at?: Spot | null; icon?: string; geometry?: Geometry | null; corners?: Spot[]; color: string };

/** What the parts around the map know about it, and what they can do to it. */
export type Desk = {
  world: WorldView;
  worlds: AtlasView["worlds"];
  teams: TeamView[];
  team: Map<string, TeamView>;
  place: Map<string, PlaceView>;
  pin: Map<string, PinView>;
  people: Person[];
  happening: Happening[];
  control: Record<string, string | null>;
  mine: MyPlace[];
  /** The year on show, when it is not now. */
  year: number | null;
  viewerId: string | null;
  staff: boolean;
  show: (open: Open | null, fly?: boolean) => void;
  move: (who: Mover) => void;
  enter: (key: string, placeId: string) => void;
  refresh: (what: "people" | "happening" | "places") => Promise<void>;
  sketch: (sketch: Sketch | null) => void;
  /** Presses on the map go to a form for as long as it wants them. */
  listen: (heard: ((spot: Spot) => void) | null) => void;
};
export const DeskContext = createContext<Desk | null>(null);
export const useDesk = () => useContext(DeskContext)!;

export const whereOf = (p: Person): Whereabouts => ({ mode: p.mode, place: p.place, to: p.toPlace, movedAt: p.since });
export const teamOf = (desk: Pick<Desk, "team">, slug: string | null | undefined): TeamView => (slug ? desk.team.get(slug) : undefined) ?? LONER;

/** How many of each team are in a place, the largest first. */
export function countTeams(people: Person[], placeId: string) {
  const counts = new Map<string, number>();
  for (const p of people) if (p.at === placeId && (p.mode !== "IN_TRANSIT" || p.to === placeId)) counts.set(p.team ?? INDEPENDENT, (counts.get(p.team ?? INDEPENDENT) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}
/** Who holds a place, in words. */
export function heldBy(desk: Pick<Desk, "team" | "people">, control: string | null | undefined, placeId: string) {
  if (!control) return "Nobody holds it.";
  if (control === INDEPENDENT) return "No team holds it.";
  if (control !== DISPUTED) return `Held by ${teamOf(desk, control).name}.`;
  const [a, b] = countTeams(desk.people, placeId).map(([slug]) => teamOf(desk, slug).name);
  return a && b ? `Disputed between ${a} and ${b}.` : "Disputed.";
}
