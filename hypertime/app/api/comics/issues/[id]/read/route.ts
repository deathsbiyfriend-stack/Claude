import { route, uuidOr404 } from "@/lib/api";
import { orRefuse } from "@/lib/comics/access";
import { readIssue } from "@/lib/comics/read";
import { getViewer } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const GET = route<At>(async (_req, ctx) => orRefuse(await readIssue(await at(ctx), await getViewer())));
