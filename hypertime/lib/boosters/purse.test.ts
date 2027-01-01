import { beforeEach, describe, expect, it, vi } from "vitest";

const switches = { higherTiers: false, anyCoins: false };
vi.mock("./state", () => ({ readSwitches: async () => switches }));
const { splitOf } = await import("./purse");

describe("showing both kinds of coins", () => {
  beforeEach(() => void (switches.anyCoins = false));

  it("adds up to the balance", async () => {
    expect(await splitOf({ coins: 705, boostCoins: 205 })).toEqual({ earned: 500, boost: 205 });
    expect(await splitOf({ coins: 300, boostCoins: 300 })).toEqual({ earned: 0, boost: 300 });
  });

  it("never shows more than somebody has, after a post they were paid for is gone", async () => {
    expect(await splitOf({ coins: 200, boostCoins: 300 })).toEqual({ earned: 0, boost: 200 });
  });

  it("says nothing when there is only one kind", async () => {
    expect(await splitOf({ coins: 705, boostCoins: 0 })).toBeNull();
    expect(await splitOf({ coins: -50, boostCoins: 100 })).toBeNull();
    expect(await splitOf({ coins: 0, boostCoins: 0 })).toBeNull();
  });

  it("says nothing while an admin lets every coin buy everything", async () => {
    switches.anyCoins = true;
    expect(await splitOf({ coins: 705, boostCoins: 205 })).toBeNull();
  });
});
