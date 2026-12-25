import { readBody, route } from "@/lib/api";
import { buyItem } from "@/lib/economy";
import { buySchema } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

export const POST = route(async (req) => {
  const viewer = await requireViewer();
  return buyItem(viewer.id, await readBody(req, buySchema));
});
