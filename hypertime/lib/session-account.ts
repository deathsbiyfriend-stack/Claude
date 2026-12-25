import { activeBan } from "./ban-rules";
import { db } from "./db";

// server.ts loads this before Next has started, so nothing here may import from next/*.

/** The account behind a session, or null once it is banned, deleted or its password has changed. */
export async function sessionAccount(id: string, version = 0) {
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true, username: true, email: true, role: true, coins: true, avatarUrl: true, settings: true, sessionVersion: true, emailConfirmedAt: true,
      bans: { where: activeBan(), take: 1, select: { id: true } },
    },
  });
  return user && user.sessionVersion === version && user.bans.length === 0 ? user : null;
}
