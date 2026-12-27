import { z } from "zod";
import { readBody, route, uuidOr404 } from "@/lib/api";
import { beforeDelete, deletePost, editPost } from "@/lib/forum";
import { postContent } from "@/lib/schemas";
import { requireMember } from "@/lib/viewer";

/** What deleting this post would do, for the question before it. */
export const GET = route<RouteContext<"/api/posts/[id]">>(async (_req, { params }) => beforeDelete(await requireMember(), uuidOr404((await params).id)));

export const PATCH = route<RouteContext<"/api/posts/[id]">>(async (req, { params }) => {
  const viewer = await requireMember();
  const { content } = await readBody(req, z.object({ content: postContent }));
  return editPost(viewer, uuidOr404((await params).id), content);
});

/** Moderators give a reason when it is not their own. */
export const DELETE = route<RouteContext<"/api/posts/[id]">>(async (req, { params }) => {
  const viewer = await requireMember();
  const { reason } = await readBody(req, z.object({ reason: z.string().trim().max(1000).nullish() }));
  return deletePost(viewer, uuidOr404((await params).id), reason || null);
});
