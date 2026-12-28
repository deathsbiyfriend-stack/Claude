import { uuidOr404 } from "@/lib/api";
import { markRead } from "@/lib/phone/chats";
import { phone } from "@/lib/phone/me";

export const POST = phone<"id">(async ({ me, params }) => markRead(me, uuidOr404(params.id)));
