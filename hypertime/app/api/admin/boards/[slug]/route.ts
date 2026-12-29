import { ApiError, readBody, route } from "@/lib/api";
import { saveBoard } from "@/lib/boards";
import { db } from "@/lib/db";
import { boardSchema } from "@/lib/schemas";
import { requireAdmin } from "@/lib/viewer";

type Ctx = RouteContext<"/api/admin/boards/[slug]">;

/** The address stays the same when the name changes, so old links keep working. */
export const PATCH = route<Ctx>(async (req, { params }) => {
  await requireAdmin();
  const { art, ...input } = await readBody(req, boardSchema);
  const { slug } = await params;
  await saveBoard(slug, (tx) => tx.board.update({ where: { slug }, data: { ...input, art: art ?? undefined } }));
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  await requireAdmin();
  const { slug } = await params;
  const threads = await db.thread.count({ where: { category: slug } });
  if (threads > 0) throw new ApiError(409, `This board has ${threads} ${threads === 1 ? "thread" : "threads"}, so it cannot be deleted. You can rename it instead.`);
  await db.board.delete({ where: { slug } });
});
