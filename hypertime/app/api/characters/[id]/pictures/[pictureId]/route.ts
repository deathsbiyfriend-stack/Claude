import { z } from "zod";
import { readBody, route, uuidOr404 } from "@/lib/api";
import { LIMITS } from "@/lib/cards/design";
import { deletePicture, describePicture } from "@/lib/cards/pictures";
import { requireMember } from "@/lib/viewer";

type Context = RouteContext<"/api/characters/[id]/pictures/[pictureId]">;
const schema = z.object({ alt: z.string().trim().max(LIMITS.alt, `The description can be at most ${LIMITS.alt} characters.`) });

export const PATCH = route<Context>(async (req, { params }) => {
  const viewer = await requireMember();
  const { id, pictureId } = await params;
  await describePicture(viewer, uuidOr404(id), uuidOr404(pictureId), (await readBody(req, schema)).alt);
});

export const DELETE = route<Context>(async (_req, { params }) => {
  const viewer = await requireMember();
  const { id, pictureId } = await params;
  await deletePicture(viewer, uuidOr404(id), uuidOr404(pictureId));
});
