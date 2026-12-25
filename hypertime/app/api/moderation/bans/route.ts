import { readBody, route } from "@/lib/api";
import { banUser } from "@/lib/bans";
import { banSchema } from "@/lib/schemas";
import { requireMod } from "@/lib/viewer";

export const POST = route(async (req) => banUser(await requireMod(), await readBody(req, banSchema)));
