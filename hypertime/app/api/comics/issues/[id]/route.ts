import { readBody, route, uuidOr404 } from "@/lib/api";
import { removeIssue, updateIssue } from "@/lib/comics/issues";
import { issuePatchSchema } from "@/lib/comics/schemas";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const PATCH = route<At>(async (req, ctx) => updateIssue(await requireMember(), await at(ctx), await readBody(req, issuePatchSchema)));
export const DELETE = route<At>(async (_req, ctx) => removeIssue(await requireMember(), await at(ctx)));
