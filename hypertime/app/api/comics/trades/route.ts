import { readBody, route } from "@/lib/api";
import { createTrade } from "@/lib/comics/orders";
import { firstPrint } from "@/lib/comics/print";
import { listTrades } from "@/lib/comics/read";
import { tradeSchema } from "@/lib/comics/schemas";
import { getViewer, requireMember } from "@/lib/viewer";

export const GET = route(async () => ({ trades: await listTrades(await getViewer()) }));
export const POST = route(async (req) => {
  const { id, coverId } = await createTrade(await requireMember(), await readBody(req, tradeSchema));
  await firstPrint(coverId);
  return { id };
});
