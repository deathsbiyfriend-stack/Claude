"use client";
import NextLink, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, type ComponentProps } from "react";
import { loading } from "./shell/progress";

/**
 * Every link on the site. Left alone, Next.js asks the server about each link that scrolls into view, which
 * came to 39 requests for one look at the home page and saved nobody any time. This asks for one page, the
 * whole of it, once somebody points at a link or puts a finger on it. It is ready by the time they let go.
 */
export default function Link({ children, onPointerEnter, onPointerLeave, ...props }: ComponentProps<typeof NextLink>) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // A moment's wait leaves out links the pointer only crosses, and the start of a scroll.
  const soon = () => {
    const { href } = props;
    clearTimeout(timer.current);
    if (typeof href === "string" && href.startsWith("/") && !href.startsWith("/api/")) timer.current = setTimeout(() => router.prefetch(href, { kind: "navigation" }), 50);
  };

  return (
    <NextLink
      {...props}
      prefetch={false}
      onPointerEnter={(e) => {
        onPointerEnter?.(e);
        if (e.pointerType === "mouse") soon();
      }}
      onPointerLeave={(e) => {
        onPointerLeave?.(e);
        clearTimeout(timer.current);
      }}
    >
      {children}
      <Waiting />
    </NextLink>
  );
}

/** Tells the bar at the top of the page while this link is being followed. */
function Waiting() {
  const { pending } = useLinkStatus();
  useEffect(() => (pending ? loading() : undefined), [pending]);
  return null;
}
