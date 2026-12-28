import { readBody, route } from "@/lib/api";
import { eventSchema } from "@/lib/schemas";
import { addFlashpoint, assertAwake } from "@/lib/timeline/events";
import { requireViewer } from "@/lib/viewer";

export const POST = route(async (req) => {
  const viewer = await requireViewer();
  assertAwake(viewer);
  return addFlashpoint(viewer, await readBody(req, eventSchema));
});
