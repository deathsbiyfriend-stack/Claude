import { ApiError, readBody, route } from "@/lib/api";
import { db } from "@/lib/db";
import { arrangeBoards, saveBoard } from "@/lib/boards";
import { boardOrderSchema, boardSchema } from "@/lib/schemas";
import { slugFrom } from "@/lib/slug";
import { requireAdmin } from "@/lib/viewer";

const DEFAULT_ART = "/art/assembled.webp";

export const POST = route(async (req) => {
  await requireAdmin();
  const input = await readBody(req, boardSchema);
  const slug = slugFrom(input.name);
  if (await db.board.findUnique({ where: { slug } })) throw new ApiError(409, `There is already a board called ${input.name}.`, { name: "Already taken." });
  await saveBoard(slug, (tx) => tx.board.create({ data: { ...input, art: input.art ?? DEFAULT_ART, slug, order: 0 } }));
  return { slug };
});

/** The order they are listed in, on the front page and everywhere else. */
export const PUT = route(async (req) => {
  await requireAdmin();
  await arrangeBoards((await readBody(req, boardOrderSchema)).slugs);
});
