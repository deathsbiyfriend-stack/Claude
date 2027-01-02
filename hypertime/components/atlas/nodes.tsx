"use client";
import { ChevronRight } from "lucide-react";
import { useEffect, useRef, type CSSProperties } from "react";
import type { Happening } from "@/lib/atlas/happening";
import { HAPPENINGS, whereLine } from "@/lib/atlas/rules";
import { cn } from "@/lib/utils";
import { SIGNS } from "./signs";
import { teamOf, useDesk, whereOf } from "./desk";
import { Face } from "./face";
import { along, colorOf, posture, type Group, type Journey, type Stand } from "./layout";
import { PinIcon } from "./pin-icon";
import { Pinned, useShelf } from "./stage";
import { calm } from "./use-view";

const some = (names: string[], most = 4) => (names.length <= most ? new Intl.ListFormat("en-GB").format(names) : `${names.slice(0, most - 1).join(", ")} and ${names.length - most + 1} more`);

/** One face, or the three in front of a crowd with how many there are. */
export function Standing({ stand: { group, people, crowd, dx, dy }, size, place, on, mine, onPress }: { stand: Stand; size: number; place: string; on: boolean; mine: ReadonlySet<string>; onPress: () => void }) {
  const desk = useDesk();
  const front = people.slice(0, posture(people.length, 0, size).faces);
  const own = people.some((p) => mine.has(p.id));
  const [line, label] = crowd ? [some(people.map((p) => p.name)), `${people.length} people in ${place}: ${some(people.map((p) => p.name))}`] : [whereLine(whereOf(people[0])), `${people[0].name}. ${whereLine(whereOf(people[0]))}`];
  return (
    <Pinned at={group.at} dx={dx * size} dy={(dy - 28) * size} className={cn("atlas-people", on && "atlas-on")}>
      <button type="button" className="atlas-node" data-crowd={crowd || undefined} data-own={own || undefined} aria-label={label} onClick={onPress}>
        {crowd ? (
          <span className="flex -space-x-5">
            {front.map((p, i) => (
              <Face key={p.id} name={p.name} src={p.face} size={i === 0 ? 46 : 38} ring={teamOf(desk, p.team).color} stale={p.stale} className={cn("self-end", i === 0 && "z-2", i === 1 && "z-1")} />
            ))}
            <span className="atlas-count">{people.length}</span>
          </span>
        ) : (
          <Face name={people[0].name} src={people[0].face} size={46} ring={teamOf(desk, people[0].team).color} stale={people[0].stale} />
        )}
        <span className="atlas-tip" aria-hidden>
          <b>{crowd ? `${people.length} people in ${place}` : people[0].name}</b>
          {line}
        </span>
      </button>
    </Pinned>
  );
}

/** What is going on at a place, as one sign however much it is. */
export function Sign({ group, size, on, onPress }: { group: Group; size: number; on: boolean; onPress: () => void }) {
  const [first] = group.happening;
  const Icon = SIGNS[first.kind];
  const many = group.happening.length;
  const [dx, dy] = posture(group.people.length, many, size).sign;
  return (
    <Pinned at={group.at} dx={dx * size} dy={dy * size} className={cn("atlas-signs", on && "atlas-on")}>
      <button
        type="button"
        className="atlas-node atlas-happening"
        data-kind={first.kind}
        style={{ "--tint": colorOf(first) } as CSSProperties}
        aria-label={many > 1 ? `${many} things going on, first ${first.title}` : `${HAPPENINGS[first.kind].name}: ${first.title}`}
        onClick={onPress}
      >
        <Icon className="size-4" aria-hidden />
        {many > 1 && <span className="atlas-many">{many}</span>}
        <span className="atlas-tip" aria-hidden>
          <b>{first.title}</b>
          {many > 1 ? `and ${many - 1} more` : describe(first)}
        </span>
      </button>
    </Pinned>
  );
}
const describe = (h: Happening) => h.about || HAPPENINGS[h.kind].name;

export function Address({ pin, on, onPress }: { pin: { at: [number, number]; name: string; icon: string; color: string | null; status: string }; on: boolean; onPress: () => void }) {
  return (
    <Pinned at={pin.at} className={cn("atlas-addresses", on && "atlas-on")}>
      <button type="button" className="atlas-node" aria-label={pin.name} onClick={onPress}>
        <span className="atlas-sign" data-waiting={pin.status !== "APPROVED" || undefined} style={{ "--tint": pin.color ?? "#f1f5fb" } as CSSProperties}>
          <PinIcon icon={pin.icon} className="size-4" />
        </span>
        <span className="atlas-tip" aria-hidden>
          <b>{pin.name}</b>
        </span>
      </button>
    </Pinned>
  );
}

export function Label({ at, side: [dx, dy], name, opens, hidden, zone, on, onPress }: { at: [number, number]; side: [number, number]; name: string; opens?: boolean; hidden?: boolean; zone?: boolean; on?: boolean; onPress: () => void }) {
  return (
    <Pinned at={at} dx={dx} dy={dy} className="atlas-labels">
      <button type="button" className="atlas-label" data-on={on || undefined} data-hidden={hidden || undefined} data-zone={zone || undefined} onClick={onPress}>
        {name}
        {opens && <ChevronRight className="-mr-1 size-3.5" strokeWidth={3} aria-label="with a map of its own" />}
      </button>
    </Pinned>
  );
}

/** Somebody on the way. They go along their line again and again until they arrive, or stand in the middle of it for whoever wants a quiet map. */
export function Traveller({ journey: { from, to, people }, on, onPress }: { journey: Journey; on: boolean; onPress: () => void }) {
  const desk = useDesk();
  const el = useRef<HTMLDivElement>(null);
  const shelf = useShelf();
  const [[fx, fy], [tx, ty]] = [from, to];
  useEffect(() => {
    const node = el.current;
    if (!node || !shelf || calm()) return;
    const way = Math.hypot(tx - fx, ty - fy);
    const ms = 9000 + Math.min(9000, way * 9);
    let frame = 0;
    const step = (now: number) => {
      const t = (now % ms) / ms;
      shelf.move(node, along([fx, fy], [tx, ty], 0.04 + t * 0.92));
      node.style.opacity = String(Math.min(1, t * 9, (1 - t) * 9));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      node.style.opacity = "";
    };
  }, [shelf, fx, fy, tx, ty]);
  const [first] = people;
  const names = some(people.map((p) => p.name));
  return (
    <Pinned ref={el} at={along(from, to, 0.5)} className={cn("atlas-people", on && "atlas-on")}>
      <button type="button" className="atlas-node" data-travels aria-label={`${names}. ${whereLine(whereOf(first))}`} onClick={onPress}>
        <Face name={first.name} src={first.face} size={34} ring={teamOf(desk, first.team).color} />
        {people.length > 1 && <span className="atlas-many">{people.length}</span>}
        <span className="atlas-tip" aria-hidden>
          <b>{names}</b>
          {whereLine(whereOf(first))}
        </span>
      </button>
    </Pinned>
  );
}
