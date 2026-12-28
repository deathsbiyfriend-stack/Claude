import { readBody, uuidOr404 } from "@/lib/api";
import { react, reactionSchema } from "@/lib/phone/chats";
import { phone } from "@/lib/phone/me";

export const POST = phone<"id">(async ({ me, req, params }) => ({ message: await react(me, uuidOr404(params.id), (await readBody(req, reactionSchema)).emoji) }));
