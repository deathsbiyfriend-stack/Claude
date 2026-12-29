import { readBody, route } from "@/lib/api";
import { deleteFile, nemesisOf, saveFile } from "@/lib/nemesis/nemesis";
import { threatFileSchema } from "@/lib/nemesis/schemas";
import { requireMember } from "@/lib/viewer";

/** The player's own Nemesis, with their threat file. Only its writer ever gets it with the answer in it. */
export const GET = route(async () => ({ nemesis: await nemesisOf((await requireMember()).id) }));
const save = route(async (req) => saveFile(await requireMember(), await readBody(req, threatFileSchema)));
export { save as PATCH, save as POST };
export const DELETE = route(async () => deleteFile(await requireMember()));
