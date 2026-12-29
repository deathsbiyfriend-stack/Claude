import { readBody, route, uuidOr404 } from "@/lib/api";
import { markOfficial } from "@/lib/comics/orders";
import { requireMod } from "@/lib/viewer";
import { z } from "zod";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const PATCH = route<At>(async (req, ctx) => markOfficial(await requireMod(), await at(ctx), (await readBody(req, z.object({ official: z.boolean() }))).official));
