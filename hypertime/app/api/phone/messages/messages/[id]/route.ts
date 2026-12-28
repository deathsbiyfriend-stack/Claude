import { z } from "zod";
import { readBody, uuidOr404 } from "@/lib/api";
import { deleteMessage, editMessage } from "@/lib/phone/chats";
import { phone } from "@/lib/phone/me";
import { LIMITS } from "@/lib/phone/words";

const words = z.object({ content: z.string().trim().max(LIMITS.message, `A message can be at most ${LIMITS.message.toLocaleString("en-US")} characters.`) });
export const PATCH = phone<"id">(async ({ me, req, params }) => ({ message: await editMessage(me, uuidOr404(params.id), (await readBody(req, words)).content) }));
export const DELETE = phone<"id">(async ({ me, params }) => ({ message: await deleteMessage(me, uuidOr404(params.id)) }));
