import { describe, expect, it } from "vitest";
import { courseOf, matches, storyOf, type Stream } from "./stream";

const chain = [
  { id: "a", causedBy: null },
  { id: "b", causedBy: "a" },
  { id: "c", causedBy: "b" },
  { id: "d", causedBy: "b" },
  { id: "e", causedBy: "a" },
  { id: "f", causedBy: null },
  { id: "g", causedBy: "somewhere else" },
];
const story = (id: string) => [...storyOf(chain, id)].sort().join("");

describe("following a story", () => {
  it("finds what led to it and what came of it, and not its cousins", () => {
    expect(story("b")).toBe("abcd");
    expect(story("c")).toBe("abc");
    expect(story("a")).toBe("abcde");
  });
  it("is only itself when nothing is connected", () => {
    expect(story("f")).toBe("f");
    expect(story("g")).toBe("g");
  });
  it("comes to an end even if the links go in a circle", () => {
    const circle = [
      { id: "a", causedBy: "b" },
      { id: "b", causedBy: "a" },
    ];
    expect([...storyOf(circle, "a")].sort()).toEqual(["a", "b"]);
  });
});

describe("filters", () => {
  const event = { eraId: "1", faction: "titans", characterIds: ["x", "y"], type: "EVENT" as const };
  const all = { era: null, faction: null, character: null, types: [] };
  it("lets everything through when nothing is chosen", () => expect(matches(event, all)).toBe(true));
  it("checks each one", () => {
    expect(matches(event, { ...all, era: "2" })).toBe(false);
    expect(matches(event, { ...all, faction: "titans", character: "y" })).toBe(true);
    expect(matches(event, { ...all, faction: "titans", character: "z" })).toBe(false);
    expect(matches(event, { ...all, types: ["FIXED_POINT"] })).toBe(false);
    expect(matches(event, { ...all, types: ["FIXED_POINT", "EVENT"] })).toBe(true);
  });
});

describe("the course of a branch", () => {
  const branch = (id: string, splitEventId: string, parentBranchId: string | null = null) => ({ id, name: id, description: "", splitEventId, parentBranchId, archived: false });
  const at = (id: string, branchId: string | null = null) => ({ id, branchId });
  const stream = {
    events: [at("a"), at("split"), at("b"), at("c"), at("x1", "x"), at("again", "x"), at("x2", "x"), at("y1", "y")],
    branches: [branch("x", "split"), branch("y", "again", "x")],
  } as unknown as Pick<Stream, "events" | "branches">;
  const course = (id: string | null) => courseOf(stream, id).map((e) => e.id).join(" ");
  it("is the main stream when no branch is chosen", () => expect(course(null)).toBe("a split b c"));
  it("shares the past up to where it left, and then goes its own way", () => expect(course("x")).toBe("a split x1 again x2"));
  it("does the same for a branch of a branch", () => expect(course("y")).toBe("a split x1 again y1"));
});
