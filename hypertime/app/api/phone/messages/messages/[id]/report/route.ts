import { readBody, uuidOr404 } from "@/lib/api";
import { phone } from "@/lib/phone/me";
import { phoneReportSchema, reportMessage } from "@/lib/phone/reports";

export const POST = phone<"id">(async ({ me, req, params }) => reportMessage(me, uuidOr404(params.id), (await readBody(req, phoneReportSchema)).reason));
