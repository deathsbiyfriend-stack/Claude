import { readBody, route } from "@/lib/api";
import { togglePull } from "@/lib/comics/orders";
import { pullList } from "@/lib/comics/read";
import { requireMember } from "@/lib/viewer";
import { z } from "zod";

export const GET = route(async () => ({ runs: await pullList(await requireMember()) }));
/** Onto the pull list, or off it again. */
export const POST = route(async (req) => togglePull(await requireMember(), (await readBody(req, z.object({ runId: z.uuid() }))).runId));
