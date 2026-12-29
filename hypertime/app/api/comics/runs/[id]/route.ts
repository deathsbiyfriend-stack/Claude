import { readBody, route, uuidOr404 } from "@/lib/api";
import { orRefuse } from "@/lib/comics/access";
import { getRun } from "@/lib/comics/read";
import { deleteRun, eraseRun, updateRun } from "@/lib/comics/runs";
import { runPatchSchema } from "@/lib/comics/schemas";
import { getViewer, requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const GET = route<At>(async (_req, ctx) => {
  const run = await getRun(await at(ctx), await getViewer());
  return orRefuse(run?.gate ? "adult" : run);
});
export const PATCH = route<At>(async (req, ctx) => updateRun(await requireMember(), await at(ctx), await readBody(req, runPatchSchema)));
/** Its owner takes it off the shelves for thirty days. An admin can delete it for good with ?forever=1. */
export const DELETE = route<At>(async (req, ctx) => (req.nextUrl.searchParams.get("forever") ? eraseRun : deleteRun)(await requireMember(), await at(ctx)));
