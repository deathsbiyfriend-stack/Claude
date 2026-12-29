import { db } from "./db";

/**
 * Next.js loads the code for each kind of page the first time somebody opens one, and a small host moves
 * whatever has not been touched for a while out to disk. Either way the next visitor waits. So the server
 * opens one of each page itself when it starts, and again every few minutes.
 */
const EVERY = 4 * 60_000;

async function onePageOfEach() {
  const [thread, character, entry, faction, board, user] = await Promise.all([
    db.thread.findFirst({ orderBy: { lastPostAt: "desc" }, select: { id: true } }),
    db.character.findFirst({ where: { approved: true }, select: { id: true } }),
    db.codexEntry.findFirst({ select: { id: true } }),
    db.faction.findFirst({ select: { slug: true } }),
    db.board.findFirst({ select: { slug: true } }),
    db.user.findFirst({ select: { username: true } }),
  ]);
  return [
    "/", "/boards", board && `/boards/${board.slug}`, thread && `/threads/${thread.id}`, "/roster", "/wanted", "/registry", "/nemesis", character && `/characters/${character.id}`, "/codex", entry && `/codex/${entry.id}`,
    "/factions", faction && `/factions/${faction.slug}`, "/shop", "/announcements", "/rules", "/boost", "/patrons", "/login", "/register", user && `/u/${user.username}`,
    // These send a guest to the sign-in page, which is enough to have their code ready.
    "/threads/new", "/characters/new", "/me/npcs", "/settings", "/settings/profile", "/moderation", "/admin",
    // And these answer "no", which does the same for the routes behind posting and reading.
    "/api/auth/session", "/api/posts", "/api/threads", "/api/notifications",
  ].filter((path) => path !== null);
}

/** Returns a way to stop, for when the server is closing. */
export function keepWarm(origin: string) {
  let busy = false;
  const closing = new AbortController();
  const round = async () => {
    if (busy || closing.signal.aborted) return;
    busy = true;
    try {
      // One at a time, so a visitor never waits behind more than one of these.
      for (const path of await onePageOfEach()) await fetch(origin + path, { redirect: "manual", signal: AbortSignal.any([closing.signal, AbortSignal.timeout(20_000)]) }).then((r) => r.arrayBuffer());
    } catch (error) {
      if (!closing.signal.aborted) console.error("Could not warm up the pages:", (error as Error).message);
    } finally {
      busy = false;
    }
  };
  void round();
  setInterval(round, EVERY).unref();
  return () => closing.abort();
}
