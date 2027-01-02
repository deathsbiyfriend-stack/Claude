import type { ReactNode } from "react";
import type { IconStyle } from "@/lib/phone/skins";
import { cn } from "@/lib/utils";

export type AppKey = "pulse" | "messages" | "photos" | "settings" | "sheet" | "team" | "stream" | "codex" | "forum" | "wanted" | "roster" | "shop" | "atlas";
export const APP_NAMES: Record<AppKey, string> = { pulse: "Pulse", messages: "Messages", photos: "Photos", settings: "Settings", sheet: "My sheet", team: "My team", stream: "Time Stream", codex: "Codex", forum: "The forum", wanted: "Wanted", roster: "Roster", shop: "Shop", atlas: "Atlas" };

/** Drawn on a 24 by 24 grid. `ink` is the line, `solid` whatever is filled in. */
const GLYPHS: Record<AppKey, ReactNode> = {
  pulse: <path d="M2 13h4.2l2-7 4 13.2 3-9.7 1.4 3.5H22" />,
  messages: (
    <>
      <path d="M4 4.5h16a1.6 1.6 0 0 1 1.6 1.6v9.2a1.6 1.6 0 0 1-1.6 1.6h-7.4L6.4 21.4l1-4.5H4a1.6 1.6 0 0 1-1.6-1.6V6.1A1.6 1.6 0 0 1 4 4.5z" />
      <path d="M12.9 6.8l-3.2 4.4h2.9l-1.2 3.6 3.6-4.8h-2.9z" className="fill-current" strokeWidth="1" />
    </>
  ),
  photos: (
    <>
      <path d="M2.8 4.6h18.4v14.8H2.8z" />
      <path d="M2.8 16.2l5.4-6 4.2 4.6 2.5-2.6 6.3 6" />
      <circle cx="16.4" cy="8.6" r="1.7" className="fill-current" />
    </>
  ),
  settings: (
    <>
      <path d="M12 2.6l2 2.7 3.3-.6.6 3.3 3 1.5-1.4 3 1.4 3-3 1.5-.6 3.3-3.3-.6-2 2.7-2-2.7-3.3.6-.6-3.3-3-1.5 1.4-3-1.4-3 3-1.5.6-3.3 3.3.6z" strokeLinejoin="round" />
      <circle cx="12" cy="12.4" r="3.2" />
    </>
  ),
  sheet: (
    <>
      <path d="M5 2.8h14v18.4H5z" />
      <circle cx="12" cy="9" r="2.7" />
      <path d="M7.8 17.6c.5-2.7 2-4.1 4.2-4.1s3.7 1.4 4.2 4.1" />
    </>
  ),
  team: (
    <>
      <circle cx="12" cy="7.3" r="3" />
      <circle cx="4.8" cy="10.2" r="2" />
      <circle cx="19.2" cy="10.2" r="2" />
      <path d="M6.8 19.6c.4-4 2.2-6.2 5.2-6.2s4.8 2.2 5.2 6.2M2 17.6c.1-2.1 1-3.4 2.5-3.7M22 17.6c-.1-2.1-1-3.4-2.5-3.7" />
    </>
  ),
  stream: (
    <>
      <path d="M2 17c5 0 5-10 10-10s5 10 10 10M2 7c5 0 5 10 10 10s5-10 10-10" />
      <circle cx="7" cy="12" r="1.5" className="fill-current" />
      <circle cx="17" cy="12" r="1.5" className="fill-current" />
    </>
  ),
  codex: (
    <>
      <path d="M12 6.4C9.6 4.6 6.4 4 2.8 4.2v14.4c3.6-.2 6.8.4 9.2 2.2 2.4-1.8 5.6-2.4 9.2-2.2V4.2C17.6 4 14.4 4.6 12 6.4z" />
      <path d="M12 6.4v14.4M6 8.6c1.2 0 2.3.2 3.2.5M6 12.2c1.2 0 2.3.2 3.2.5M18 8.6c-1.2 0-2.3.2-3.2.5M18 12.2c-1.2 0-2.3.2-3.2.5" />
    </>
  ),
  wanted: (
    <>
      <path d="M4.5 3.2h15v13.3l-4.3 4.3H4.5z" />
      <path d="M19.5 16.5h-4.3v4.3M8 7h8" />
      <circle cx="12" cy="13" r="2.7" />
    </>
  ),
  roster: (
    <>
      <path d="M9 6h12.2M9 12h12.2M9 18h12.2" />
      <circle cx="4.3" cy="6" r="1.5" className="fill-current" />
      <circle cx="4.3" cy="12" r="1.5" className="fill-current" />
      <circle cx="4.3" cy="18" r="1.5" className="fill-current" />
    </>
  ),
  forum: (
    <>
      <path d="M3 20.5V10l9-7 9 7v10.5z" />
      <path d="M9.2 20.5v-6.7h5.6v6.7" />
    </>
  ),
  atlas: (
    <>
      <path d="M12 21.4c4.4-5 6.6-8.7 6.6-11.8a6.6 6.6 0 1 0-13.2 0c0 3.1 2.2 6.8 6.6 11.8z" />
      <circle cx="12" cy="9.5" r="2.4" className="fill-current" />
    </>
  ),
  shop: (
    <>
      <path d="M4 8.5h16l-1.3 12H5.3z" />
      <path d="M8.3 11V7a3.7 3.7 0 0 1 7.4 0v4" />
    </>
  ),
};

/** The same things in eight bits, for the phone that has no more than that. */
const PIXELS: Record<AppKey, string[]> = {
  pulse: ["............", ".....#......", ".....#......", "....##......", "....##...#..", "###.#.#..##.", "..##..#.#.##", "......#.#...", "......##....", ".......#....", "............", "............"],
  messages: ["............", ".##########.", "#..........#", "#..##.##...#", "#..........#", "#..#####...#", "#..........#", ".###.######.", "...#.#......", "...##.......", "............", "............"],
  photos: ["............", "############", "#..........#", "#.......##.#", "#.......##.#", "#..#.......#", "#.###..#...#", "######.###.#", "############", "############", "............", "............"],
  settings: [".....##.....", "..#.####.#..", ".##########.", "..###..###..", ".###....###.", "###......###", "###......###", ".###....###.", "..###..###..", ".##########.", "..#.####.#..", ".....##....."],
  sheet: ["............", ".#########..", ".#.......#..", ".#..###..#..", ".#..###..#..", ".#.......#..", ".#.#####.#..", ".#.#####.#..", ".#.......#..", ".#########..", "............", "............"],
  team: ["............", ".....##.....", ".....##.....", ".##..##..##.", ".##.####.##.", "....####....", "####.##.####", "####.##.####", "#..#.##.#..#", "............", "............", "............"],
  stream: ["............", "##........##", "..##....##..", "....#..#....", ".....##.....", "....#..#....", "..##....##..", "##........##", "............", "............", "............", "............"],
  codex: ["............", "#####..#####", "#...#..#...#", "#.#.#..#.#.#", "#...#..#...#", "#.#.#..#.#.#", "#...#..#...#", "####.##.####", "....####....", ".....##.....", "............", "............"],
  wanted: [".##########.", ".#........#.", ".#.######.#.", ".#........#.", ".#...##...#.", ".#..####..#.", ".#...##...#.", ".#..####..#.", ".#........#.", ".##########.", "............", "............"],
  roster: ["............", "##..########", "##..########", "............", "............", "##..########", "##..########", "............", "............", "##..########", "##..########", "............"],
  forum: ["............", ".....##.....", "....####....", "...######...", "..########..", ".##########.", "..########..", "..###..###..", "..###..###..", "..###..###..", "............", "............"],
  atlas: ["....####....", "...######...", "..###..###..", "..##....##..", "..##....##..", "..###..###..", "...######...", "...######...", "....####....", "....####....", ".....##.....", ".....##....."],
  shop: ["............", "....####....", "...#....#...", ".##########.", ".##########.", ".##########.", ".##########.", ".##########.", "..########..", "............", "............", "............"],
};

export function Glyph({ app, pixel, className }: { app: AppKey; pixel?: boolean; className?: string }) {
  if (pixel)
    return (
      <svg viewBox="0 0 12 12" shapeRendering="crispEdges" className={className} aria-hidden>
        <path d={PIXELS[app].flatMap((row, y) => [...row].flatMap((c, x) => (c === "#" ? `M${x} ${y}h1v1h-1z` : []))).join("")} fill="currentColor" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {GLYPHS[app]}
    </svg>
  );
}

export function AppIcon({ app, look, badge = 0, className }: { app: AppKey; look: IconStyle; badge?: number; className?: string }) {
  return (
    <span className={cn("ph-icon relative grid place-items-center", className)} data-look={look} data-app={app}>
      <Glyph app={app} pixel={look === "pixel"} className="relative size-[54%]" />
      {badge > 0 && <Count n={badge} className="absolute -top-1.5 -right-1.5" />}
    </span>
  );
}
export const Count = ({ n, className }: { n: number; className?: string }) => (
  <span className={cn("ph-count num", className)} aria-hidden>
    {n > 99 ? "99+" : n}
  </span>
);

/** The mark of a news desk, where a character has their portrait. */
export function DeskMark({ handle }: { handle: string }) {
  if (handle === "gothamgazette")
    return (
      <svg viewBox="0 0 40 40" className="size-full">
        <path fill="#17151a" d="M0 0h40v40H0z" />
        <path d="M0 33h40M0 36h40" stroke="#c9a24a" strokeWidth="1.2" />
        <text x="20" y="28" textAnchor="middle" fontFamily='"Pirata One", serif' fontSize="28" fill="#ece8df">
          G
        </text>
      </svg>
    );
  if (handle === "wgbsofficial")
    return (
      <svg viewBox="0 0 40 40" className="size-full">
        <path fill="#0c6b73" d="M0 0h40v40H0z" />
        <path d="M11 14a13 13 0 0 1 18 0M14.5 17.8a8 8 0 0 1 11 0" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity="0.85" />
        <text x="20" y="31" textAnchor="middle" fontFamily='"Archivo Variable", sans-serif' fontWeight="850" fontSize="10.5" fill="#fff">
          WGBS
        </text>
      </svg>
    );
  if (handle === "dailyplanet")
    return (
      <svg viewBox="0 0 40 40" className="size-full">
        <path fill="#143a8c" d="M0 0h40v40H0z" />
        <circle cx="20" cy="20" r="9.5" fill="#ffc629" />
        <path d="M12.5 16.5q7.5 3 15 0M10.8 21q9.2 3.2 18.4 0M20 10.5v19" stroke="#143a8c" strokeWidth="1.2" fill="none" />
        <ellipse cx="20" cy="20" rx="16.5" ry="5" fill="none" stroke="#fff" strokeWidth="2.4" transform="rotate(-18 20 20)" strokeDasharray="38 13 100" strokeDashoffset="4" />
      </svg>
    );
  return (
    <svg viewBox="0 0 40 40" className="size-full">
      <path fill="#33364a" d="M0 0h40v40H0z" />
      <path d="M10 11h20v18H10zM13.5 15.5h13M13.5 19.5h6M13.5 23.5h6M22.5 19.5h4v5h-4z" fill="none" stroke="#fff" strokeWidth="1.8" />
    </svg>
  );
}
