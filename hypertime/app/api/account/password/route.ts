import { changePassword, checkPassword } from "@/lib/account";
import { ApiError, readBody, route } from "@/lib/api";
import { signIn } from "@/lib/auth";
import { takeToken } from "@/lib/rate-limit";
import { endSessions } from "@/lib/realtime";
import { changePasswordSchema } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

export const PATCH = route(async (req) => {
  const viewer = await requireViewer();
  const { current, password } = await readBody(req, changePasswordSchema);
  if (!takeToken(`account:${viewer.id}`, 10, 15 * 60_000)) throw new ApiError(429, "Too many tries. Wait 15 minutes and try again.");
  await checkPassword(viewer.id, current);
  await changePassword(viewer.id, password);
  // The change ended every session. This gives the person who made it a new one.
  await signIn("credentials", { email: viewer.email, password, redirect: false });
  // Later, so this browser has its new cookie before its tabs are told to check.
  setTimeout(() => endSessions(viewer.id), 2000);
});
