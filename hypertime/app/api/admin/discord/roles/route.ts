import { z } from "zod";
import { ApiError, readBody, route } from "@/lib/api";
import { getSkeets, wakeSkeets } from "@/lib/skeets/handle";
import { requireAdmin } from "@/lib/viewer";

const choice = z.string().min(1).max(100);
const body = z.union([
  z.strictObject({ choice, role: z.string().regex(/^(\d{5,25}|new|none)$/, "Choose a role from the list.") }),
  z.strictObject({ choice, fold: z.string().regex(/^\d{5,25}$/, "Choose a role from the list.") }),
  z.strictObject({ making: z.boolean() }),
]);

/** Which role is behind a choice in Skeets' menus, whether he may make missing ones, and turning two roles for the same thing into one. */
export const PATCH = route(async (req) => {
  const viewer = await requireAdmin();
  const change = await readBody(req, body);
  const skeets = getSkeets();
  if (!skeets) throw new ApiError(503, "Skeets is asleep. Try again once he is awake.");
  const done = "making" in change ? await skeets.letMake(change.making) : "fold" in change ? await skeets.foldRole(change.choice, change.fold, viewer.username) : await skeets.putRole(change.choice, change.role);
  if (done.error) throw new ApiError(409, done.error);
  wakeSkeets();
  return done;
});
