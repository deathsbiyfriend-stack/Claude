import { readBody, route } from "@/lib/api";
import { applyRankToken } from "@/lib/economy";
import { rankTokenSchema } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

export const POST = route(async (req) => {
  const viewer = await requireViewer();
  const { itemId, characterId } = await readBody(req, rankTokenSchema);
  return applyRankToken(viewer.id, itemId, characterId);
});
