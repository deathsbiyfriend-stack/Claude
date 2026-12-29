import { readBody, route, uuidOr404 } from "@/lib/api";
import { bookmark, saveBookmark } from "@/lib/comics/orders";
import { progressSchema } from "@/lib/comics/schemas";
import { requireViewer } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const GET = route<At>(async (_req, ctx) => bookmark(await requireViewer(), { orderId: await at(ctx) }));
export const PATCH = route<At>(async (req, ctx) => saveBookmark(await requireViewer(), { orderId: await at(ctx) }, await readBody(req, progressSchema)));
