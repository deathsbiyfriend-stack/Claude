import type { NextAuthConfig } from "next-auth";
import type { Role } from "../generated/prisma/enums";

/**
 * The part of the auth setup that needs no database, so proxy.ts can load it cheaply.
 * lib/auth.ts adds the Credentials provider.
 */
export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id as string;
        token.role = user.role;
        token.version = user.version;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.id as string;
      session.user.role = token.role as Role;
      session.user.version = token.version ?? 0;
      return session;
    },
  },
} satisfies NextAuthConfig;
