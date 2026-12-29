import { readBody, route, uuidOr404 } from "@/lib/api";
import { addEntry, saveEntries } from "@/lib/comics/orders";
import { entriesSchema, entrySchema } from "@/lib/comics/schemas";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const POST = route<At>(async (req, ctx) => addEntry(await requireMember(), await at(ctx), await readBody(req, entrySchema)));
/** The whole list at once, in its new order and with its notes. */
export const PATCH = route<At>(async (req, ctx) => saveEntries(await requireMember(), await at(ctx), await readBody(req, entriesSchema)));
