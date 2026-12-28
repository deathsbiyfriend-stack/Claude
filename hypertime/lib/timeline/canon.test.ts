import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The past is fog until players write it. So the project itself may not name a single event from the comics on the
 * Time Stream: not in the migration, the seeds, the words on the page or the comments. This reads all of it.
 */
const ROOT = path.join(import.meta.dirname, "../..");
const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8");
const under = (folder: string) =>
  readdirSync(path.join(ROOT, folder), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && /\.(tsx?|css|sql)$/.test(f.name) && !f.name.endsWith(".test.ts"))
    .map((f) => path.relative(ROOT, path.join(f.parentPath, f.name)));

const MIGRATION = `prisma/migrations/${readdirSync(path.join(ROOT, "prisma/migrations")).find((m) => m.endsWith("_time_stream"))}/migration.sql`;
const FILES = [
  MIGRATION,
  ...["app/timeline", "app/api/timeline", "app/admin/timeline", "components/timeline", "lib/timeline"].flatMap(under),
  "components/admin/eras.tsx",
  "components/moderation/event-review.tsx",
  "lib/skeets/commands/timeline.ts",
];

// "Flashpoint" is only here as the name of a kind of event, so what gives it away is the words around it.
const COMICS = [
  /\bcris[ei]s\b/i, /anti-?monitor/i, /infinite earths/i, /\breboot/i, /\bretcon/i, /pariah/i, /harbinger/i, /multivers/i, /zero hour/i, /new 52/i, /\brebirth\b/i, /doomsday/i, /knightfall/i, /no man['’]s land/i, /death in the family/i,
  /killing joke/i, /death of superman/i, /blackest night/i, /brightest day/i, /sinestro corps war/i, /our worlds at war/i, /final night/i, /armageddon/i, /millennium/i, /year one\b/i, /flashpoint paradox/i, /thomas wayne/i, /reverse.flash/i,
  /convergence/i, /doomsday clock/i, /dark nights/i, /death metal/i, /speed force/i, /emerald twilight/i, /identity crisis/i, /\bearth-(?:\d+|prime|two|one)\b/i,
];

describe("soft canon", () => {
  it("names nothing from the comics in the copy, the comments or the data", () => {
    expect(FILES.length).toBeGreaterThan(30);
    const found = FILES.flatMap((file) => COMICS.flatMap((word) => read(file).match(word)?.[0] ?? []).map((word) => `${file}: ${word}`));
    expect(found).toEqual([]);
  });

  it("seeds five eras and not one event, Fixed Point, Flashpoint or branch", () => {
    const sql = read(MIGRATION).replace(/--.*$/gm, "");
    expect([...sql.matchAll(/INSERT INTO\s+"?(\w+)"?/gi)].map((m) => m[1])).toEqual(["timeline_eras"]);
    for (const seed of ["prisma/seed.ts", "prisma/seed-demo.ts"]) expect(read(seed)).not.toMatch(/timeline/i);
  });

  it("uses exactly the five eras that were agreed", () => {
    const sql = read(MIGRATION);
    const eras = [...sql.matchAll(/\(\s*(?:gen_random_uuid\(\)|'[0-9a-f-]{36}'),\s*(\d),\s*(\d+),\s*(\d+),\s*'((?:[^']|'')*)',\s*'((?:[^']|'')*)'/g)].map((m) => m.slice(1, 6).join("|"));
    expect(eras).toEqual([
      "1|0|3|The Early Days|Before anyone called them heroes. Scattered names, no teams.",
      "2|4|7|The First Age|The first teams form. The public notices. A new normal.",
      "3|8|10|The Turning|Something changed. Records are thin and contradictory.",
      "4|11|13|The Rebuilding|New rosters, new names, old wounds. The world adjusts.",
      "5|14|15|Now|The present. Ongoing threads, current status quo.",
    ]);
  });
});
