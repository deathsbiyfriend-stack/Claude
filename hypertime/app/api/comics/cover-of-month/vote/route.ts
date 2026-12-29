import { readBody, route } from "@/lib/api";
import { isAdult } from "@/lib/comics/access";
import { vote } from "@/lib/comics/prizes";
import { requireMember } from "@/lib/viewer";
import { z } from "zod";

export const POST = route(async (req) => {
  const viewer = await requireMember();
  return vote(viewer, "COVER", (await readBody(req, z.object({ coverId: z.uuid() }))).coverId, await isAdult(viewer));
});
