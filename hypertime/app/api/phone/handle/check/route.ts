import { z } from "zod";
import { readBody } from "@/lib/api";
import { checkHandle } from "@/lib/phone/accounts";
import { phone } from "@/lib/phone/me";

export const POST = phone(async ({ me, req }) => checkHandle((await readBody(req, z.object({ handle: z.string().max(60) }))).handle, me.id));
