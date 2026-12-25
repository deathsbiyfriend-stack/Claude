import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "./lib/auth.config";

const { auth } = NextAuth(authConfig);

const SIGNED_IN = ["/moderation", "/admin", "/settings", "/characters/new", "/threads/new"];
const STAFF = ["/moderation", "/admin"];
const under = (path: string, bases: string[]) => bases.some((b) => path === b || path.startsWith(`${b}/`));

/**
 * First gate only. It reads the session token, whose role can be out of date, so every protected
 * page and route checks the role again against the database.
 */
export const proxy = auth((req) => {
  const { pathname, search } = req.nextUrl;
  if (!under(pathname, SIGNED_IN)) return;
  if (!req.auth) {
    const login = new URL("/login", req.nextUrl);
    login.searchParams.set("next", pathname + search);
    return NextResponse.redirect(login);
  }
  if (under(pathname, STAFF) && req.auth.user.role === "USER") return NextResponse.redirect(new URL("/", req.nextUrl));
});

export const config = { matcher: ["/moderation/:path*", "/admin/:path*", "/settings/:path*", "/characters/new", "/threads/new"] };
