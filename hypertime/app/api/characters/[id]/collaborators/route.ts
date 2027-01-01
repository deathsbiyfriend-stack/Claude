import { ApiError, route, uuidOr404 } from "@/lib/api";
import { getCharacter } from "@/lib/characters";
import { coStars } from "@/lib/threads/tracker";
import { getViewer } from "@/lib/viewer";

/** The ten characters this one has shared the most threads with. */
export const GET = route<RouteContext<"/api/characters/[id]/collaborators">>(async (_req, { params }) => {
  const id = uuidOr404((await params).id);
  if (!(await getCharacter(id, await getViewer()))) throw new ApiError(404, "That character does not exist.");
  return { collaborators: await coStars(id) };
});
