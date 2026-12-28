import { uuidOr404 } from "@/lib/api";
import { phone } from "@/lib/phone/me";
import { deletePost, readPost } from "@/lib/phone/pulse";

export const GET = phone<"id">(async ({ me, params }) => ({ post: await readPost(me, uuidOr404(params.id)) }));
export const DELETE = phone<"id">(async ({ me, params }) => deletePost(me, uuidOr404(params.id)));
