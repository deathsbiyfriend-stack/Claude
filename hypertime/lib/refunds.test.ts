import { describe, expect, it } from "vitest";
import { coinsBack, fullUntil, REFUNDS, whyLess } from "./refunds";

const now = new Date("2027-01-10T12:00:00Z");
const ago = (days: number) => ({ fullUntil: fullUntil(new Date(now.getTime() - days * 24 * 60 * 60_000)) });

describe("coins that come back", () => {
  it("is everything in the first week and half after it", () => {
    expect(coinsBack({ cost: 301, boostCoins: 0 }, true)).toEqual({ back: 301, boost: 0 });
    expect(coinsBack({ cost: 301, boostCoins: 0 }, false)).toEqual({ back: 150, boost: 0 });
  });
  it("gives boost coins back as boost coins", () => {
    expect(coinsBack({ cost: 300, boostCoins: 200 }, true)).toEqual({ back: 300, boost: 200 });
    expect(coinsBack({ cost: 300, boostCoins: 200 }, false)).toEqual({ back: 150, boost: 100 });
    // Rounded up: a coin from a boost never comes back as an ordinary one.
    expect(coinsBack({ cost: 3, boostCoins: 1 }, false)).toEqual({ back: 1, boost: 1 });
    for (let cost = 0; cost < 60; cost++) for (let boostCoins = 0; boostCoins <= cost; boostCoins++) for (const full of [true, false]) {
      const { back, boost } = coinsBack({ cost, boostCoins }, full);
      expect(back).toBeLessThanOrEqual(cost);
      expect(boost).toBeLessThanOrEqual(back);
      expect(boost).toBeLessThanOrEqual(boostCoins);
      expect(back - boost).toBeLessThanOrEqual(cost - boostCoins);
    }
  });
  it("says why it is only a part", () => {
    expect(whyLess(ago(0), 0, null, now)).toBeNull();
    expect(whyLess(ago(6.9), REFUNDS.fullTimes - 1, null, now)).toBeNull();
    expect(whyLess(ago(7.1), 0, null, now)).toMatch(/more than 7 days/);
    expect(whyLess(ago(1), REFUNDS.fullTimes, null, now)).toMatch(/3 full refunds/);
    expect(whyLess(ago(1), 0, "You have written with it, so half comes back.", now)).toMatch(/written/);
  });
});
