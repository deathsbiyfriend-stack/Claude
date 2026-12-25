import { readBody, route } from "@/lib/api";
import { review } from "@/lib/moderation";
import { reviewSchema } from "@/lib/schemas";
import { requireMod } from "@/lib/viewer";

export const POST = route(async (req) => review(await requireMod(), await readBody(req, reviewSchema)));
