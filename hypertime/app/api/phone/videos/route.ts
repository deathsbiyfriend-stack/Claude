import { z } from "zod";
import { readBody } from "@/lib/api";
import { phone } from "@/lib/phone/me";
import { saveClip, saveYouTube } from "@/lib/phone/videos";
import { readClip } from "@/lib/upload-request";

/** A video for a post or a story: a clip and its cover, or a link to one on YouTube. */
export const POST = phone(async ({ me, req }) => {
  if (req.headers.get("content-type")?.includes("application/json")) return { image: await saveYouTube(me, (await readBody(req, z.object({ link: z.string().max(300) }))).link) };
  const { film, cover } = await readClip(req, me.viewer);
  return { image: await saveClip(me, film, cover) };
});
