import { route } from "@/lib/api";
import { uploadPicture } from "@/lib/comics/pictures";
import { requireMember } from "@/lib/viewer";

/** Every picture for a comic goes through here, whatever page it is for. */
export const POST = route(async (req) => ({ picture: await uploadPicture(req, await requireMember()) }));
