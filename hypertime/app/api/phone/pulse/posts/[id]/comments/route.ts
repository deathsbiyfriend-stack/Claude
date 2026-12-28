import { readBody, uuidOr404 } from "@/lib/api";
import { cursor, phone } from "@/lib/phone/me";
import { addComment, commentSchema, listComments } from "@/lib/phone/pulse";

export const GET = phone<"id">(async ({ me, params, ask }) => listComments(me, uuidOr404(params.id), cursor(ask("after"))));
export const POST = phone<"id">(async ({ me, req, params }) => ({ comment: await addComment(me, uuidOr404(params.id), await readBody(req, commentSchema)) }));
