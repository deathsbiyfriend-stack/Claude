import { describe, expect, it } from "vitest";
import { inWords, mayNudge, mayReopen, nextTitle, others, turnOf } from "./turns";

const [dick, kory, vic] = ["dick", "kory", "vic"].map((playerId) => ({ playerId, out: false }));

describe("whose turn it is", () => {
  it("is yours once somebody else has written", () => expect(turnOf(dick, [dick, kory], 2, false)).toBe("needs_response"));
  it("is theirs when you wrote last", () => expect(turnOf(dick, [dick, kory, vic], 0, false)).toBe("waiting_on"));
  it("is nobody’s when you are alone, or only with yourself", () => {
    expect(turnOf(dick, [dick], 0, false)).toBe("caught_up");
    expect(turnOf(dick, [dick, { ...dick }], 0, false)).toBe("caught_up");
  });
  it("does not wait for somebody who stepped out", () => expect(turnOf(dick, [dick, { ...kory, out: true }], 0, false)).toBe("caught_up"));
  it("is over when the thread is locked", () => expect(turnOf(dick, [dick, kory], 5, true)).toBe("locked"));
  it("knows who is on the other side", () => expect(others(dick, [dick, kory, { ...vic, out: true }])).toEqual([kory]));
});

describe("opening a thread again", () => {
  const now = Date.parse("2027-01-10T12:00:00Z");
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000);
  const [me, mod] = [{ id: "dick", role: "USER" }, { id: "babs", role: "MODERATOR" }];
  const thread = { locked: true, lockedHow: "AUTHOR", lockedById: "dick", lockedAt: hoursAgo(23), authorId: "dick" };
  it("is up to its author for a day", () => {
    expect(mayReopen(thread, me, now)).toEqual({ may: true, until: new Date(now + 3_600_000) });
    expect(mayReopen({ ...thread, lockedAt: hoursAgo(24) }, me, now)).toMatchObject({ may: false, why: expect.stringMatching(/Ask a moderator/) });
  });
  it("is up to the moderators when a moderator locked it, or nobody knows who did", () => {
    expect(mayReopen({ ...thread, lockedHow: "STAFF", lockedById: "babs" }, me, now).may).toBe(false);
    expect(mayReopen({ ...thread, lockedHow: null, lockedById: null, lockedAt: null }, me, now).may).toBe(false);
  });
  it("has no limit when it only went quiet", () => expect(mayReopen({ ...thread, lockedHow: "QUIET", lockedById: null, lockedAt: hoursAgo(900) }, me, now)).toEqual({ may: true }));
  it("is always up to a moderator, and never to anybody else", () => {
    expect(mayReopen({ ...thread, lockedAt: hoursAgo(900) }, mod, now)).toEqual({ may: true });
    expect(mayReopen(thread, { id: "kory", role: "USER" }, now).may).toBe(false);
    expect(mayReopen(thread, null, now).may).toBe(false);
  });
});

describe("words", () => {
  it("puts names in a row", () => {
    expect(["Robin"].concat().map((n) => inWords([n]))).toEqual(["Robin"]);
    expect(inWords(["Starfire", "Cyborg"])).toBe("Starfire and Cyborg");
    expect(inWords(["Starfire", "Cyborg", "Raven"])).toBe("Starfire, Cyborg and Raven");
    expect(inWords(["Starfire", "Cyborg", "Raven", "Terra", "Jericho"])).toBe("Starfire, Cyborg and 3 more");
  });
  it("names the next part", () => {
    expect(nextTitle("The Long Night")).toBe("The Long Night, part 2");
    expect(nextTitle("The Long Night, part 2")).toBe("The Long Night, part 3");
    expect(nextTitle("Crisis #9")).toBe("Crisis #10");
    expect(nextTitle("Room 9")).toBe("Room 9, part 2");
    expect(nextTitle("x".repeat(120))).toHaveLength(120);
  });
  it("lets somebody ask after two days, and then every three", () => {
    const now = Date.now(), ago = (days: number) => new Date(now - days * 86_400_000);
    expect(mayNudge({ lastPostAt: ago(1), nudgedAt: null }, now)).toBe(false);
    expect(mayNudge({ lastPostAt: ago(2), nudgedAt: null }, now)).toBe(true);
    expect(mayNudge({ lastPostAt: ago(9), nudgedAt: ago(2) }, now)).toBe(false);
    expect(mayNudge({ lastPostAt: ago(9), nudgedAt: ago(3) }, now)).toBe(true);
  });
});
