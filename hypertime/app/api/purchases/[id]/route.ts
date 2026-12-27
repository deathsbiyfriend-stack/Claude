import { z } from "zod";
import { readBody, route, uuidOr404 } from "@/lib/api";
import { refund } from "@/lib/purchases";
import { requireViewer } from "@/lib/viewer";

/** Returns something from the shop. `back` is how many coins the button promised. */
export const POST = route<RouteContext<"/api/purchases/[id]">>(async (req, { params }) => {
  const viewer = await requireViewer();
  const { back } = await readBody(req, z.object({ back: z.number().int().min(0) }));
  return refund(viewer.id, uuidOr404((await params).id), back);
});
