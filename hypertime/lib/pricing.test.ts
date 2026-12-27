import { describe, expect, it } from "vitest";
import { priceAtRank, risesWithRank } from "./pricing";
import { SHOP } from "./shop-stock";
import { coinsForPost, WRITING_PAY } from "./writing-coins";

const price = (sku: string) => SHOP.find((i) => i.sku === sku)!.cost;
const reply = coinsForPost(1500);
const ranks = [1, 2, 3, 4, 5, 6].map((order) => priceAtRank(price("rank-token"), order));

describe("shop prices", () => {
  it("go up a quarter for each rank", () => {
    expect([1, 2, 7].map((order) => priceAtRank(400, order))).toEqual([400, 500, 1000]);
    expect(["RANK_UP", "ATTRIBUTE_UP", "RESISTANCE", "CONSUMABLE", "COSMETIC"].map(risesWithRank)).toEqual([true, true, true, false, false]);
  });
  it("ask for 8 replies for the first rank and 2 more for each one after", () => {
    expect(ranks).toEqual([640, 800, 960, 1120, 1280, 1440]);
    expect(ranks.map((p) => p / reply)).toEqual([8, 10, 12, 14, 16, 18]);
  });
  it("never let one post buy a rank, however long it is", () => {
    expect(coinsForPost(20_000)).toBeLessThan(ranks[0]);
    expect(coinsForPost(20_000)).toBe(coinsForPost(WRITING_PAY.longest));
  });
  it("make training cost a quarter more than the same points from a rank", () => {
    for (const order of [2, 3, 4, 5, 6]) expect(priceAtRank(price("attribute-5"), order)).toBe((ranks[order - 1] / 100) * 5 * 1.25);
  });
  it("keep one session of training to about one reply", () => {
    for (const order of [2, 3, 4, 5]) expect(priceAtRank(price("attribute-5"), order)).toBeLessThanOrEqual(reply);
  });
  it("sell health at the same rate in both sizes", () => {
    const rate = (sku: string) => price(sku) / SHOP.find((i) => i.sku === sku)!.value!;
    expect(rate("health-pack")).toBe(rate("lazarus-vial"));
  });
});
