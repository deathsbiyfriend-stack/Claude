import { readBody, route } from "@/lib/api";
import { pulseReviewSchema, reviewPulse } from "@/lib/phone/desk";
import { requireMod } from "@/lib/viewer";

/** Takes something off Pulse, or puts it up. */
export const POST = route(async (req) => reviewPulse(await requireMod(), await readBody(req, pulseReviewSchema)));
