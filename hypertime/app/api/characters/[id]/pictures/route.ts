import { route, uuidOr404 } from "@/lib/api";
import { addPicture } from "@/lib/cards/pictures";
import { readUpload } from "@/lib/upload-request";
import { requireMember } from "@/lib/viewer";

export const POST = route<RouteContext<"/api/characters/[id]/pictures">>(async (req, { params }) => {
  const viewer = await requireMember();
  const { file, form } = await readUpload(req, viewer);
  const alt = form.get("alt");
  return addPicture(viewer, uuidOr404((await params).id), file, typeof alt === "string" ? alt : "");
});
