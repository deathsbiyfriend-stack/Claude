import { resetPassword } from "@/lib/account";
import { ApiError, clientIp, readBody, route } from "@/lib/api";
import { takeToken } from "@/lib/rate-limit";
import { resetSchema } from "@/lib/schemas";

export const POST = route(async (req) => {
  if (!takeToken(`reset:${clientIp(req)}`, 20, 60 * 60_000)) throw new ApiError(429, "Too many tries from this connection. Try again in an hour.");
  const { token, password } = await readBody(req, resetSchema);
  await resetPassword(token, password);
});
