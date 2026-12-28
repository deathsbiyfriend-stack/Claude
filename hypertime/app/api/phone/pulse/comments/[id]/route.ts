import { uuidOr404 } from "@/lib/api";
import { phone } from "@/lib/phone/me";
import { deleteComment } from "@/lib/phone/pulse";

export const DELETE = phone<"id">(async ({ me, params }) => deleteComment(me, uuidOr404(params.id)));
