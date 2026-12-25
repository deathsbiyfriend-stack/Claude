import { readBody, route } from "@/lib/api";
import { db } from "@/lib/db";
import { profileSchema } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

export const PATCH = route(async (req) => {
  const viewer = await requireViewer();
  const input = await readBody(req, profileSchema);
  const data = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined).map(([k, v]) => [k, v || null]));
  await db.user.update({ where: { id: viewer.id }, data });
});
