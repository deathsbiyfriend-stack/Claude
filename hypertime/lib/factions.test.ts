import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FACTIONS } from "./factions";
import { factionSchema } from "./schemas";
import { plainName } from "./skeets/names";

const sql = readFileSync("prisma/migrations/20270103100100_teams/migration.sql", "utf8");
const quoted = (text: string) => `'${text.replace(/'/g, "''")}'`;

describe("the starting teams", () => {
  it("are eighteen, each one fit to save from the admin page", () => {
    expect(FACTIONS).toHaveLength(18);
    for (const f of FACTIONS) expect(factionSchema.safeParse(f).success, f.name).toBe(true);
  });

  it("never share an address, a name, or anything Skeets could recognise them by", () => {
    const names = FACTIONS.flatMap((f) => [...new Set([f.name, f.slug, f.room ?? f.slug, ...(f.also ?? [])].map((n) => plainName(n).replace(/-/g, "")))]);
    expect(new Set(names).size).toBe(names.length);
    for (const f of FACTIONS) for (const n of [f.slug, f.room ?? f.slug, ...(f.also ?? [])]) expect(plainName(n)).toBe(n);
  });

  it("reach forums that are already running with the same words", () => {
    const before = ["justice-league", "justice-league-dark", "legion-of-doom", "titans", "lantern-corps"];
    for (const f of FACTIONS) {
      if (before.includes(f.slug)) expect(sql).toContain(`SET "color" = '${f.color}' WHERE "slug" = '${f.slug}'`);
      else expect(sql, f.name).toContain(`(gen_random_uuid(), ${[f.slug, f.name, f.motto, f.about, f.color].map(quoted).join(", ")})`);
    }
  });
});
