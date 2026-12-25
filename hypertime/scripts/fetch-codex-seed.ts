/**
 * Refreshes prisma/data/codex.json, the entries a new forum starts with, using the same importer
 * moderators use. Run with: npx tsx scripts/fetch-codex-seed.ts
 */
import "dotenv/config";
import { writeFile } from "node:fs/promises";
import { importCodexPage } from "../lib/codex";
import { db } from "../lib/db";

const PAGES = [
  "Hypertime", "Speed Force", "Kryptonite", "Multiverse", "Lazarus Pit", "Anti-Life Equation", "Emotional Spectrum", "Lasso of Truth", "Mother Box",
  "Gotham City", "Metropolis", "Central City", "Themyscira", "Atlantis", "Oa", "Apokolips", "Justice League Watchtower", "Arkham Asylum",
  "Green Lantern Corps (New Earth)", "Court of Owls (Prime Earth)", "Justice Society of America (New Earth)", "Justice League of America (New Earth)",
];

async function main() {
  const drafts = await Promise.all(PAGES.map(async (title) => ({ title, draft: await importCodexPage(title).catch((e: Error) => (console.warn(title, e.message), null)) })));
  for (const { title, draft } of drafts) console.log(draft ? `ok   ${title} -> ${draft.title} [${draft.category}] ${draft.content.length} chars, ${draft.infobox.length} facts${draft.imageUrl ? "" : ", no image"}` : `skip ${title}`);
  const entries = drafts.flatMap((d) => (d.draft ? [d.draft] : [])).map((e) => ({ ...e, truncated: undefined, category: e.title === "Multiverse" ? ("CONCEPT" as const) : e.category }));
  await writeFile("prisma/data/codex.json", `${JSON.stringify(entries, null, 1)}\n`);
  await db.$disconnect();
}
void main();
