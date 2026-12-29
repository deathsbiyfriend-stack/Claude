import { readBody, route, uuidOr404 } from "@/lib/api";
import { review } from "@/lib/moderation";
import { requireMod } from "@/lib/viewer";
import { z } from "zod";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

const verdict = z.object({ verdict: z.enum(["VERIFIED", "DECLINED"]), comment: z.string().trim().max(1000).nullish().transform((v) => v || null) });
export const PATCH = route<At>(async (req, ctx) => {
  const { verdict: said, comment } = await readBody(req, verdict);
  return review(await requireMod(), { targetType: "NO_PRIZE", targetId: await at(ctx), action: said === "VERIFIED" ? "APPROVE" : "DENY", comment: comment ?? undefined });
});
