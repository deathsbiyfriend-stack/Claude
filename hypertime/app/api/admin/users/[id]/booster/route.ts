import { z } from "zod";
import { readBody, route, uuidOr404 } from "@/lib/api";
import { setGift } from "@/lib/boosters/admin";
import { requireAdmin } from "@/lib/viewer";

const schema = z.object({
  tier: z.number().int().min(0).max(3),
  until: z.iso.date("Choose a day.").nullish(),
  reason: z.string().trim().min(3, "Say why, in a few words. It goes in the log.").max(300),
});

export const PATCH = route<RouteContext<"/api/admin/users/[id]/booster">>(async (req, { params }) => {
  const viewer = await requireAdmin();
  const { tier, until, reason } = await readBody(req, schema);
  // The day they pick is the last one, so it runs until the end of it.
  await setGift(viewer, uuidOr404((await params).id), tier, until ? new Date(`${until}T23:59:59Z`) : null, reason);
});
