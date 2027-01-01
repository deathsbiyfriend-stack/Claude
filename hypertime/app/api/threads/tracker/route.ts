import { z } from "zod";
import { route } from "@/lib/api";
import { tracker } from "@/lib/threads/tracker";
import { TURNS } from "@/lib/threads/turns";
import { requireViewer } from "@/lib/viewer";

const query = z.object({ characterId: z.uuid("There is no such character.").optional(), status: z.enum(TURNS, "There is no such status.").optional() });

/** Every thread the characters of whoever asks are in, with whose turn it is. */
export const GET = route(async (req) => tracker(await requireViewer(), query.parse(Object.fromEntries(req.nextUrl.searchParams))));
