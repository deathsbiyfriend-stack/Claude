import { readBody } from "@/lib/api";
import { phone } from "@/lib/phone/me";
import { createPost, postSchema } from "@/lib/phone/pulse";

export const POST = phone(async ({ me, req }) => ({ post: await createPost(me, await readBody(req, postSchema)) }));
