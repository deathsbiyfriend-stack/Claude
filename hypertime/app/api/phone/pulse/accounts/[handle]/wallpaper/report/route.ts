import { readBody } from "@/lib/api";
import { phone } from "@/lib/phone/me";
import { findAccount } from "@/lib/phone/pulse";
import { phoneReportSchema, reportWallpaper } from "@/lib/phone/reports";

export const POST = phone<"handle">(async ({ me, req, params }) => reportWallpaper(me, (await findAccount(me, params.handle)).id, (await readBody(req, phoneReportSchema)).reason));
