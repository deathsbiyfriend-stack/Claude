import { ApiError, route } from "@/lib/api";
import { sendEmail } from "@/lib/email";
import { takeToken } from "@/lib/rate-limit";
import { requireAdmin } from "@/lib/viewer";

/** Passes the service's own complaint back, because an admin is the one who can act on it. */
export const POST = route(async () => {
  const viewer = await requireAdmin();
  if (!takeToken(`email-test:${viewer.id}`, 5, 10 * 60_000)) throw new ApiError(429, "That is enough tests for now. Try again in ten minutes.");
  await sendEmail({ to: viewer.email, subject: "Email is working", lines: [`Hi ${viewer.username}.`, "This is the test you asked for. Password resets and email confirmation are ready."] }).catch((error: Error) => {
    throw new ApiError(502, error.message);
  });
  return { to: viewer.email };
});
