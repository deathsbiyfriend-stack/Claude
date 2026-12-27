import { route } from "@/lib/api";
import { readUpload } from "@/lib/upload-request";
import { storeImage, UPLOAD_KINDS } from "@/lib/uploads";
import { requireMember } from "@/lib/viewer";

export const POST = route(async (req) => {
  const { file, form } = await readUpload(req, await requireMember());
  const { url, width, height } = await storeImage(file, UPLOAD_KINDS.find((k) => k === form.get("kind")) ?? "portrait");
  return { url, width, height };
});
