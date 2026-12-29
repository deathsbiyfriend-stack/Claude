import { readBody, route } from "@/lib/api";
import { designate } from "@/lib/nemesis/nemesis";
import { designateSchema } from "@/lib/nemesis/schemas";
import { requireMember } from "@/lib/viewer";

export const POST = route(async (req) => designate(await requireMember(), await readBody(req, designateSchema)));
