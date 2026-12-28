import Link from "@/components/link";
import type { HistoryItem } from "@/lib/timeline/read";
import { years } from "@/lib/timeline/stream";
import { Star } from "./star";

/** The part of the Time Stream that belongs to one character, team or Codex entry, era by era. */
export function History({ title, events, all, small }: { title: string; events: HistoryItem[]; /** Where the page of the Time Stream shows only these. */ all?: string; small?: boolean }) {
  if (events.length === 0) return null;
  const eras = [...new Map(events.map((e) => [e.era.name, e.era])).values()];
  return (
    <section data-testid="history">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className={small ? "text-2xl" : "text-3xl"}>{title}</h2>
        {all && (
          <Link href={all} className="inline-link font-semibold">
            Open on the Time Stream
          </Link>
        )}
      </div>
      <ol className="relative space-y-5 before:absolute before:inset-y-1 before:left-[7px] before:w-[3px] before:rounded-full before:[background:var(--rail)]" style={{ "--rail": `linear-gradient(${[...eras, eras.at(-1)!].map((e) => e.color).join(", ")})` } as React.CSSProperties}>
        {eras.map((era) => (
          <li key={era.name}>
            <p className="relative pl-7 text-sm font-semibold text-muted-foreground">
              <span className="absolute top-1/2 left-0 h-[3px] w-4.5 -translate-y-1/2 rounded-full" style={{ background: era.color }} aria-hidden />
              {era.name} <span className="num">{years(era)}</span>
            </p>
            <ul className="mt-1.5 space-y-0.5">
              {events
                .filter((e) => e.era.name === era.name)
                .map((e) => (
                  <li key={e.id} className="relative">
                    {e.type === "FIXED_POINT" ? <Star className="absolute top-2 left-[8.5px] size-5.5 -translate-x-1/2 text-gold" /> : <span className="absolute top-3.5 left-[8.5px] size-2.5 -translate-x-1/2 rounded-full ring-3 ring-background" style={{ background: era.color }} aria-hidden />}
                    <Link href={`/timeline#event-${e.id}`} className="ml-5 flex flex-wrap items-baseline gap-x-3 rounded-md px-2 py-1.5 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60">
                      <span className="min-w-0 leading-snug font-bold [overflow-wrap:anywhere]">{e.title}</span>
                      {e.dateLabel && <span className="text-sm text-muted-foreground">{e.dateLabel}</span>}
                    </Link>
                  </li>
                ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
