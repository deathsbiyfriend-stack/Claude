import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PHONE_STOCK } from "./stock";

/** The upgrade writes the phones into the shop of a forum that is already running, and the seed into a new one. */
describe("the phones in the shop", () => {
  const sql = readFileSync(new URL("../../prisma/migrations/20270110100100_phone_os/migration.sql", import.meta.url), "utf8");
  it("are the same after an upgrade as on a new forum", () => {
    const rows = [...sql.matchAll(/^ {2}\(gen_random_uuid\(\), '(phone-[a-z]+)', '([^']+)', '([^']+)', 'COSMETIC', 'PHONE', (\d+), '(\{[^']+\})'\)/gm)];
    expect(rows.map(([, sku, name, description, cost, design]) => ({ sku, name, description, cost: Number(cost), design: JSON.parse(design) }))).toEqual(PHONE_STOCK.map(({ sku, name, description, cost, design }) => ({ sku, name, description, cost, design })));
  });
});
