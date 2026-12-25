import { readBody, route, uuidOr404 } from "@/lib/api";
import { db } from "@/lib/db";
import { announcementSchema } from "@/lib/schemas";
import { requireAdmin } from "@/lib/viewer";

type Ctx = RouteContext<"/api/admin/announcements/[id]">;

export const PATCH = route<Ctx>(async (req, { params }) => {
  await requireAdmin();
  await db.announcement.update({ where: { id: uuidOr404((await params).id) }, data: await readBody(req, announcementSchema) });
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  await requireAdmin();
  await db.announcement.delete({ where: { id: uuidOr404((await params).id) } });
});
