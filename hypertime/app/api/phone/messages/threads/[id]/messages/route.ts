import { readBody, uuidOr404 } from "@/lib/api";
import { listMessages, messageSchema, sendMessage } from "@/lib/phone/chats";
import { cursor, phone } from "@/lib/phone/me";

export const GET = phone<"id">(async ({ me, params, ask }) => listMessages(me, uuidOr404(params.id), cursor(ask("before"))));
export const POST = phone<"id">(async ({ me, req, params }) => ({ message: await sendMessage(me, uuidOr404(params.id), await readBody(req, messageSchema)) }));
