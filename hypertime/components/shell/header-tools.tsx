"use client";
import { Archive, LogOut, Menu, MessagesSquare, Music2, Plus, Settings, Shield, UserRound, Users, Wrench } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "@/components/link";
import { isMod } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { signOutAction } from "@/app/actions";
import { AnimatedNumber } from "../animated-number";
import { UserAvatar } from "../avatar";
import { Coin, CoinSplit } from "../coins";
import { useMusic } from "../providers/music-provider";
import { useSocketEvent } from "../providers/socket-provider";
import { Button } from "../ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "../ui/sheet";
import { useViewer } from "../viewer-context";
import { NAV, useActive } from "./nav-links";

export function MusicButton() {
  const { open, setOpen, playing } = useMusic();
  return (
    <Button variant="ghost" size="icon" onClick={() => setOpen(!open)} aria-pressed={open} aria-label={open ? "Hide music player" : playing ? "Show music player, playing" : "Show music player"}>
      {playing ? (
        <svg viewBox="0 0 20 20" className="size-5 text-gold-ink" aria-hidden>
          {[2, 6.6, 11.2, 15.8].map((x, i) => (
            <rect key={x} x={x} y="3" width="2.6" height="14" fill="currentColor" className="origin-bottom animate-[eq_0.9s_ease-in-out_infinite_alternate]" style={{ animationDelay: `${i * -0.27}s` }} />
          ))}
        </svg>
      ) : (
        <Music2 className="size-5" />
      )}
    </Button>
  );
}

export function UserMenu({ pending }: { pending: number }) {
  const viewer = useViewer();
  const router = useRouter();
  useSocketEvent("queue:changed", () => router.refresh());
  if (!viewer) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="relative ml-1.5 flex rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/60" aria-label={`Account menu for ${viewer.username}${pending > 0 ? `, ${pending} waiting for review` : ""}`}>
          <UserAvatar user={viewer} size={38} />
          {pending > 0 && <span className="absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full border-2 border-well bg-gold" />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <p className="truncate px-2.5 py-2 text-lg leading-tight font-bold">{viewer.username}</p>
        {/* A phone has no room for it in the bar. */}
        <DropdownMenuItem asChild className="sm:hidden">
          <Link href="/shop" className="items-start">
            <Coin className="size-5" />
            <span>
              <span className="num font-bold">{viewer.coins.toLocaleString("en-US")}</span> coins
              {viewer.split && <CoinSplit split={viewer.split} className="mt-1 flex-col items-start text-sm text-muted-foreground" />}
            </span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/u/${viewer.username}`}>
            <UserRound /> Profile and characters
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/threads/tracker">
            <MessagesSquare /> Your threads
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/characters/new">
            <Plus /> New character
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/me/npcs">
            <Users /> Your NPCs
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/me/shelf">
            <Archive /> Your comics
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings /> Settings
          </Link>
        </DropdownMenuItem>
        {isMod(viewer) && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/moderation">
                <Shield /> Moderation
                {pending > 0 && <span className="num ml-auto rounded-sm bg-gold px-1.5 text-sm font-bold text-[#0b1437]">{pending}</span>}
              </Link>
            </DropdownMenuItem>
            {viewer.role === "ADMIN" && (
              <DropdownMenuItem asChild>
                <Link href="/admin">
                  <Wrench /> Admin
                </Link>
              </DropdownMenuItem>
            )}
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOutAction()}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function CoinBalance() {
  const viewer = useViewer();
  if (!viewer) return null;
  return (
    <Link href="/shop" className="hidden h-10 items-center gap-2 rounded-md px-2.5 font-bold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 sm:flex" aria-label={`${viewer.coins} coins${viewer.split ? `, ${viewer.split.earned} earned and ${viewer.split.boost} from boosting` : ""}. Open the shop.`}>
      {viewer.split ? (
        // One number for both would promise more than a rank-up can use.
        <span className="grid gap-y-1 text-sm leading-none">
          {[viewer.split.earned, viewer.split.boost].map((n, i) => (
            <span key={i} className="flex items-center gap-1.5 whitespace-nowrap" title={i === 1 ? "Coins from boosting. They buy everything except ranks, training, resistances and healing." : "Coins you earned"}>
              <Coin boost={i === 1} className="size-4" />
              <AnimatedNumber value={n} className="num" />
              <span className="font-medium text-muted-foreground lg:max-xl:hidden">{i === 1 ? "boost" : "earned"}</span>
            </span>
          ))}
        </span>
      ) : (
        <>
          <Coin />
          <AnimatedNumber value={viewer.coins} className="num" />
        </>
      )}
    </Link>
  );
}

export function MobileNav() {
  const [open, setOpen] = useState(false);
  const active = useActive();
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="-ml-2 lg:hidden" aria-label="Open menu">
          <Menu className="size-5.5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 gap-0 bg-well" aria-describedby={undefined}>
        <SheetTitle className="px-5 pt-5 pb-3 text-lg">Menu</SheetTitle>
        <nav aria-label="Main">
          <ul>
            {[{ href: "/", label: "Home" }, ...NAV].map(({ href, label, ...rest }) => {
              const current = href !== "/" && active(href, "also" in rest ? (rest.also as string) : undefined);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={() => setOpen(false)}
                    aria-current={current ? "page" : undefined}
                    className={cn("block border-t px-5 py-3.5 text-2xl font-extrabold [font-stretch:78%] hover:bg-accent focus-visible:bg-accent focus-visible:outline-none", current && "text-gold-ink")}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
