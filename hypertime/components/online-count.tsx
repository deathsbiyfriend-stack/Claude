"use client";
import { useOnline } from "./providers/socket-provider";

export function OnlineCount() {
  const online = useOnline();
  if (!online) return null;
  return (
    <p className="flex items-center gap-2 text-muted-foreground">
      <span className="size-2.5 rounded-full bg-good" aria-hidden />
      <span>
        <span className="num font-bold text-foreground">{online}</span> {online === 1 ? "player" : "players"} online
      </span>
    </p>
  );
}
