import { readBody, route } from "@/lib/api";
import { buyRank } from "@/lib/economy";
import { rankUpSchema } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

export const POST = route(async (req) => {
  const viewer = await requireViewer();
  return buyRank(viewer.id, await readBody(req, rankUpSchema));
});
