import { readBody, route } from "@/lib/api";
import { challenge } from "@/lib/combat";
import { challengeSchema } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

export const POST = route(async (req) => challenge(await requireViewer(), await readBody(req, challengeSchema)));
