import { describe, expect, it } from "vitest";
import type { Happening } from "@/lib/atlas/happening";
import type { Person } from "@/lib/atlas/people";
import type { Geometry, Spot } from "@/lib/atlas/shapes";
import { addressed, along, AT_THE_DOOR, around, bend, gather, journeys, named, spotsOf, stands, travels } from "./layout";

const square = (x: number, y: number, side = 40): Geometry => ({ x, y, w: side, h: side });
const place = (id: string, x: number, y: number, opens: unknown = null, side = 40) => ({ id, name: id, geometry: square(x, y, side), opens });
const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, face: null, npc: false, userId: "u", team: null, mode: "CURRENT", at: "a", pin: null, place: "A", toPlace: null, edge: null, since: new Date().toISOString(), stale: false, ...more });
const event = (id: string, more: Partial<Happening> = {}) => ({ id, kind: "THREAD", at: "a", pinId: null, color: null, ...more }) as unknown as Happening;

const places = [place("a", 0, 0), place("b", 100, 0), place("c", 2000, 1000)];
const spots = spotsOf(places);
const loose: Spot = [900, 900];
const pins = new Map([["door", { id: "door", at: [12, 12] as Spot }]]);
const put = (people: Person[], k = 1, happening: Happening[] = []) => gather({ people, happening, spots, pins, loose, k });

describe("gathering people", () => {
  it("stands everybody in the middle of their place", () => {
    const [group] = put([person("one"), person("two")]);
    expect(group.at).toEqual([20, 20]);
    expect(group.people.map((p) => p.id)).toEqual(["one", "two"]);
  });

  it("makes one group of three, and lets one or two stand next to each other", () => {
    const three = stands(put([person("1"), person("2"), person("3")]), new Set());
    expect(three).toHaveLength(1);
    expect(three[0]).toMatchObject({ crowd: true, dx: 0, dy: 0 });
    const two = stands(put([person("1"), person("2")]), new Set());
    expect(two.map((s) => s.crowd)).toEqual([false, false]);
    expect([two[0].dx, two[0].dy]).not.toEqual([two[1].dx, two[1].dy]);
    expect(stands(put([person("1")]), new Set())[0]).toMatchObject({ dx: 0, dy: 0 });
  });

  it("puts whoever is looking in front, and whoever has not been seen for a while behind", () => {
    const [crowd] = stands(put([person("old", { stale: true }), person("new"), person("mine")]), new Set(["mine"]));
    expect(crowd.people.map((p) => p.id)).toEqual(["mine", "new", "old"]);
  });

  it("counts neighbours as one from far away, and apart from nearby, without losing anybody", () => {
    const people = [person("1"), person("2", { at: "b" }), person("3", { at: "c" })];
    const far = put(people, 0.4);
    expect(far).toHaveLength(2);
    expect(far[0].places.sort()).toEqual(["a", "b"]);
    expect(far.flatMap((g) => g.people)).toHaveLength(3);
    expect(put(people, 1)).toHaveLength(3);
  });

  it("stands somebody at their address once it is close enough to tell", () => {
    const people = [person("1", { pin: "door" })];
    expect(put(people, AT_THE_DOOR)[0].at).toEqual([12, 12]);
    expect(put(people, AT_THE_DOOR - 0.01)[0].at).toEqual([20, 20]);
  });

  it("has a spot for somebody who is only somewhere in here, and leaves out a place it does not know", () => {
    expect(put([person("1", { at: null })])[0].at).toEqual(loose);
    expect(put([person("1", { at: "gone" })])).toEqual([]);
  });

  it("keeps what goes on with whoever is there", () => {
    const [group] = put([person("1")], 1, [event("e")]);
    expect(group.happening).toHaveLength(1);
    expect(group.people).toHaveLength(1);
  });

  it("is quick with two thousand people", () => {
    const many = Array.from({ length: 2000 }, (_, i) => person(String(i), { at: ["a", "b", "c"][i % 3] }));
    const start = performance.now();
    expect(stands(put(many), new Set()).every((s) => s.crowd)).toBe(true);
    expect(performance.now() - start).toBeLessThan(150);
  });
});

describe("people on their way", () => {
  const going = (id: string, more: Partial<Person> = {}) => person(id, { mode: "IN_TRANSIT", at: "a", to: "c", ...more });

  it("are on the road and not in a place", () => {
    expect(put([going("1")])).toEqual([]);
    const [road] = journeys([going("1"), going("2")], spots, loose);
    expect(road).toMatchObject({ from: [20, 20], to: [2020, 1020] });
    expect(road.people).toHaveLength(2);
  });

  it("who cross a city are simply in that city from farther away", () => {
    const p = going("1", { to: "a" });
    expect(travels(p)).toBe(false);
    expect(put([p])).toHaveLength(1);
    expect(journeys([p], spots, loose)).toEqual([]);
  });

  it("go over the edge when they leave the map, and come from it when they arrive", () => {
    expect(journeys([going("1", { to: undefined, edge: [0, 500] })], spots, loose)[0]).toMatchObject({ from: [20, 20], to: [0, 500] });
    expect(journeys([going("1", { at: undefined, edge: [0, 500] })], spots, loose)[0]).toMatchObject({ from: [0, 500], to: [2020, 1020] });
    const [road] = journeys([going("1", { at: undefined })], spots, loose);
    expect(road.to).toEqual([2020, 1020]);
    expect(road.from).not.toEqual(road.to);
  });

  it("follow a line that begins and ends where it should, and bends the other way coming back", () => {
    const [from, to]: Spot[] = [[0, 0], [100, 0]];
    expect(along(from, to, 0)).toEqual(from);
    expect(along(from, to, 1)).toEqual(to);
    expect(Math.sign(bend(from, to)[1])).toBe(-Math.sign(bend(to, from)[1]));
  });
});

describe("names and addresses", () => {
  it("writes the city one can enter when there is no room for both names", () => {
    const close = [place("Large old town", 0, 0, null, 400), place("Gotham City", 190, 200, { key: "gotham" }, 10)];
    expect([...named(close, spotsOf(close), new Set(), 0.1)]).toEqual(["Gotham City"]);
    expect(named(close, spotsOf(close), new Set(), 30).size).toBe(2);
  });

  it("writes a place with somebody in it before an empty one", () => {
    const close = [place("Empty", 0, 0, null, 60), place("Busy", 5, 5, null, 50)];
    expect([...named(close, spotsOf(close), new Set(["Busy"]), 1)]).toEqual(["Busy"]);
  });

  it("does not write a name under somebody’s feet", () => {
    const two = [place("North", 0, 0), place("South", 0, 45)];
    const [lone] = put([person("1", { at: "a" })], 1);
    const south = { ...lone, at: [20, 75] as Spot };
    expect(named(two, spotsOf(two), new Set(), 1).has("North")).toBe(true);
    expect(named(two, spotsOf(two), new Set(), 1, [south]).has("North")).toBe(false);
  });

  it("shows the addresses there is room for, real ones first and the chosen one always", () => {
    const pin = (id: string, x: number, canon = false) => ({ id, name: id, at: [x, 0] as Spot, canon });
    const all = [pin("mine", 0), pin("manor", 10, true), pin("far", 300)];
    const { signs, dots } = addressed(all, 1);
    expect(signs.map((p) => p.id).sort()).toEqual(["far", "manor"]);
    expect(dots.map((p) => p.id)).toEqual(["mine"]);
    expect(addressed(all, 1, "mine").signs.map((p) => p.id)).toContain("mine");
    expect(addressed(all, 5).dots).toEqual([]);
  });

  it("finds the stretch that several places take up", () => {
    expect(around([square(10, 20), square(100, 5)])).toEqual({ x: 10, y: 5, w: 130, h: 55 });
  });
});
