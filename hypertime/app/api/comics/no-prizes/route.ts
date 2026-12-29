import { readBody, route } from "@/lib/api";
import { reportError } from "@/lib/comics/prizes";
import { noPrizes } from "@/lib/comics/read";
import { noPrizeSchema } from "@/lib/comics/schemas";
import { getViewer, requireMember } from "@/lib/viewer";

export const GET = route(async (req) => noPrizes(await getViewer(), Math.max(1, Number(req.nextUrl.searchParams.get("page")) || 1)));
export const POST = route(async (req) => reportError(await requireMember(), await readBody(req, noPrizeSchema)));
