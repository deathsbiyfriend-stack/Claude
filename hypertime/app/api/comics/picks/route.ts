import { readBody, route } from "@/lib/api";
import { addPick } from "@/lib/comics/prizes";
import { pickSchema } from "@/lib/comics/schemas";
import { requireMod } from "@/lib/viewer";

export const POST = route(async (req) => addPick(await requireMod(), await readBody(req, pickSchema)));
