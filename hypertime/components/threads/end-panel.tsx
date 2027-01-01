import type { ReactNode } from "react";
import { ENDING, ENDINGS, type Ending } from "@/lib/threads/turns";
import { cn } from "@/lib/utils";

export const readEnding = (value: string | null): Ending | null => ENDINGS.find((e) => e === value) ?? null;

/** The last panel of a story: how it ended, the last words, and whatever can be done about it. */
export function EndPanel({ ending, words = "Locked", closing, small, children }: { ending: Ending | null; /** When it has no ending of its own. */ words?: string; closing?: string | null; /** As a preview. */ small?: boolean; children?: ReactNode }) {
  return (
    <div className={cn("ending", small ? "ending-small" : "ending-lands")} data-ending={ending ?? "NONE"}>
      <div className="ending-cap">
        <p className="ending-words display text-balance">{ending ? ENDING[ending].words : words}</p>
      </div>
      <div className={cn("flex min-w-0 flex-col justify-center gap-3", small ? "p-4" : "p-5 sm:py-6")}>
        {closing && <p className={cn("story [overflow-wrap:anywhere] italic", small ? "!text-base" : "!text-xl")}>“{closing}”</p>}
        {children}
      </div>
    </div>
  );
}
