import { z } from "zod";
import { readBody, route, uuidOr404 } from "@/lib/api";
import { cleanCard } from "@/lib/cards/moderate";
import { rejectSchema } from "@/lib/schemas";
import { requireMod } from "@/lib/viewer";

const schema = rejectSchema.extend({ pictures: z.array(z.uuid()).max(12), words: z.boolean() }).refine((r) => r.words || r.pictures.length > 0, { message: "Choose what comes off the card.", path: ["pictures"] });

/** Takes pictures or words off a character's card. */
export const DELETE = route<RouteContext<"/api/moderation/cards/[id]">>(async (req, { params }) => cleanCard(await requireMod(), uuidOr404((await params).id), await readBody(req, schema)));
