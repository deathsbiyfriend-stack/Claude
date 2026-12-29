import { route, uuidOr404 } from "@/lib/api";
import { review } from "@/lib/moderation";
import { requireMod } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const POST = route<At>(async (_req, ctx) => review(await requireMod(), { targetType: "COMIC_RUN", targetId: await at(ctx), action: "APPROVE" }));
