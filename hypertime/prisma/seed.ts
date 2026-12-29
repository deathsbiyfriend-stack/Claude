/**
 * What every new forum needs: ranks, shop stock, factions and a starter Codex.
 * Safe to run again. It only adds what is missing, so prices and ranks changed in /admin stay put.
 */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { db } from "../lib/db";
import { starterRows } from "../lib/factions";
import { SHOP } from "../lib/shop-stock";
import { DEFAULT_RANKS } from "../lib/stats";
import type { CodexCategory } from "../generated/prisma/enums";
import { CARD_STOCK, FONT_STOCK } from "../lib/cards/stock";
import { COMIC_STOCK } from "../lib/comics/finishes";
import { presetRows } from "../lib/comics/presets";
import { PHONE_STOCK } from "../lib/phone/stock";
import type { Prisma } from "../generated/prisma/client";

export async function seedCore() {
  if ((await db.rankThreshold.count()) === 0) await db.rankThreshold.createMany({ data: DEFAULT_RANKS });
  await db.shopItem.createMany({ data: [...SHOP, ...CARD_STOCK, ...FONT_STOCK, ...PHONE_STOCK, ...COMIC_STOCK], skipDuplicates: true });
  await db.comicInteriorPreset.createMany({ data: presetRows, skipDuplicates: true });
  await db.faction.createMany({ data: starterRows(), skipDuplicates: true });

  type Entry = { title: string; category: CodexCategory; summary: string; content: string; infobox: Prisma.InputJsonValue; imageUrl: string | null; sourceUrl: string };
  const codex = JSON.parse(await readFile(new URL("./data/codex.json", import.meta.url), "utf8")) as Entry[];
  await db.codexEntry.createMany({ data: codex.map((e) => ({ ...e, moderationStatus: "APPROVED" as const })), skipDuplicates: true });

  const [ranks, items, factions, entries] = await Promise.all([db.rankThreshold.count(), db.shopItem.count(), db.faction.count(), db.codexEntry.count()]);
  console.log(`Seeded: ${ranks} ranks, ${items} shop items, ${factions} factions, ${entries} Codex entries.`);
}

if (process.argv[1]?.endsWith("seed.ts")) {
  seedCore()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => db.$disconnect());
}
