import { readBody, route } from "@/lib/api";
import { isAdult } from "@/lib/comics/access";
import { vote } from "@/lib/comics/prizes";
import { requireMember } from "@/lib/viewer";
import { z } from "zod";

export const POST = route(async (req) => {
  const viewer = await requireMember();
  return vote(viewer, "LETTER", (await readBody(req, z.object({ letterId: z.uuid() }))).letterId, await isAdult(viewer));
});
