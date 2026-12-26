import { Lock } from "lucide-react";
import type { Allowance } from "@/lib/characters";
import { RULES } from "@/lib/rules";
import { cn } from "@/lib/utils";

/** All four places at once: who is in which, what is still open, and what the shop sells. */
export function CanonSlots({ allowed, className }: { allowed: Allowance; className?: string }) {
  return (
    <ol className={cn("grid grid-cols-2 gap-1.5 sm:grid-cols-4", className)} aria-label="Your canon slots">
      {Array.from({ length: Math.max(RULES.canonMax, allowed.canon) }, (_, i) => {
        const name = allowed.names[i];
        const open = !name && i < allowed.slots;
        return (
          <li key={i} className={cn("min-w-0 rounded-md border-2 px-3 py-2 leading-tight", name ? "border-transparent bg-accent" : "border-dashed border-input", open && "border-gold")}>
            <span className={cn("flex items-center gap-1.5 truncate font-bold", !name && !open && "text-muted-foreground")}>
              {!name && !open && <Lock className="size-3.5 shrink-0" aria-hidden />}
              <span className="truncate">{name ?? (open ? "Open" : "Locked")}</span>
            </span>
            <span className="block text-sm text-muted-foreground">{i < RULES.canonFree ? "Free slot" : open || name ? "Bought slot" : "Buy in the shop"}</span>
          </li>
        );
      })}
    </ol>
  );
}
