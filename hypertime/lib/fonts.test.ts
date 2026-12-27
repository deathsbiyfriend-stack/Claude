import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FONT_STOCK } from "./cards/stock";
import { FONTS, fontsIn, mayUse, PAID_FONTS } from "./fonts";

const root = path.join(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("the fonts", () => {
  const loaded = [...read("app/fonts.css").matchAll(/@import "(.+?)"/g)].map((m) => path.join(root, "node_modules", m[1]));
  const families = new Set(loaded.flatMap((file) => [...readFileSync(file, "utf8").matchAll(/font-family: '(.+?)'/g)].map((m) => m[1])));

  it("loads every one of them from this site", () => {
    for (const file of loaded) expect(existsSync(file), file).toBe(true);
    for (const f of FONTS.slice(2)) expect(families, f.name).toContain(f.css.split(",")[0].replaceAll('"', ""));
  });
  it("starts everybody off with a good few, and names each one once", () => {
    expect(FONTS.length - PAID_FONTS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(FONTS.map((f) => f.name)).size).toBe(FONTS.length);
  });
  it("finds the ones a post asks for", () => {
    expect(fontsIn("[font=neon]a[/font] [FONT=Neon]b[/font] [font=horror]c[/font] [font=zzz]d[/font]").map((f) => f.key)).toEqual(["horror", "neon"]);
  });
  it("asks for a purchase only where there is a price", () => {
    const [free, paid] = [FONTS[0], PAID_FONTS[0]];
    expect([mayUse(free, new Set()), mayUse(paid, new Set()), mayUse(paid, new Set([paid.sku]))]).toEqual([true, false, true]);
  });
});

/** A forum that is already running gets its stock from the migration, and a new one from the seed. */
it("stocks the shop with exactly the fonts that have a price", () => {
  // 20270107100000_purchases changed one description, when refunds arrived.
  const stock = read("prisma/migrations/20270102100200_font_stock/migration.sql").replace("Step right up. No refunds.", "Step right up. Everybody wins a prize.");
  const rows = stock.split("\n").filter((line) => line.includes("gen_random_uuid()"));
  const quoted = (text: string) => `'${text.replaceAll("'", "''")}'`;
  expect(rows).toHaveLength(FONT_STOCK.length);
  for (const s of FONT_STOCK) expect(rows.find((r) => r.includes(quoted(s.sku))), s.sku).toContain(`${quoted(s.name)}, ${quoted(s.description)}, 'COSMETIC', 'FONT', ${s.cost}, '${JSON.stringify(s.design)}', true)`);
});
