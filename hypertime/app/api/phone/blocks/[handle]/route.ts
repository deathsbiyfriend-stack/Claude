import { z } from "zod";
import { readBody } from "@/lib/api";
import { phone } from "@/lib/phone/me";
import { block } from "@/lib/phone/pulse";

export const POST = phone<"handle">(async ({ me, req, params }) => block(me, params.handle, (await readBody(req, z.object({ on: z.boolean() }))).on));
