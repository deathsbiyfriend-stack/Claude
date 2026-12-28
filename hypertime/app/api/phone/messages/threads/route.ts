import { z } from "zod";
import { readBody } from "@/lib/api";
import { listChats, openChat } from "@/lib/phone/chats";
import { phone } from "@/lib/phone/me";

export const GET = phone(async ({ me, ask }) => ({ chats: await listChats(me, (ask("q") ?? "").slice(0, 80)) }));
/** Opens the chat with somebody, whether or not there was one. */
export const POST = phone(async ({ me, req }) => openChat(me, (await readBody(req, z.object({ handle: z.string().max(60) }))).handle));
