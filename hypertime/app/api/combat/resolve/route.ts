import { readBody, route } from "@/lib/api";
import { resolve } from "@/lib/combat";
import { resolveSchema } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

export const POST = route(async (req) => resolve(await requireViewer(), await readBody(req, resolveSchema)));
