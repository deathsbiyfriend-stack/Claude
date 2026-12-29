import { route, uuidOr404 } from "@/lib/api";
import { restoreRun } from "@/lib/comics/runs";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const POST = route<At>(async (_req, ctx) => restoreRun(await requireMember(), await at(ctx)));
