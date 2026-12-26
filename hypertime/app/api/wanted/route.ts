import { readBody, route } from "@/lib/api";
import { wantedSchema } from "@/lib/schemas";
import { requireMember } from "@/lib/viewer";
import { addWanted } from "@/lib/wanted";

export const POST = route(async (req) => addWanted(await requireMember(), await readBody(req, wantedSchema)));
