import { cache } from "react";
import { ApiError } from "./api";
import { auth } from "./auth";
import { db } from "./db";
import { isMod, type Viewer } from "./roles";
import { readSettings } from "./settings";

/**
 * The signed-in user, read fresh from the database. The session token carries a role too, but it
 * can be up to 30 days old, so permission checks use this instead.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = await auth();
  if (!session?.user?.id) return null;
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, username: true, email: true, role: true, coins: true, avatarUrl: true, settings: true },
  });
  return user ? { ...user, settings: readSettings(user.settings) } : null;
});

export { isMod };
export type { Viewer };

export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) throw new ApiError(401, "Sign in to do that.");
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
