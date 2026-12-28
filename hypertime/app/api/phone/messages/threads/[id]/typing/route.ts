import { uuidOr404 } from "@/lib/api";
import { sayTyping } from "@/lib/phone/chats";
import { phone } from "@/lib/phone/me";

export const POST = phone<"id">(async ({ me, params }) => sayTyping(me, uuidOr404(params.id)));
