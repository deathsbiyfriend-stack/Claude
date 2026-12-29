import { readBody, route } from "@/lib/api";
import { createImprint } from "@/lib/comics/orders";
import { longBox } from "@/lib/comics/read";
import { imprintSchema } from "@/lib/comics/schemas";
import { requireMember } from "@/lib/viewer";

export const GET = route(async () => ({ imprints: (await longBox(await requireMember())).imprints }));
export const POST = route(async (req) => createImprint(await requireMember(), await readBody(req, imprintSchema)));
