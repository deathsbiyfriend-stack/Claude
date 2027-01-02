import { readBody, uuidOr404 } from "@/lib/api";
import { phone } from "@/lib/phone/me";
import { answerSchema, answerStatus } from "@/lib/phone/statuses";

export const POST = phone<"id">(async ({ me, req, params }) => answerStatus(me, uuidOr404(params.id), await readBody(req, answerSchema)));
