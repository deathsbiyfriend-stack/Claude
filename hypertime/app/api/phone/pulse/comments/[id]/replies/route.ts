import { uuidOr404 } from "@/lib/api";
import { cursor, phone } from "@/lib/phone/me";
import { listReplies } from "@/lib/phone/pulse";

export const GET = phone<"id">(async ({ me, params, ask }) => listReplies(me, uuidOr404(params.id), cursor(ask("after"))));
