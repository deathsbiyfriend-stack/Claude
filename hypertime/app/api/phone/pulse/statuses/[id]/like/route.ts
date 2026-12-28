import { z } from "zod";
import { readBody, uuidOr404 } from "@/lib/api";
import { phone } from "@/lib/phone/me";
import { likeStatus } from "@/lib/phone/statuses";

export const POST = phone<"id">(async ({ me, req, params }) => likeStatus(me, uuidOr404(params.id), (await readBody(req, z.object({ on: z.boolean() }))).on));
