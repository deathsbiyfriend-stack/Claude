import { z } from "zod";
import { readBody, route } from "@/lib/api";
import { searchEntries } from "@/lib/codex";
import { db } from "@/lib/db";
import { codexCategory, codexCreateSchema } from "@/lib/schemas";
import { queueChanged } from "@/lib/notify";
import { requireMod } from "@/lib/viewer";

const query = z.object({ q: z.string().trim().max(200).default(""), category: codexCategory.optional() });

/** Searches approved entries only. */
export const GET = route(async (req) => {
  const { q, category } = query.parse(Object.fromEntries(req.nextUrl.searchParams));
  return { entries: q ? await searchEntries(q, { category }) : [] };
});

/** An entry written from scratch, for lore the wiki does not have. It still goes through review. */
export const POST = route(async (req) => {
  const viewer = await requireMod();
  const entry = await db.codexEntry.create({ data: { ...(await readBody(req, codexCreateSchema)), importedById: viewer.id } });
  queueChanged();
  return { id: entry.id };
});
