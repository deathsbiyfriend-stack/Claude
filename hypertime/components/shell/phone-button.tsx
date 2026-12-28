"use client";
import { Smartphone } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/components/link";
import { api } from "@/lib/client";
import { useSocketEvent } from "../providers/socket-provider";
import { Button } from "../ui/button";

/** Leaves a note of where somebody was, so that putting the phone away brings them back there. */
export const rememberPlace = () => {
  try {
    sessionStorage.setItem("hyper-phone-from", location.pathname + location.search);
  } catch {}
};

// The header stays put from page to page, and only goes away inside the phone. By then the number it came with is old.
let shownBefore = false;

export function PhoneButton({ initialUnread }: { initialUnread: number }) {
  const [unread, setUnread] = useState(initialUnread);
  const asked = useRef(0);
  const look = useCallback(async () => {
    asked.current = Date.now();
    await api<{ unread: number }>("/api/phone/unread").then(
      (r) => setUnread(r.unread),
      () => {},
    );
  }, []);
  useEffect(() => {
    if (shownBefore) void look();
    shownBefore = true;
    const back = () => document.visibilityState === "visible" && Date.now() - asked.current > 20_000 && void look();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [look]);
  // Ten messages at once are one question.
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useSocketEvent("phone", (e) => {
    if (e.type !== "note" && e.type !== "dm:message" && e.type !== "dm:read") return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void look(), 400);
  });
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Button asChild variant="ghost" size="icon" className="relative">
      <Link href="/phone" onClick={rememberPlace} aria-label={unread > 0 ? `Your phone, ${unread} unread` : "Your phone"}>
        <Smartphone className="size-5" />
        {unread > 0 && <span className="num absolute top-0.5 right-0.5 min-w-4.5 rounded-full bg-crimson px-1 text-center text-[0.6875rem] leading-4.5 font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
      </Link>
    </Button>
  );
}

/** Any other way into the phone from the forum. */
export function PhoneLink(props: React.ComponentProps<typeof Link>) {
  return <Link {...props} onClick={rememberPlace} />;
}
