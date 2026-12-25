import { cache } from "react";
import { ApiError } from "./api";
import { auth } from "./auth";
import { emailEnabled } from "./email";
import { isMod, type Viewer } from "./roles";
import { sessionAccount } from "./session-account";
import { readSettings } from "./settings";

/**
 * The signed-in user, read fresh from the database. The session token carries a role too, but it
 * can be up to 30 days old, so permission checks use this instead. Someone banned, or whose password
 * changed since they signed in, is a guest from here on.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = await auth();
  if (!session?.user?.id) return null;
  const user = await sessionAccount(session.user.id, session.user.version);
  if (!user) return null;
  const { id, username, email, role, coins, avatarUrl, settings, emailConfirmedAt } = user;
  // Staff are let through, so a mistake in the email settings cannot lock the owner out.
  const needsConfirm = emailEnabled() && !emailConfirmedAt && role === "USER";
  return { id, username, email, role, coins, avatarUrl, settings: readSettings(settings), needsConfirm };
});

export { isMod };
export type { Viewer };

export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) throw new ApiError(401, "Sign in to do that.");
  return viewer;
}

/** For anything other people will see. */
export async function requireMember(): Promise<Viewer> {
  const viewer = await requireViewer();
  if (viewer.needsConfirm) throw new ApiError(403, `Confirm your email first. We sent a link to ${viewer.email}.`);
  return viewer;
}

export async function requireMod(): Promise<Viewer> {
  const viewer = await requireViewer();
  if (!isMod(viewer)) throw new ApiError(403, "Only moderators can do that.");
  return viewer;
}

export async function requireAdmin(): Promise<Viewer> {
  const viewer = await requireViewer();
  if (viewer.role !== "ADMIN") throw new ApiError(403, "Only admins can do that.");
  return viewer;
}
