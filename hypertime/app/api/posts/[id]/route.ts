import { z } from "zod";
import { readBody, route, uuidOr404 } from "@/lib/api";
import { editPost } from "@/lib/forum";
import { postContent } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

export const PATCH = route<RouteContext<"/api/posts/[id]">>(async (req, { params }) => {
  const viewer = await requireViewer();
  const { content } = await readBody(req, z.object({ content: postContent }));
  return editPost(viewer, uuidOr404((await params).id), content);
});
