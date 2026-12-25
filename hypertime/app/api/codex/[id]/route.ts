import { readBody, route, uuidOr404 } from "@/lib/api";
import { db } from "@/lib/db";
import { audit } from "@/lib/moderation";
import { queueChanged } from "@/lib/notify";
import { codexPatchSchema } from "@/lib/schemas";
import { requireMod } from "@/lib/viewer";

type Ctx = RouteContext<"/api/codex/[id]">;

export const PATCH = route<Ctx>(async (req, { params }) => {
  const viewer = await requireMod();
  const id = uuidOr404((await params).id);
  const data = await readBody(req, codexPatchSchema);
  await db.codexEntry.update({ where: { id }, data: { ...data, ...(data.annotation !== undefined ? { annotation: data.annotation || null } : {}) } });
  await audit(viewer.id, { targetType: "CODEX", targetId: id, action: "EDIT" });
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const viewer = await requireMod();
  const id = uuidOr404((await params).id);
  const entry = await db.codexEntry.delete({ where: { id } });
  await audit(viewer.id, { targetType: "CODEX", targetId: id, action: "DELETE", comment: entry.title });
  queueChanged();
});
