import bcrypt from "bcryptjs";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { activeBan } from "./ban-rules";
import { db } from "./db";
import { takeToken } from "./rate-limit";
import { loginSchema } from "./schemas";

class TooManyAttempts extends CredentialsSignin {
  code = "too-many-attempts";
}

/** Only thrown for the right password, so a stranger cannot look up who is banned. */
class Banned extends CredentialsSignin {
  code = "banned";
}

// Compared against when the email is unknown, so a miss takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync("no such account", 10);

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: { type: "email" }, password: { type: "password" } },
      async authorize(raw) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;
        if (!takeToken(`login:${email}`, 10, 15 * 60_000)) throw new TooManyAttempts();

        const user = await db.user.findUnique({ where: { email }, include: { bans: { where: activeBan(), take: 1 } } });
        const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
        if (!user?.passwordHash || !valid) return null;
        if (user.bans.length > 0) throw new Banned();
        return { id: user.id, email: user.email, name: user.username, role: user.role, version: user.sessionVersion };
      },
    }),
  ],
});
