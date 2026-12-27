import { describe, expect, it } from "vitest";
import { countBoosts, laterBoosts, type Known } from "./count";
import { isStrength, monthsBetween, NEVER, periodOf, priceFor, tierInfo } from "./perks";
import { nextStanding, stipendDue, type Standing } from "./standing";

const DAY = 86_400_000;
const at = (text: string) => new Date(`${text}Z`);

describe("counting boosts", () => {
  const known = (...rows: [string, number][]): Known[] => rows.map(([discordId, boosts]) => ({ discordId, boosts, since: 1 }));
  const here = (...ids: string[]) => ids.map((discordId) => ({ discordId, since: 1 }));
  const count = (look: Partial<Parameters<typeof countBoosts>[0]> & Pick<Parameters<typeof countBoosts>[0], "now" | "total">) => {
    const { boosts, loose } = countBoosts({ at: 100 * DAY, before: [], more: new Map(), whole: true, ...look });
    return { ...Object.fromEntries(boosts), loose };
  };

  it("starts everybody at one", () => {
    expect(count({ now: here("a", "b"), total: 2 })).toEqual({ a: 1, b: 1, loose: 0 });
  });
  it("counts the messages Discord posted", () => {
    expect(count({ now: here("a", "b"), total: 4, more: new Map([["a", 2]]) })).toEqual({ a: 3, b: 1, loose: 0 });
    expect(count({ before: known(["a", 1], ["b", 1]), now: here("a", "b"), total: 3, more: new Map([["a", 1]]) })).toEqual({ a: 2, b: 1, loose: 0 });
  });
  it("gives the only booster everything the server has", () => {
    expect(count({ now: here("a"), total: 4 })).toEqual({ a: 4, loose: 0 });
    expect(count({ before: known(["a", 4]), now: here("a"), total: 2, wasOver: true })).toEqual({ a: 2, loose: 0 });
  });
  it("gives a jump in the total to the one person who just boosted", () => {
    // Two at once make one message, and only the total says it was two.
    expect(count({ before: known(["a", 1]), now: here("a", "b"), total: 3 })).toEqual({ a: 1, b: 2, loose: 0 });
  });
  it("still knows who it was when the total follows a moment later", () => {
    const now = [...here("a"), { discordId: "b", since: 100 * DAY - 60_000 }];
    const first = count({ before: known(["a", 1]), now, total: 1 });
    expect(first).toEqual({ a: 1, b: 1, loose: -1 });
    expect(count({ before: [...known(["a", 1]), { discordId: "b", boosts: 1, since: now[1].since }], now, total: 3 })).toEqual({ a: 1, b: 2, loose: 0 });
  });
  it("says so when it could be anybody", () => {
    expect(count({ before: known(["a", 1], ["b", 1]), now: here("a", "b"), total: 3 })).toEqual({ a: 1, b: 1, loose: 1 });
    expect(count({ before: known(["a", 3], ["b", 3], ["c", 1]), now: here("a", "b", "c"), total: 6, wasOver: true })).toEqual({ a: 3, b: 3, c: 1, loose: -1 });
  });
  it("takes one back when only one person had several, and only once it is sure", () => {
    const look = { before: known(["a", 3], ["b", 1]), now: here("a", "b"), total: 3 };
    expect(count(look)).toEqual({ a: 3, b: 1, loose: -1 });
    expect(count({ ...look, wasOver: true })).toEqual({ a: 2, b: 1, loose: 0 });
  });
  it("starts again for somebody who stopped and came back", () => {
    expect(count({ before: [{ discordId: "a", boosts: 3, since: 0 }], now: here("a", "b"), total: 2 })).toEqual({ a: 1, b: 1, loose: 0 });
    expect(count({ before: known(["a", 0]), now: here("a", "b"), total: 2 })).toEqual({ a: 1, b: 1, loose: 0 });
  });
  it("does not count the message about somebody's first boost, even when it comes late", () => {
    const start = 10 * 60_000;
    const now = [{ discordId: "a", since: start }, { discordId: "b", since: start }];
    const said = (author: string, minutes: number) => ({ author, at: minutes * 60_000 });
    expect([...laterBoosts([said("a", 10)], now)]).toEqual([]);
    expect([...laterBoosts([said("a", 45), said("a", 10.5), said("b", 11), said("b", 11.5)], now)]).toEqual([["b", 1], ["a", 1]]);
    // Several bought at once are one message with a number in it.
    expect([...laterBoosts([{ ...said("a", 10), boosts: 3 }, { ...said("b", 50), boosts: 2 }], now)]).toEqual([["a", 2], ["b", 2]]);
    // From before they stopped and came back, or from somebody who no longer boosts.
    expect([...laterBoosts([said("a", 2), said("c", 20)], now)]).toEqual([]);
  });
  it("does not trust the total when it cannot see everybody", () => {
    expect(count({ now: here("a"), total: 5, whole: false })).toEqual({ a: 1, loose: 0 });
  });
});

describe("where somebody stands", () => {
  const NOBODY: Standing = { tier: 0, since: null, endsAt: null, reminded: false, gift: 0, giftUntil: null };
  const now = at("2027-01-10T12:00");
  const since = at("2027-01-10T11:00");
  const step = (was: Standing, facts: Partial<Parameters<typeof nextStanding>[1]> = {}) => nextStanding(was, { now, top: 3, boost: null, lookedAt: facts.now ?? now, ...facts });
  const boost = (boosts: number) => ({ boost: { boosts, since } });
  const ally = step(NOBODY, boost(1)).next;

  it("starts with the first boost, and goes up with the second", () => {
    expect(step(NOBODY, boost(1))).toEqual({ change: "started", next: { ...NOBODY, tier: 1, since } });
    expect(step(ally, boost(1))).toEqual({ change: null, next: ally });
    expect(step(ally, boost(2))).toEqual({ change: "up", next: { ...ally, tier: 2 } });
    expect(step({ ...ally, tier: 2 }, boost(1)).change).toBe("down");
  });
  it("stops at three, however many there are", () => {
    expect(step(NOBODY, boost(4)).next.tier).toBe(3);
  });
  it("keeps the higher tiers closed until they are opened", () => {
    expect(step(NOBODY, { ...boost(3), top: 1 }).next.tier).toBe(1);
    expect(step(ally, { ...boost(3), top: 3 })).toMatchObject({ change: "up", next: { tier: 3 } });
  });
  it("keeps every perk for a week after the last boost, and says so twice", () => {
    const ending = step(ally);
    expect(ending).toEqual({ change: "ending", next: { ...ally, endsAt: new Date(now.getTime() + 7 * DAY) } });
    const later = (days: number, was = ending.next) => step(was, { now: new Date(now.getTime() + days * DAY) });
    expect(later(4).change).toBeNull();
    const reminded = later(5);
    expect(reminded).toMatchObject({ change: "reminder", next: { tier: 1, reminded: true } });
    expect(later(6, reminded.next)).toEqual({ change: null, next: reminded.next });
    expect(later(7, reminded.next)).toEqual({ change: "ended", next: NOBODY });
  });
  it("forgets the week when they boost again in time, and keeps the date they started", () => {
    const { next } = step(ally);
    const back = step(next, { now: new Date(now.getTime() + 3 * DAY), boost: { boosts: 1, since: at("2027-01-13T10:00") } });
    expect(back).toEqual({ change: "back", next: ally });
  });
  it("starts from nothing when they come back after it", () => {
    const fresh = at("2027-03-01T10:00");
    expect(step(NOBODY, { now: fresh, boost: { boosts: 1, since: fresh } })).toMatchObject({ change: "started", next: { since: fresh } });
  });
  it("ends nothing on old news", () => {
    const { next } = step(ally);
    const later = new Date(now.getTime() + 8 * DAY);
    expect(step(next, { now: later, lookedAt: new Date(now.getTime() + 2 * DAY) })).toEqual({ change: null, next });
    expect(step(next, { now: later, lookedAt: null }).change).toBeNull();
    expect(step(next, { now: new Date(now.getTime() + 15 * DAY), lookedAt: null }).change).toBe("ended");
  });
  it("lets an admin give a tier, with or without a last day", () => {
    const gift = { ...NOBODY, gift: 2, giftUntil: at("2027-01-20T12:00") };
    const given = step(gift);
    expect(given).toMatchObject({ change: "started", next: { tier: 2, since: now } });
    expect(step(given.next, { now: at("2027-01-20T12:00") })).toEqual({ change: "ended", next: NOBODY });
    // A boost of their own takes over, and the higher of the two counts.
    expect(step(given.next, { now: at("2027-01-20T12:00"), ...boost(1) })).toMatchObject({ change: "down", next: { tier: 1, gift: 0 } });
    expect(step({ ...NOBODY, gift: 1 }, boost(2)).next.tier).toBe(2);
  });
});

describe("coins and prices", () => {
  it("pays the difference when somebody reaches a higher tier in the same month", () => {
    expect([stipendDue(1, 0), stipendDue(1, 200), stipendDue(2, 200), stipendDue(3, 500), stipendDue(1, 900)]).toEqual([200, 0, 300, 400, 0]);
  });
  it("takes half off card pieces and nothing off anything else", () => {
    expect(priceFor({ cost: 325, cosmeticType: "CARD" }, 1)).toBe(162);
    expect(priceFor({ cost: 325, cosmeticType: "CARD" }, 0)).toBe(325);
    expect(priceFor({ cost: 40, cosmeticType: null }, 3)).toBe(40);
    expect(priceFor({ cost: 60, cosmeticType: "FONT" }, 3)).toBe(60);
  });
  it("knows what makes a character stronger", () => {
    expect(["RANK_UP", "ATTRIBUTE_UP", "RESISTANCE", "CONSUMABLE", "COSMETIC", "CANON_SLOT", "OC_TOKEN"].map(isStrength)).toEqual([true, true, true, true, false, false, false]);
  });
  it("counts whole months, also from the 31st", () => {
    expect(monthsBetween(at("2027-01-31T10:00"), at("2027-02-28T10:00"))).toBe(1);
    expect(monthsBetween(at("2027-01-31T10:00"), at("2027-02-28T09:59"))).toBe(0);
    expect(monthsBetween(at("2026-07-10T10:00"), at("2027-01-10T10:00"))).toBe(6);
    expect(monthsBetween(at("2026-07-10T10:00"), at("2027-01-09T10:00"))).toBe(5);
    expect(monthsBetween(at("2027-02-01T00:00"), at("2027-01-01T00:00"))).toBe(0);
  });
  it("changes month at midnight UTC", () => {
    expect([periodOf(at("2027-01-31T23:59:59")), periodOf(at("2027-02-01T00:00"))]).toEqual(["2027-01", "2027-02"]);
  });
  it("keeps the promise and the tiers as they were agreed", () => {
    expect(NEVER.map(([what]) => what)).toEqual(["Immunity grants", "Stat or attribute upgrades outside the shop", "Extra ability slots", "FaceClaim priority or bypass", "Moderation leniency", "Combat advantages"]);
    expect([1, 2, 3].map((t) => [tierInfo(t).stipend, tierInfo(t).places, tierInfo(t).looks])).toEqual([[200, 1, 7], [500, 2, 8], [900, 3, 10]]);
  });
});
