import { ApiError, readBody, route, uuidOr404 } from "@/lib/api";
import { deleteOrder, updateOrder } from "@/lib/comics/orders";
import { getOrder } from "@/lib/comics/read";
import { readingOrderSchema } from "@/lib/comics/schemas";
import { getViewer, requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const GET = route<At>(async (_req, ctx) => {
  const order = await getOrder(await at(ctx), await getViewer());
  if (!order) throw new ApiError(404, "That reading order does not exist.");
  return order;
});
export const PATCH = route<At>(async (req, ctx) => updateOrder(await requireMember(), await at(ctx), await readBody(req, readingOrderSchema.partial())));
export const DELETE = route<At>(async (req, ctx) => deleteOrder(await requireMember(), await at(ctx), req.nextUrl.searchParams.get("reason")?.slice(0, 500)));
