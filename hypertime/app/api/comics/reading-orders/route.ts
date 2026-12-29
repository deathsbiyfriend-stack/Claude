import { readBody, route } from "@/lib/api";
import { createOrder } from "@/lib/comics/orders";
import { listOrders } from "@/lib/comics/read";
import { readingOrderSchema } from "@/lib/comics/schemas";
import { getViewer, requireMember } from "@/lib/viewer";

export const GET = route(async (req) => listOrders(await getViewer(), { official: req.nextUrl.searchParams.get("official") ? true : undefined }));
export const POST = route(async (req) => createOrder(await requireMember(), await readBody(req, readingOrderSchema)));
