import type { Role } from "../generated/prisma/enums";
import { isMod } from "./roles";

type Person = { id: string; role: Role };

/** Database filter for a ban that counts right now. */
export const activeBan = (now = new Date()) => ({ liftedAt: null, OR: [{ until: null }, { until: { gt: now } }] });

/** Why this person cannot ban that one, or null when they can. */
export function whyNotBan(viewer: Person, target: Person): string | null {
  if (!isMod(viewer)) return "Only moderators can do that.";
  if (viewer.id === target.id) return "You cannot ban yourself.";
  if (target.role === "ADMIN") return "Admins cannot be banned. Change their role first.";
  if (target.role === "MODERATOR" && viewer.role !== "ADMIN") return "Only an admin can ban a moderator.";
  return null;
}

/** Times are shown in UTC because the server does not know where the reader is. */
export function banLength(until: Date | null): string {
  if (!until) return "permanently";
  return `until ${new Intl.DateTimeFormat("en", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }).format(until)} UTC`;
}

export const banMessage = (ban: { until: Date | null; reason: string }) => `This account is banned ${banLength(ban.until)}. Reason: ${ban.reason}`;
