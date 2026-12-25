import { confirmEmail } from "@/lib/account";
import { ApiError, clientIp, readBody, route } from "@/lib/api";
import { takeToken } from "@/lib/rate-limit";
import { confirmSchema } from "@/lib/schemas";

export const POST = route(async (req) => {
  if (!takeToken(`confirm:${clientIp(req)}`, 30, 60 * 60_000)) throw new ApiError(429, "Too many tries from this connection. Try again in an hour.");
  await confirmEmail((await readBody(req, confirmSchema)).token);
});
