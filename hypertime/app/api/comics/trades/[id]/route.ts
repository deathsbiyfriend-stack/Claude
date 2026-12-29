import { ApiError, readBody, route, uuidOr404 } from "@/lib/api";
import { deleteTrade, updateTrade } from "@/lib/comics/orders";
import { getTrade } from "@/lib/comics/read";
import { tradePatchSchema } from "@/lib/comics/schemas";
import { getViewer, requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const GET = route<At>(async (_req, ctx) => {
  const trade = await getTrade(await at(ctx), await getViewer());
  if (!trade) throw new ApiError(404, "That trade paperback does not exist.");
  return trade;
});
export const PATCH = route<At>(async (req, ctx) => updateTrade(await requireMember(), await at(ctx), await readBody(req, tradePatchSchema)));
export const DELETE = route<At>(async (req, ctx) => deleteTrade(await requireMember(), await at(ctx), req.nextUrl.searchParams.get("reason")?.slice(0, 500)));
