import { attachable } from "@/lib/phone/home";
import { cursor, phone } from "@/lib/phone/me";

/** What a post on Pulse can point to. */
export const GET = phone(async ({ me, ask }) => attachable(me, { threadId: cursor(ask("thread")), eventId: cursor(ask("event")) }));
