import { z } from "zod";
import { readBody, route } from "@/lib/api";
import { listRoster } from "@/lib/characters";
import { createNpc, myCast } from "@/lib/npcs/cast";
import { npcSchema } from "@/lib/schemas";
import { requireMember, requireViewer } from "@/lib/viewer";

const query = z.object({ owner: z.string().trim().max(24).default("me") });

/** `?owner=me` is your own cast, whatever state it is in. With a username, it is what everybody can see. */
export const GET = route(async (req) => {
  const { owner } = query.parse(Object.fromEntries(req.nextUrl.searchParams));
  if (owner === "me") {
    const { room, cast } = await myCast(await requireViewer());
    return { npcs: cast, count: room.count, cap: room.cap };
  }
  return { npcs: await listRoster({ cast: "only", player: owner }) };
});

export const POST = route(async (req) => createNpc(await requireMember(), await readBody(req, npcSchema)));
