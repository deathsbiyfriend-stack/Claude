import { Lock } from "lucide-react";
import { TURN, type Turn } from "@/lib/threads/turns";
import { cn } from "@/lib/utils";

/** Whose turn it is, as a speech balloon. */
export function TurnMark({ turn, label = TURN[turn].label, className }: { turn: Turn; /** In place of the usual words. */ label?: string; className?: string }) {
  return (
    <span className={cn("tn", className)} data-turn={turn} data-testid="turn-mark" title={TURN[turn].title}>
      {turn === "locked" && <Lock className="size-3.5" aria-hidden />}
      {label}
      {turn === "waiting_on" && (
        <span className="tn-dots" aria-hidden>
          <i />
          <i />
          <i />
        </span>
      )}
    </span>
  );
}
