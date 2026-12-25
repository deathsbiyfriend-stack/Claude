"use server";
import { AuthError, CredentialsSignin } from "next-auth";
import { signIn, signOut } from "@/lib/auth";
import { activeBan, banMessage } from "@/lib/ban-rules";
import { db } from "@/lib/db";

/** Only ever a path on this site, so a crafted link cannot send someone elsewhere after they sign in. */
function safeNext(next: unknown): string {
  return typeof next === "string" && /^\/(?![/\\])/.test(next) ? next : "/";
}

export type LoginState = { error: string | null; email: string };

export async function signInAction(_previous: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "");
  try {
    await signIn("credentials", { email, password: String(form.get("password") ?? ""), redirectTo: safeNext(form.get("next")) });
    return { error: null, email };
  } catch (error) {
    // A successful sign-in also throws: that is how Next redirects. Let it through.
    if (!(error instanceof AuthError)) throw error;
    if (error instanceof CredentialsSignin) {
      if (error.code === "banned") {
        const ban = await db.ban.findFirst({ where: { user: { email: email.trim().toLowerCase() }, ...activeBan() }, orderBy: { createdAt: "desc" } });
        return { error: ban ? banMessage(ban) : "This account is banned.", email };
      }
      const throttled = error.code === "too-many-attempts";
      return { error: throttled ? "Too many attempts on this account. Wait 15 minutes and try again." : "That email and password do not match an account.", email };
    }
    console.error(error);
    return { error: "Sign-in is not working right now. Try again in a moment.", email };
  }
}

export async function signOutAction() {
  await signOut({ redirectTo: "/" });
}
