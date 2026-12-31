import { describe, expect, it } from "vitest";
import { match, SPARE_FOR, type Count, type Link, type Links } from "./invite-count";

const T = 1_800_000_000_000;
const link = (by: string | null, uses = 0, more: Partial<Link> = {}): Link => ({ by, uses, max: 0, born: T - 9_000_000, dies: null, ...more });
const seen = (links: Links, spare: Count["spare"] = []): Count => ({ at: T, links, spare });
const later = (links: Links, after = 1000) => ({ at: T + after, links });
const codes = (r: ReturnType<typeof match>) => r.used.map((u) => u.code);

describe("whose link somebody used", () => {
  it("is the one that went up", () => {
    const r = match(seen({ ann: link("1", 4), bob: link("2", 7) }), later({ ann: link("1", 4), bob: link("2", 8) }), 1);
    expect(r.used).toMatchObject([{ code: "bob", by: "2" }]);
    expect(r.count).toMatchObject({ at: T + 1000, spare: [], links: { bob: { uses: 8 } } });
  });
  it("is nobody's when no link went up", () => {
    const same = { ann: link("1", 4) };
    expect(match(seen(same), later(same), 1).used).toEqual([]);
  });
  it("counts a link that is newer than the last look from nothing, and an old one that he had not seen not at all", () => {
    expect(codes(match(seen({}), later({ fresh: link("1", 1, { born: T + 500 }) }), 1))).toEqual(["fresh"]);
    expect(match(seen({}), later({ old: link("1", 57) }), 1)).toMatchObject({ used: [], count: { spare: [], links: { old: { uses: 57 } } } });
  });
  it("finds a link for one person that is gone once it was used", () => {
    const was = seen({ once: link("1", 0, { max: 1 }), ann: link("2", 3) });
    expect(codes(match(was, later({ ann: link("2", 3) }), 1))).toEqual(["once"]);
    // Another link went up, so somebody took this one away by hand.
    expect(codes(match(was, later({ ann: link("2", 4) }), 1))).toEqual(["ann"]);
    expect(codes(match(seen({ thrice: link("1", 1, { max: 3 }) }), later({}), 1))).toEqual([]);
    expect(codes(match(seen({ ran: link("1", 0, { max: 1, dies: T + 10 }) }), later({}), 1))).toEqual([]);
    expect(codes(match(seen({ any: link("1", 5) }), later({}), 1))).toEqual([]);
    expect(codes(match(was, later({ ann: link("2", 4) }), 2))).toEqual(["ann", "once"]);
  });
  it("does not guess between two links that are gone", () => {
    const was = seen({ a: link("1", 0, { max: 1 }), b: link("2", 0, { max: 1 }) });
    expect(match(was, later({}), 1).used).toEqual([]);
    expect(codes(match(was, later({}), 2))).toEqual(["a", "b"]);
  });

  it("thanks everybody when several people come at once", () => {
    const was = seen({ ann: link("1", 4), bob: link("2", 7) });
    const now = { ann: link("1", 6), bob: link("2", 8) };
    expect(codes(match(was, later(now), 3)).sort()).toEqual(["ann", "ann", "bob"]);
    // One of four came another way.
    expect(match(was, later(now), 4).used).toHaveLength(3);
  });
  it("waits when it cannot say whose guest somebody is, and knows once the other one is there", () => {
    const now = { ann: link("1", 5), bob: link("2", 8) };
    const first = match(seen({ ann: link("1", 4), bob: link("2", 7) }), later(now), 1);
    expect(first.used).toEqual([]);
    expect(first.count.spare).toHaveLength(2);
    const second = match(first.count, { at: T + 3000, links: now }, 2);
    expect(codes(second)).toEqual(["ann", "bob"]);
    expect(second.count.spare).toEqual([]);
  });
  it("keeps a use for the next person when one link brought both", () => {
    const now = { ann: link("1", 6) };
    const first = match(seen({ ann: link("1", 4) }), later(now), 1);
    expect(codes(first)).toEqual(["ann"]);
    expect(first.count.spare).toHaveLength(1);
    expect(codes(match(first.count, { at: T + 2000, links: now }, 1))).toEqual(["ann"]);
  });
  it("forgets a use that nobody came for", () => {
    const now = { ann: link("1", 5) };
    const quiet = match(seen({ ann: link("1", 4) }), later(now), 0);
    expect(quiet.count.spare).toHaveLength(1);
    expect(match(quiet.count, { at: T + 1000 + SPARE_FOR, links: now }, 1)).toMatchObject({ used: [], count: { spare: [] } });
    // So it cannot get in the way of the next guest.
    expect(codes(match(quiet.count, { at: T + 90_000, links: { ann: link("1", 5), bob: link("2", 1, { born: T + 80_000 }) } }, 1))).toEqual(["bob"]);
  });
  it("is not confused by somebody who came and went", () => {
    const now = { ann: link("1", 5), bob: link("2", 8) };
    const quiet = match(seen({ ann: link("1", 4), bob: link("2", 7) }), later(now), 1);
    expect(quiet.used).toEqual([]);
    const next = match(quiet.count, { at: T + 5000, links: { ...now, ann: link("1", 6) } }, 1);
    expect(next.used).toMatchObject([{ code: "ann", at: T + 5000 }]);
    expect(next.count.spare).toHaveLength(2);
  });
  it("never counts a use twice when an older look comes in late", () => {
    const now = { ann: link("1", 5) };
    const first = match(seen({ ann: link("1", 4) }), later(now, 2000), 1);
    const late = match(first.count, later({ ann: link("1", 4) }, 1000), 1);
    expect(late.used).toEqual([]);
    expect(late.count).toEqual(first.count);
    expect(match(late.count, { at: T + 5000, links: now }, 1).used).toEqual([]);
  });
});
