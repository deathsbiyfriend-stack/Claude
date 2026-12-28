import { z } from "zod";
import { minePhones, setWallpaper } from "@/lib/phone/accounts";
import { savePhoto, SLOTS } from "@/lib/phone/images";
import { phone } from "@/lib/phone/me";
import { readUpload } from "@/lib/upload-request";

/** A picture for something you are writing, or for the wallpaper, which goes up straight away. */
export const POST = phone(async ({ me, req }) => {
  const { file, form } = await readUpload(req, me.viewer);
  const slot = z.enum(SLOTS).catch("PHOTO").parse(form.get("slot"));
  const image = await savePhoto(me, file, slot);
  if (slot === "PHOTO") return { image };
  await setWallpaper(me, image.id);
  return { image, account: (await minePhones(me.viewer)).find((a) => a.id === me.id)! };
});
