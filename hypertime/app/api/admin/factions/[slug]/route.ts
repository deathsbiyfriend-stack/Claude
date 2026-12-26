import { ApiError, readBody, route } from "@/lib/api";
import { db } from "@/lib/db";
import { factionSchema } from "@/lib/schemas";
import { requireAdmin } from "@/lib/viewer";

type Ctx = RouteContext<"/api/admin/factions/[slug]">;

/** The address stays the same when the name changes, so old links keep working. */
export const PATCH = route<Ctx>(async (req, { params }) => {
  await requireAdmin();
  await db.faction.update({ where: { slug: (await params).slug }, data: await readBody(req, factionSchema) });
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  await requireAdmin();
  const { slug } = await params;
  const faction = await db.faction.findUniqueOrThrow({ where: { slug }, include: { _count: { select: { members: true, threads: true } } } });
  if (faction._count.members > 0 || faction._count.threads > 0) throw new ApiError(409, `${faction.name} has members or threads, so it cannot be deleted. You can rename it instead.`);
  await db.faction.delete({ where: { slug } });
});
