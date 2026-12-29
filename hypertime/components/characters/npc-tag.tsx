import { cn } from "@/lib/utils";

/** Says that somebody is supporting cast, wherever their name comes up in a list. Cards carry their own. */
export function NpcTag({ forum, className }: { /** Everybody can use them. */ forum?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex h-5 shrink-0 items-center rounded-sm bg-npc px-1.5 align-middle text-xs leading-none font-bold tracking-wide whitespace-nowrap text-white", className)} title={forum ? "One of the forum’s NPCs. Anybody can write as them." : "An NPC, part of a player’s supporting cast"}>
      {forum ? "Forum NPC" : "NPC"}
    </span>
  );
}
