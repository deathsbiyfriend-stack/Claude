import { route, uuidOr404 } from "@/lib/api";
import { removePick } from "@/lib/comics/prizes";
import { requireMod } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const DELETE = route<At>(async (_req, ctx) => removePick(await requireMod(), await at(ctx)));
