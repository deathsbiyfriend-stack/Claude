import { ApiError, readBody, route } from "@/lib/api";
import { db } from "@/lib/db";
import { boardSchema } from "@/lib/schemas";
import { slugFrom } from "@/lib/slug";
import { requireAdmin } from "@/lib/viewer";

const DEFAULT_ART = "/art/assembled.webp";

export const POST = route(async (req) => {
  await requireAdmin();
  const input = await readBody(req, boardSchema);
  const slug = slugFrom(input.name);
  if (await db.board.findUnique({ where: { slug } })) throw new ApiError(409, `There is already a board called ${input.name}.`, { name: "Already taken." });
  const last = await db.board.aggregate({ _max: { order: true } });
  await db.board.create({ data: { ...input, art: input.art ?? DEFAULT_ART, slug, order: (last._max.order ?? 0) + 10 } });
  return { slug };
});
