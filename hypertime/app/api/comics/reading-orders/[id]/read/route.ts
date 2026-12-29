import { route, uuidOr404 } from "@/lib/api";
import { orRefuse } from "@/lib/comics/access";
import { readerHead } from "@/lib/comics/read";
import { getViewer } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

/** What there is to read, and where this reader was. Each issue comes from /api/comics/issues/[id]/read. */
export const GET = route<At>(async (_req, ctx) => orRefuse(await readerHead({ orderId: await at(ctx) }, await getViewer())));
