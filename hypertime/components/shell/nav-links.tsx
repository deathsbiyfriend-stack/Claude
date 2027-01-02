"use client";
import { usePathname } from "next/navigation";
import Link from "@/components/link";
import { cn } from "@/lib/utils";

export const NAV = [
  { href: "/boards", label: "Boards", also: "/threads" },
  { href: "/roster", label: "Roster", also: "/characters" },
  { href: "/factions", label: "Factions" },
  { href: "/maps", label: "Atlas" },
  { href: "/timeline", label: "Timeline" },
  { href: "/codex", label: "Codex" },
  { href: "/rack", label: "Comics", also: "/comics" },
  { href: "/shop", label: "Shop" },
  { href: "/announcements", label: "News" },
  { href: "/rules", label: "Rules" },
];

const UNDER: Record<string, string> = { "/registry/first-appearances": "/rack", "/registry/no-prizes": "/rack", "/me/shelf": "/rack", "/me/pulls": "/rack", "/wanted": "/roster", "/registry": "/roster", "/nemesis": "/roster", "/nemesis/build": "/roster", "/nemesis/fights/new": "/roster", "/skirmishes": "/roster", "/skirmishes/new": "/roster" };

export function useActive() {
  const here = usePathname();
  const path = UNDER[here] ?? here;
  return (href: string, also?: string) => [href, also].some((base) => base && (path === base || path.startsWith(`${base}/`)));
}

export function NavLinks() {
  const active = useActive();
  return (
    <nav aria-label="Main" className="hidden h-full lg:block">
      <ul className="flex h-full">
        {NAV.map(({ href, label, also }) => (
          <li key={href} className="h-full">
            <Link
              href={href}
              aria-current={active(href, also) ? "page" : undefined}
              className={cn(
                "flex h-full items-center border-y-[3px] border-transparent px-1.5 text-[0.9375rem] font-semibold transition-colors hover:text-gold-ink xl:px-3 xl:text-base",
                active(href, also) && "border-b-gold text-gold-ink",
              )}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
