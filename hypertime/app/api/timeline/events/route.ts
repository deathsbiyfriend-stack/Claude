import { readBody, route } from "@/lib/api";
import { eventSchema } from "@/lib/schemas";
import { addEvent } from "@/lib/timeline/events";
import { requireMember } from "@/lib/viewer";

export const POST = route(async (req) => addEvent(await requireMember(), await readBody(req, eventSchema)));
