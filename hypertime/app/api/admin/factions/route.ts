import { ApiError, readBody, route } from "@/lib/api";
import { db } from "@/lib/db";
import { factionSchema } from "@/lib/schemas";
import { requireAdmin } from "@/lib/viewer";

export const POST = route(async (req) => {
  await requireAdmin();
  const input = await readBody(req, factionSchema);
  const slug = input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!slug) throw new ApiError(422, "The name needs at least one letter or number.");
  return { slug: (await db.faction.create({ data: { ...input, slug } })).slug };
});
