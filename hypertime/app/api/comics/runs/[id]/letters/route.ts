import { readBody, route, uuidOr404 } from "@/lib/api";
import { requireReadable } from "@/lib/comics/access";
import { printedLetters, writeLetter } from "@/lib/comics/letters-page";
import { letterSchema } from "@/lib/comics/schemas";
import { getViewer, requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const GET = route<At>(async (_req, ctx) => {
  const id = await at(ctx);
  await requireReadable(id, await getViewer());
  return { letters: await printedLetters(id) };
});
export const POST = route<At>(async (req, ctx) => writeLetter(await requireMember(), await at(ctx), await readBody(req, letterSchema)));
