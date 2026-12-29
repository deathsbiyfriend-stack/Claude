import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_RANKS } from "../stats";
import { unlocksAt, unlocksBetween } from "../unlocks";
import { isFree, itemName, mayWear, pieceOf, PIECES, piecesLent, piecesOf, PART_KEYS, STOCKED, TROPHIES } from "./catalog";
import { CARD_STOCK } from "./stock";

const nothing = new Set<string>();

describe("the decorations", () => {
  it("gives every kind something free to start with", () => {
    for (const part of PART_KEYS) expect(piecesOf(part).filter(isFree).length, part).toBeGreaterThan(0);
  });
  it("has one way to get each piece", () => {
    for (const p of PIECES) expect([p.price !== undefined, p.rank !== undefined, Boolean(p.trophy), p.booster !== undefined].filter(Boolean).length, p.sku).toBeLessThanOrEqual(1);
    expect(new Set(PIECES.map((p) => p.sku)).size).toBe(PIECES.length);
    expect(new Set(CARD_STOCK.map((s) => s.name)).size).toBe(CARD_STOCK.length);
  });
  it("only asks for ranks that exist", () => {
    for (const p of PIECES) if (p.rank !== undefined) expect(DEFAULT_RANKS.map((r) => r.order)).toContain(p.rank);
  });
  it("lets nobody wear what they have not got", () => {
    const [circle, laurel, trophy] = [pieceOf("frame", "circle")!, pieceOf("frame", "laurel")!, TROPHIES[0]];
    expect(mayWear(circle, nothing, 7)).toBe(false);
    expect(mayWear(circle, new Set([circle.sku]), 1)).toBe(true);
    expect([1, 2, 7].map((rank) => mayWear(laurel, nothing, rank))).toEqual([false, true, true]);
    expect(mayWear(trophy, nothing, 7)).toBe(false);
  });
  it("lends boosters their pieces, and sells them to nobody", () => {
    expect([0, 1, 2, 3].map((tier) => piecesLent(tier).map(itemName))).toEqual([
      [],
      ["Patron’s Gold frame", "Gilded Motes", "Golden Shimmer"],
      ["Patron’s Gold frame", "Gilded Motes", "Guardian Aurora", "Golden Shimmer", "Patron’s Script nameplate"],
      ["Patron’s Gold frame", "Guardian’s Halo frame", "Gilded Motes", "Guardian Aurora", "Golden Shimmer", "Patron’s Script nameplate"],
    ]);
    const gold = pieceOf("frame", "patron")!;
    expect(mayWear(gold, nothing, 7)).toBe(false);
    expect(mayWear(gold, new Set(piecesLent(1).map((p) => p.sku)), 1)).toBe(true);
    expect(STOCKED.some((p) => p.booster)).toBe(false);
  });
  it("never puts a trophy on sale", () => {
    for (const t of TROPHIES) expect(CARD_STOCK.find((s) => s.sku === t.sku)).toMatchObject({ available: false, cost: 0, design: { trophy: true } });
  });
});

/** A forum that is already running gets its stock from the migration, and a new one from the seed. */
describe("the migration that stocks the shop", () => {
  const sql = ["20261229100200_card_stock", "20270106100000_boosters", "20270114100000_nemesis"].map((name) => readFileSync(path.join(import.meta.dirname, `../../prisma/migrations/${name}/migration.sql`), "utf8")).join("\n");
  const quoted = (text: string) => `'${text.replaceAll("'", "''")}'`;
  it("adds exactly what the catalog lists", () => {
    const rows = sql.split("\n").filter((line) => line.includes("gen_random_uuid()"));
    expect(rows).toHaveLength(STOCKED.length);
    for (const s of CARD_STOCK) expect(rows.find((r) => r.includes(quoted(s.sku))), s.sku).toContain(`${quoted(s.name)}, ${quoted(s.description)}, 'COSMETIC', 'CARD', ${s.cost}, '${JSON.stringify(s.design)}', ${s.available})`);
  });
});

describe("what a rank unlocks", () => {
  it("brings the third attack at Mythological and the third passive at Champion", () => {
    const named = Object.fromEntries(DEFAULT_RANKS.map((r) => [r.rankName, unlocksAt(r.order)]));
    expect(named.Epic).toEqual([]);
    expect(named.Mythological).toContain("Room for 3 attacks");
    expect(named.Champion).toContain("Room for 3 passive abilities");
    expect(Object.values(named).flat().filter((u) => u.startsWith("Room"))).toHaveLength(2);
  });
  it("adds up everything on the way when several ranks go by at once", () => {
    expect(unlocksBetween(1, 5)).toEqual([2, 3, 4, 5].flatMap(unlocksAt));
    expect(unlocksBetween(3, 3)).toEqual([]);
    expect(unlocksBetween(5, 2)).toEqual([]);
    expect(unlocksBetween(1, 2)).toContain(`${itemName(pieceOf("frame", "laurel")!)} for their card`);
  });
});
