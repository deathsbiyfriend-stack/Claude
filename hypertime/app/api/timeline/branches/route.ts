import { readBody, route } from "@/lib/api";
import { branchSchema } from "@/lib/schemas";
import { addBranch, assertAwake } from "@/lib/timeline/events";
import { requireViewer } from "@/lib/viewer";

export const POST = route(async (req) => {
  const viewer = await requireViewer();
  assertAwake(viewer);
  return addBranch(viewer, await readBody(req, branchSchema));
});
