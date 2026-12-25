import bcrypt from "bcryptjs";
import { ApiError, clientIp, readBody, route } from "@/lib/api";
import { db } from "@/lib/db";
import { takeToken } from "@/lib/rate-limit";
import { registerSchema } from "@/lib/schemas";

export const POST = route(async (req) => {
  if (!takeToken(`register:${clientIp(req)}`, 10, 60 * 60_000)) throw new ApiError(429, "Too many new accounts from this connection. Try again in an hour.");
  const { email, username, password } = await readBody(req, registerSchema);

  const taken = await db.user.findFirst({ where: { OR: [{ email }, { username: { equals: username, mode: "insensitive" } }] }, select: { email: true } });
  if (taken) {
    throw taken.email === email
      ? new ApiError(409, "An account already uses that email.", { email: "An account already uses that email. Sign in instead." })
      : new ApiError(409, "That username is taken.", { username: "That username is taken." });
  }
  // Whoever runs the forum sets ADMIN_EMAIL, then registers with it. Emails are unique, so it works once.
  const role = email === process.env.ADMIN_EMAIL?.trim().toLowerCase() ? "ADMIN" : "USER";
  await db.user.create({ data: { email, username, role, passwordHash: await bcrypt.hash(password, 10) } });
  return { ok: true };
});
