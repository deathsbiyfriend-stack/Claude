import { z } from "zod";
import { readBody, route } from "@/lib/api";
import { createCharacter, listRoster } from "@/lib/characters";
import { characterSchema } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

const query = z.object({ q: z.string().trim().max(60).optional(), faction: z.string().max(60).optional(), rank: z.string().max(30).optional() });

export const GET = route(async (req) => ({ characters: await listRoster(query.parse(Object.fromEntries(req.nextUrl.searchParams))) }));

export const POST = route(async (req) => createCharacter(await requireViewer(), await readBody(req, characterSchema)));
