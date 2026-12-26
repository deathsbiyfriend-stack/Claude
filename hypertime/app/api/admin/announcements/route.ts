import { readBody, route } from "@/lib/api";
import { db } from "@/lib/db";
import { announcementSchema } from "@/lib/schemas";
import { wakeSkeets } from "@/lib/skeets/handle";
import { requireAdmin } from "@/lib/viewer";

export const POST = route(async (req) => {
  const viewer = await requireAdmin();
  const { id } = await db.announcement.create({ data: { ...(await readBody(req, announcementSchema)), authorId: viewer.id } });
  wakeSkeets();
  return { id };
});
