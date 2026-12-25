import { readBody, route } from "@/lib/api";
import { respond } from "@/lib/combat";
import { respondSchema } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

export const POST = route(async (req) => respond(await requireViewer(), await readBody(req, respondSchema)));
