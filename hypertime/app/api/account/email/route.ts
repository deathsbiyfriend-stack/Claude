import { changeEmail, checkPassword } from "@/lib/account";
import { ApiError, readBody, route } from "@/lib/api";
import { takeToken } from "@/lib/rate-limit";
import { changeEmailSchema } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

export const PATCH = route(async (req) => {
  const viewer = await requireViewer();
  const { email, current } = await readBody(req, changeEmailSchema);
  if (!takeToken(`account:${viewer.id}`, 10, 15 * 60_000)) throw new ApiError(429, "Too many tries. Wait 15 minutes and try again.");
  await checkPassword(viewer.id, current);
  await changeEmail(viewer, email);
});
