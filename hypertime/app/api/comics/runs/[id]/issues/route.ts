import { readBody, route, uuidOr404 } from "@/lib/api";
import { addIssue, orderIssues } from "@/lib/comics/issues";
import { issueSchema, orderSchema } from "@/lib/comics/schemas";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const POST = route<At>(async (req, ctx) => addIssue(await requireMember(), await at(ctx), await readBody(req, issueSchema)));
/** Every issue, in its new order. */
export const PATCH = route<At>(async (req, ctx) => orderIssues(await requireMember(), await at(ctx), (await readBody(req, orderSchema)).ids));
