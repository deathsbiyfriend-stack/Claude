import { Lock } from "lucide-react";
import type { Allowance } from "@/lib/characters";
import { RULES } from "@/lib/rules";
import { cn } from "@/lib/utils";

/** All the places at once: who is in which, what is still open, what the shop sells, and what boosting lends. */
export function CanonSlots({ allowed: { names, slots, lent }, className }: { allowed: Allowance; className?: string }) {
  const own = Array.from({ length: Math.max(RULES.canonMax, slots) }, (_, i) => ({ name: i < slots ? names[i] : undefined, open: i < slots, about: i < RULES.canonFree ? "Free slot" : i < slots ? "Bought slot" : "Buy in the shop" }));
  // Whoever is past their own slots is in one that came with a boost.
  const borrowed = [...names.slice(slots), ...Array.from({ length: lent }, () => undefined)].map((name) => ({ name, open: true, about: "Booster place" }));
  return (
    <ol className={cn("grid grid-cols-2 gap-1.5 sm:grid-cols-4", className)} aria-label="Your canon slots">
      {[...own, ...borrowed].map(({ name, open, about }, i) => (
        <li key={i} className={cn("min-w-0 rounded-md border-2 px-3 py-2 leading-tight", name ? "border-transparent bg-accent" : "border-dashed border-input", !name && open && "border-gold")}>
          <span className={cn("flex items-center gap-1.5 truncate font-bold", !open && "text-muted-foreground")}>
            {!open && <Lock className="size-3.5 shrink-0" aria-hidden />}
            <span className="truncate">{name ?? (open ? "Open" : "Locked")}</span>
          </span>
          <span className="block text-sm text-muted-foreground">{about}</span>
        </li>
      ))}
    </ol>
  );
}
