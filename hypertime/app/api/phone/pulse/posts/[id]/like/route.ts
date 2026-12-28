import { z } from "zod";
import { readBody, uuidOr404 } from "@/lib/api";
import { phone } from "@/lib/phone/me";
import { likePost } from "@/lib/phone/pulse";

export const POST = phone<"id">(async ({ me, req, params }) => likePost(me, uuidOr404(params.id), (await readBody(req, z.object({ on: z.boolean().optional() }))).on));
