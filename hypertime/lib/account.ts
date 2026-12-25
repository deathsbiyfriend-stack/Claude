import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { ApiError } from "./api";
import { db, type Tx } from "./db";
import { emailEnabled, sendEmail, sendInBackground } from "./email";
import { clearTokens } from "./rate-limit";
import { endSessions } from "./realtime";
import { siteUrl } from "./site-url";

const HOUR = 60 * 60_000;
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const hashPassword = (password: string) => bcrypt.hash(password, 10);

// ---- One-time links

async function makeToken(kind: "RESET" | "CONFIRM", userId: string, email: string | null, hours: number) {
  const token = randomBytes(32).toString("base64url");
  await db.accountToken.create({ data: { userId, kind, email, tokenHash: digest(token), expiresAt: new Date(Date.now() + hours * HOUR) } });
  return token;
}

export const tokenWorks = async (kind: "RESET" | "CONFIRM", token: string) =>
  (await db.accountToken.count({ where: { tokenHash: digest(token), kind, expiresAt: { gt: new Date() } } })) > 0;

/** Deletes the token as it reads it, so two requests at once cannot both use the same link. */
async function spendToken(tx: Tx, kind: "RESET" | "CONFIRM", token: string) {
  const row = await tx.accountToken.findUnique({ where: { tokenHash: digest(token) } });
  const live = row && row.kind === kind && row.expiresAt > new Date();
  if (!live || (await tx.accountToken.deleteMany({ where: { id: row.id } })).count === 0) throw new ApiError(410, "That link has expired or was already used. Ask for a new one.");
  return row;
}

// ---- Passwords

export const RESET_HOURS = { email: 1, admin: 24 };

/** Says nothing about whether the address has an account. The caller must not either. */
export async function emailResetLink(email: string) {
  const user = await db.user.findUnique({ where: { email }, select: { id: true, username: true } });
  if (!user || !emailEnabled()) return;
  const token = await makeToken("RESET", user.id, email, RESET_HOURS.email);
  sendInBackground({
    to: email,
    subject: "Choose a new password",
    lines: [`Hi ${user.username}.`, "Someone asked to reset the password for this account. If it was you, choose a new one within an hour.", "If it was not you, ignore this. Your password stays as it is."],
    button: { label: "Choose a new password", href: `${siteUrl()}/reset?token=${token}` },
  });
}

/** For an admin to pass on by hand, when email is not set up or did not arrive. */
export const handmadeResetPath = async (userId: string) => `/reset?token=${await makeToken("RESET", userId, null, RESET_HOURS.admin)}`;

export async function resetPassword(token: string, password: string) {
  const passwordHash = await hashPassword(password);
  const user = await db.$transaction(async (tx) => {
    const row = await spendToken(tx, "RESET", token);
    await tx.accountToken.deleteMany({ where: { userId: row.userId, kind: "RESET" } });
    const user = await tx.user.update({ where: { id: row.userId }, data: { passwordHash, sessionVersion: { increment: 1 } } });
    // Opening an emailed link proves the address is theirs. One an admin handed over does not.
    if (row.email === user.email) await markConfirmed(tx, user);
    return user;
  });
  // They have often just used up their attempts on the old password.
  clearTokens(`login:${user.email}`);
  endSessions(user.id);
}

export async function checkPassword(userId: string, password: string) {
  const { passwordHash } = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true } });
  if (!(await bcrypt.compare(password, passwordHash))) throw new ApiError(422, "That is not your current password.", { current: "That is not your current password." });
}

/** Ends every other session. The caller has to sign this one back in. */
export async function changePassword(userId: string, password: string) {
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(password), sessionVersion: { increment: 1 } } }),
    db.accountToken.deleteMany({ where: { userId, kind: "RESET" } }),
  ]);
}

// ---- Email addresses

export const isOwnerEmail = (email: string) => email === process.env.ADMIN_EMAIL?.trim().toLowerCase();

async function markConfirmed(tx: Tx, user: { id: string; email: string; emailConfirmedAt: Date | null }) {
  if (user.emailConfirmedAt) return;
  await tx.user.update({ where: { id: user.id }, data: { emailConfirmedAt: new Date(), ...(isOwnerEmail(user.email) && { role: "ADMIN" }) } });
}

export async function sendConfirmation(user: { id: string; username: string; email: string }) {
  const token = await makeToken("CONFIRM", user.id, user.email, 72);
  await sendEmail({
    to: user.email,
    subject: "Confirm your email",
    lines: [`Welcome, ${user.username}.`, "Confirm this address and you can start posting. The link works for three days."],
    button: { label: "Confirm my email", href: `${siteUrl()}/confirm?token=${token}` },
  });
}

export async function confirmEmail(token: string) {
  await db.$transaction(async (tx) => {
    const row = await spendToken(tx, "CONFIRM", token);
    const user = await tx.user.findUniqueOrThrow({ where: { id: row.userId } });
    if (user.email !== row.email) throw new ApiError(410, "That link was for an address you no longer use here.");
    await markConfirmed(tx, user);
    await tx.accountToken.deleteMany({ where: { userId: user.id, kind: "CONFIRM" } });
  });
}

export async function changeEmail(viewer: { id: string; username: string; email: string }, email: string) {
  if (email === viewer.email) throw new ApiError(422, "That is already your email.", { email: "That is already your email." });
  if (await db.user.count({ where: { email } })) throw new ApiError(409, "An account already uses that email.", { email: "An account already uses that email." });
  await db.$transaction([
    db.user.update({ where: { id: viewer.id }, data: { email, emailConfirmedAt: null } }),
    // Links sent to the old address must stop working.
    db.accountToken.deleteMany({ where: { userId: viewer.id } }),
  ]);
  sendInBackground({ to: viewer.email, subject: "Your email was changed", lines: [`Hi ${viewer.username}.`, `Your account now uses ${email}.`, "If you did not do this, contact an admin of the forum straight away."] });
  if (emailEnabled()) await sendConfirmation({ ...viewer, email }).catch((error) => console.error("Email failed:", (error as Error).message));
}
