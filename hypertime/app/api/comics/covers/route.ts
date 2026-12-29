import { readBody, route } from "@/lib/api";
import { createCover } from "@/lib/comics/covers";
import { myCovers } from "@/lib/comics/read";
import { newCoverSchema } from "@/lib/comics/schemas";
import { requireMember } from "@/lib/viewer";

export const GET = route(async () => ({ covers: await myCovers(await requireMember()) }));
export const POST = route(async (req) => createCover(await requireMember(), await readBody(req, newCoverSchema)));
