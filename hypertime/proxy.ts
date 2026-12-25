import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "./lib/auth.config";

const { auth } = NextAuth(authConfig);

const SIGNED_IN = ["/moderation", "/admin", "/settings", "/characters/new", "/threads/new"];
const under = (path: string, bases: string[]) => bases.some((b) => path === b || path.startsWith(`${b}/`));

/**
 * First gate only: is anyone signed in? The role in the session token can be out of date, so the
 * pages check that against the database. Checking it here would keep a new moderator out until they
 * signed in again.
 */
export const proxy = auth((req) => {
  const { pathname, search } = req.nextUrl;
  if (!under(pathname, SIGNED_IN)) return;
  if (!req.auth) {
    const login = new URL("/login", req.nextUrl);
    login.searchParams.set("next", pathname + search);
    return NextResponse.redirect(login);
  }
});

export const config = { matcher: ["/moderation/:path*", "/admin/:path*", "/settings/:path*", "/characters/new", "/threads/new"] };
