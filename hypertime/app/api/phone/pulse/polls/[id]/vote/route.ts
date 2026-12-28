import { z } from "zod";
import { readBody, uuidOr404 } from "@/lib/api";
import { phone } from "@/lib/phone/me";
import { vote } from "@/lib/phone/pulse";

export const POST = phone<"id">(async ({ me, req, params }) => ({ poll: await vote(me, uuidOr404(params.id), (await readBody(req, z.object({ optionId: z.uuid() }))).optionId) }));
