import { readBody, route, uuidOr404 } from "@/lib/api";
import { closeSchema } from "@/lib/schemas";
import { lockThread } from "@/lib/threads/closing";
import { requireMember } from "@/lib/viewer";

export const POST = route<RouteContext<"/api/threads/[id]/lock">>(async (req, { params }) => {
  const viewer = await requireMember();
  // Nothing has to be said about how it ends.
  const input = req.headers.get("content-length") === "0" || !req.headers.get("content-type") ? {} : await readBody(req, closeSchema);
  return lockThread(viewer, uuidOr404((await params).id), input);
});
