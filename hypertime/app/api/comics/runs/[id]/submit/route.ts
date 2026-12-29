import { route, uuidOr404 } from "@/lib/api";
import { submitRun, withdrawRun } from "@/lib/comics/runs";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const POST = route<At>(async (_req, ctx) => submitRun(await requireMember(), await at(ctx)));
/** Takes it back from the editors. */
export const DELETE = route<At>(async (_req, ctx) => withdrawRun(await requireMember(), await at(ctx)));
