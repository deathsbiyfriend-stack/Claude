import { ApiError, readBody, route } from "@/lib/api";
import { db } from "@/lib/db";
import { factionSchema } from "@/lib/schemas";
import { slugFrom } from "@/lib/slug";
import { requireAdmin } from "@/lib/viewer";

export const POST = route(async (req) => {
  await requireAdmin();
  const input = await readBody(req, factionSchema);
  const slug = slugFrom(input.name);
  if (await db.faction.findUnique({ where: { slug } })) throw new ApiError(409, `There is already a faction called ${input.name}.`, { name: "Already taken." });
  await db.faction.create({ data: { ...input, slug } });
  return { slug };
});
