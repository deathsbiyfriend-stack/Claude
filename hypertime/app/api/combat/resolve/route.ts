import { readBody, route } from "@/lib/api";
import { resolve } from "@/lib/combat";
import { resolveSchema } from "@/lib/schemas";
import { requireMember } from "@/lib/viewer";

export const POST = route(async (req) => resolve(await requireMember(), await readBody(req, resolveSchema)));
