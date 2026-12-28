import { readBody } from "@/lib/api";
import { phone } from "@/lib/phone/me";
import { statusSchema } from "@/lib/phone/pulse";
import { addStatus } from "@/lib/phone/statuses";

export const POST = phone(async ({ me, req }) => ({ status: await addStatus(me, await readBody(req, statusSchema)) }));
