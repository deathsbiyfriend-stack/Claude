import { readBody, uuidOr404 } from "@/lib/api";
import { phone } from "@/lib/phone/me";
import { phoneReportSchema, reportPulse } from "@/lib/phone/reports";

export const POST = phone<"id">(async ({ me, req, params }) => reportPulse(me, "comment", uuidOr404(params.id), (await readBody(req, phoneReportSchema)).reason));
