import { emailResetLink } from "@/lib/account";
import { ApiError, clientIp, readBody, route } from "@/lib/api";
import { emailEnabled } from "@/lib/email";
import { takeToken } from "@/lib/rate-limit";
import { forgotSchema } from "@/lib/schemas";

/** Answers the same way whether or not the address has an account. */
export const POST = route(async (req) => {
  const { email } = await readBody(req, forgotSchema);
  if (!emailEnabled()) throw new ApiError(409, "This forum does not send email. Ask an admin for a reset link.");
  if (!takeToken(`forgot:${clientIp(req)}`, 10, 60 * 60_000)) throw new ApiError(429, "Too many requests from this connection. Try again in an hour.");
  // Past three an hour nothing is sent, and nothing says so: that would give away that the address is known.
  if (takeToken(`forgot:${email}`, 3, 60 * 60_000)) await emailResetLink(email);
});
