"use client";
import { Bell } from "lucide-react";
import { useCallback, useState } from "react";
import Link from "@/components/link";
import { api, errorMessage } from "@/lib/client";
import { cn } from "@/lib/utils";
import { useSocketEvent } from "../providers/socket-provider";
import { TimeAgo } from "../time-ago";
import { Button } from "../ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";

type Item = { id: string; type: string; title: string; body: string | null; href: string | null; readAt: string | null; createdAt: string };

export function NotificationsMenu({ initialUnread }: { initialUnread: number }) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api<{ notifications: Item[] }>("/api/notifications");
      setItems(data.notifications);
      setError(null);
      setUnread(0);
      await api("/api/notifications", { method: "POST" });
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  const arrived = () => (open ? void load() : setUnread((n) => n + 1));
  useSocketEvent("notification", arrived);
  useSocketEvent("moderation:result", arrived);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) void load();
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}>
          <Bell className="size-5" />
          {unread > 0 && <span className="num absolute top-0.5 right-0.5 min-w-4.5 rounded-full bg-crimson px-1 text-center text-[0.6875rem] leading-4.5 font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-1.5rem))] gap-0 p-0">
        <h2 className="border-b px-4 py-3 text-lg">Notifications</h2>
        <div className="max-h-[26rem] overflow-y-auto">
          {error && <p className="p-4 text-destructive">{error}</p>}
          {!error && items === null && <p className="p-4 text-muted-foreground">Loading</p>}
          {!error && items?.length === 0 && <p className="p-4 text-muted-foreground">Nothing yet. Replies, reviews and challenges show up here.</p>}
          <ul>
            {items?.map((n) => {
              const body = (
                <>
                  <span className={cn("block leading-snug", !n.readAt && "font-bold")}>{n.title}</span>
                  {n.body && <span className="mt-0.5 line-clamp-3 block text-sm text-muted-foreground">{n.body}</span>}
                  <TimeAgo date={n.createdAt} className="mt-1 block text-sm text-muted-foreground" />
                </>
              );
              return (
                <li key={n.id} className="border-b last:border-0">
                  {n.href ? (
                    <Link href={n.href} onClick={() => setOpen(false)} className="block px-4 py-3 hover:bg-accent focus-visible:bg-accent focus-visible:outline-none">
                      {body}
                    </Link>
                  ) : (
                    <div className="px-4 py-3">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </PopoverContent>
    </Popover>
  );
}
