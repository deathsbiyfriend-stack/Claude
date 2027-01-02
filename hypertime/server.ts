import "dotenv/config";
import { createServer } from "node:http";
import next from "next";
import { decode } from "next-auth/jwt";
import { Server } from "socket.io";
import { watchHealth } from "./lib/health";
import { runJobs } from "./lib/jobs";
import { rooms, setIO, type ClientEvents, type ServerEvents } from "./lib/realtime";
import { sessionAccount } from "./lib/session-account";
import { keepWarm } from "./lib/warm";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT || 3000);
const JOB_INTERVAL = 15 * 60_000;

// After a form action redirects, Next fetches the next page from itself. Behind an https proxy it would
// guess https for its own plain http port and fail, so tell it the address, as `next start` does.
process.env.__NEXT_PRIVATE_ORIGIN ??= `http://localhost:${port}`;

if (!process.env.AUTH_SECRET) {
  console.error("AUTH_SECRET is not set. Copy .env.example to .env and fill it in.");
  process.exit(1);
}

/** Reads the same session cookie Auth.js sets, so a socket is signed in exactly when the page is. */
async function userFromCookies(header: string | undefined) {
  const cookies = new Map((header ?? "").split(/;\s*/).map((c) => [c.slice(0, c.indexOf("=")), decodeURIComponent(c.slice(c.indexOf("=") + 1))] as const));
  for (const name of ["__Secure-authjs.session-token", "authjs.session-token"]) {
    // Long tokens are split into name.0, name.1 and so on.
    const token = cookies.get(name) ?? [...cookies].filter(([k]) => k.startsWith(`${name}.`)).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([, v]) => v).join("");
    if (!token) continue;
    const payload = await decode({ token, secret: process.env.AUTH_SECRET!, salt: name }).catch(() => null);
    if (payload?.id) return sessionAccount(payload.id, payload.version);
  }
  return null;
}

async function main() {
  watchHealth();
  const server = createServer();
  const app = next({ dev, port, httpServer: server });
  const handle = app.getRequestHandler();
  await app.prepare();
  const upgrade = app.getUpgradeHandler();

  server.on("request", (req, res) => {
    if (!req.url?.startsWith("/api/socket")) void handle(req, res);
  });
  const io = new Server<ClientEvents, ServerEvents>(server, { path: "/api/socket", serveClient: false, destroyUpgrade: false });
  server.on("upgrade", (req, socket, head) => {
    if (!req.url?.startsWith("/api/socket")) void upgrade(req, socket, head);
  });
  setIO(io);

  const online = new Map<string, number>(); // userId -> open tabs
  const broadcastPresence = () => io.emit("presence", { online: online.size });

  io.on("connection", async (socket) => {
    socket.on("thread:join", (id) => typeof id === "string" && id.length <= 40 && void socket.join(rooms.thread(id)));
    socket.on("thread:leave", (id) => typeof id === "string" && void socket.leave(rooms.thread(id)));
    // A page that opens on the phone says so at once, which is before we know who it is. So this is kept until we do.
    let looking = false;
    let phone: string[] = [];
    const seat = () => (looking ? void socket.join(phone) : phone.forEach((room) => void socket.leave(room)));
    // Anybody may look at the maps.
    socket.on("atlas:open", () => void socket.join(rooms.atlas));
    socket.on("atlas:close", () => void socket.leave(rooms.atlas));
    socket.on("phone:open", () => ((looking = true), seat()));
    socket.on("phone:close", () => ((looking = false), seat()));
    socket.emit("presence", { online: online.size });

    const user = await userFromCookies(socket.handshake.headers.cookie);
    if (!user || !socket.connected) return;
    await socket.join(rooms.user(user.id));
    if (user.role !== "USER") await socket.join(rooms.mods);
    phone = [rooms.phones, rooms.phoneOf(user.id)];
    seat();
    socket.emit("ready");
    online.set(user.id, (online.get(user.id) ?? 0) + 1);
    broadcastPresence();
    socket.on("disconnect", () => {
      const left = (online.get(user.id) ?? 1) - 1;
      if (left > 0) online.set(user.id, left);
      else online.delete(user.id);
      broadcastPresence();
    });
  });

  let cool: (() => void) | undefined;
  server.listen(port, () => {
    console.log(`Hypertime is running at http://localhost:${port}`);
    if (!dev) cool = keepWarm(`http://localhost:${port}`);
  });

  const jobs = () => runJobs().catch((error) => console.error("Background jobs failed:", error));
  void jobs();
  setInterval(jobs, JOB_INTERVAL).unref();
  // Boss fights and skirmishes run on a clock, so they are looked at once a minute. One look at a time.
  let looking = false;
  const clock = async () => {
    if (looking) return;
    looking = true;
    await import("./lib/nemesis/fights").then((m) => m.sweepFights()).catch((error) => console.error("Boss fights:", error));
    await import("./lib/skirmish/fights").then((m) => m.sweepSkirmishes()).catch((error) => console.error("Skirmishes:", error));
    looking = false;
  };
  setInterval(() => void clock(), 60_000).unref();

  // The Discord bot. Loaded only when it has a key, and only now, because its code needs Next.js to be running.
  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  const skeets = token ? await import("./lib/skeets").then((m) => m.startSkeets(token)).catch((error) => void console.error("Skeets could not start:", error)) : undefined;

  for (const signal of ["SIGTERM", "SIGINT"] as const)
    process.on(signal, () => {
      cool?.();
      io.close();
      // Skeets hands over properly first. Otherwise the next copy waits before it posts anything.
      const closed = new Promise((done) => server.close(done));
      void Promise.all([closed, skeets?.stop().catch(() => null)]).then(() => process.exit(0));
      setTimeout(() => process.exit(0), 5000).unref();
    });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
