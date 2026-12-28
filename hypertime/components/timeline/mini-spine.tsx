import { cn } from "@/lib/utils";
import { years, type StreamEra } from "@/lib/timeline/stream";
import { Star } from "./star";

export type Beside = { title: string; type: string } | null;

/** A short piece of the line: the era, what comes before and after, and in the middle the event this is about. Safe on the server. */
export function MiniSpine({ era, before, after, title, fixed, color, className }: { era: Pick<StreamEra, "name" | "startYear" | "endYear" | "color">; before: Beside; after: Beside; title: string; fixed?: boolean; color?: string; className?: string }) {
  const row = (what: Beside, empty: string) => (
    <li className="relative flex min-h-9 items-center pl-9 text-sm text-muted-foreground">
      <Dot fixed={what?.type === "FIXED_POINT"} hollow={!what} />
      <span className={cn("line-clamp-2 leading-snug [overflow-wrap:anywhere]", !what && "italic")}>{what?.title ?? empty}</span>
    </li>
  );
  return (
    <div className={cn("overflow-hidden rounded-md bg-well", className)}>
      <p className="flex items-baseline justify-between gap-3 border-t-3 px-4 py-2.5" style={{ borderColor: era.color, background: `color-mix(in oklab, ${era.color} 20%, var(--well))` }}>
        <span className="truncate font-extrabold [font-stretch:84%]">{era.name}</span>
        <span className="num shrink-0 text-sm font-semibold text-muted-foreground">{years(era)}</span>
      </p>
      <ol className="relative space-y-1.5 px-4 py-4 before:absolute before:inset-y-0 before:left-[1.6rem] before:w-[3px] before:rounded-full before:bg-(--rail)" style={{ "--rail": era.color } as React.CSSProperties}>
        {row(before, "The era starts here")}
        <li className="relative flex min-h-12 items-center pl-9">
          <Dot fixed={fixed} here color={color} />
          <span className="line-clamp-3 rounded-sm border-2 border-gold bg-card px-3 py-1.5 leading-tight font-bold [overflow-wrap:anywhere]">{title || "Your event"}</span>
        </li>
        {row(after, "Nothing after it yet")}
      </ol>
    </div>
  );
}

function Dot({ fixed, hollow, here, color }: { fixed?: boolean; hollow?: boolean; here?: boolean; color?: string }) {
  if (fixed) return <Star className={cn("absolute left-[0.7rem] -translate-x-1/2 text-gold", here ? "size-8" : "size-6")} />;
  return <span className={cn("absolute left-[0.7rem] -translate-x-1/2 rounded-full ring-3 ring-well", here ? "size-4" : "size-2.5", hollow && "opacity-40")} style={{ background: here ? (color ?? "var(--gold)") : "var(--rail)" }} aria-hidden />;
}
