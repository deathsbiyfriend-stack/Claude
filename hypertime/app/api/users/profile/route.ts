import { readBody, route } from "@/lib/api";
import { db } from "@/lib/db";
import { profileSchema } from "@/lib/schemas";
import { checkSong } from "@/lib/song-check";
import { requireMember } from "@/lib/viewer";

export const PATCH = route(async (req) => {
  const viewer = await requireMember();
  const input = await readBody(req, profileSchema);
  await checkSong(input.themeSongUrl);
  const data = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined).map(([k, v]) => [k, v || null]));
  await db.user.update({ where: { id: viewer.id }, data });
});
