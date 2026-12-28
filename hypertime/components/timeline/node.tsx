"use client";
import Image from "next/image";
import { memo, type CSSProperties } from "react";
import { TimeAgo } from "@/components/time-ago";
import { Button } from "@/components/ui/button";
import Link from "@/components/link";
import type { Item } from "@/lib/timeline/layout";
import { kindLabel, years, type StreamEra, type StreamEvent, type StreamFace, type StreamTeam } from "@/lib/timeline/stream";
import { cn } from "@/lib/utils";
import { Star } from "./star";

const place = ({ wide, narrow, dot }: Item) =>
  ({ "--top-w": `${wide.top}rem`, "--tall-w": `${wide.height}rem`, "--dot-w": `${dot.wide}rem`, "--top-n": `${narrow.top}rem`, "--tall-n": `${narrow.height}rem`, "--dot-n": `${dot.narrow}rem` }) as CSSProperties;

/** What an event without a team is drawn in. */
export const PLAIN = "#9fb0d6";

export function Faces({ faces, max = 4, size = 26 }: { faces: StreamFace[]; max?: number; size?: number }) {
  if (faces.length === 0) return null;
  return (
    <span className="flex items-center">
      {faces.slice(0, max).map((f, i) => (
        <span key={f.id} title={f.name} className={cn("relative block shrink-0 overflow-hidden rounded-sm bg-secondary ring-2 ring-card", i > 0 && "-ml-1.5")} style={{ width: size, height: size * 1.2 }}>
          {f.portraitUrl ? <Image src={f.portraitUrl} alt="" width={size * 2} height={Math.round(size * 2.4)} className="size-full object-cover object-top" /> : <span className="grid size-full place-items-center text-xs font-bold">{f.name.slice(0, 1)}</span>}
        </span>
      ))}
      {faces.length > max && <span className="num ml-1.5 text-sm font-bold text-muted-foreground">+{faces.length - max}</span>}
    </span>
  );
}

type NodeProps = { item: Item; event: StreamEvent; faces: StreamFace[]; team: StreamTeam | undefined; overview: boolean; dim: boolean; found: boolean; appear: boolean; onOpen: (id: string) => void; onPoint: (id: string | null) => void };

/** One event on the line: its dot, and in full view its card. */
export const EventNode = memo(function EventNode({ item, event: e, faces, team, overview, dim, found, appear, onOpen, onPoint }: NodeProps) {
  const fixed = e.type === "FIXED_POINT";
  const waiting = e.status === "PENDING" ? "Under review" : e.status === "DENIED" ? "Needs changes" : null;
  const kind = e.type === "EVENT" ? null : kindLabel(e.type);
  return (
    <div className={cn("ts-item", appear && "ts-in")} data-side={item.side} style={{ ...place(item), "--tone": fixed ? "var(--gold)" : (team?.color ?? PLAIN) } as CSSProperties}>
      <a
        id={`event-${e.id}`}
        href={`#event-${e.id}`}
        className="ts-node"
        data-event={e.id}
        data-type={e.type}
        data-status={e.status}
        data-dim={dim}
        data-found={found}
        aria-label={[kind, e.title, waiting].filter(Boolean).join(", ")}
        onClick={(ev) => {
          if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
          ev.preventDefault();
          onOpen(e.id);
        }}
        onPointerEnter={() => onPoint(e.id)}
        onPointerLeave={() => onPoint(null)}
      >
        <span className={cn("ts-dot", fixed && "ts-star")} data-type={e.type}>
          {fixed && <Star className="size-full" />}
        </span>
        {overview ? (
          <span className="ts-name text-sm font-bold">{e.title}</span>
        ) : (
          <>
            <span className="ts-card" data-type={e.type}>
              <span className={cn("flex min-h-0 w-full flex-1 flex-col px-4 py-3.5 sm:px-5", fixed && "items-start md:items-center")}>
                {(e.dateLabel || kind || waiting) && (
                  <span className="mb-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm font-semibold text-muted-foreground">
                    {kind && <span className={cn("rounded-sm px-1.5 py-px font-bold", fixed ? "bg-gold text-(--on-gold)" : "bg-secondary text-secondary-foreground")}>{kind}</span>}
                    {waiting && <span className={cn("rounded-sm px-1.5 py-px font-bold", e.status === "DENIED" ? "bg-crimson text-white" : "border border-dashed border-input")}>{waiting}</span>}
                    {e.dateLabel && <span className="truncate">{e.dateLabel}</span>}
                  </span>
                )}
                <span className={cn("line-clamp-2 leading-[1.08] font-extrabold [font-stretch:80%] [overflow-wrap:anywhere]", fixed ? "text-2xl sm:text-3xl" : "text-xl sm:text-[1.45rem]")}>{e.title}</span>
                <span className="mt-1.5 line-clamp-2 font-prose text-[0.9375rem] leading-snug text-muted-foreground">{e.excerpt}</span>
                {(faces.length > 0 || team) && (
                  <span className="mt-auto flex w-full items-center gap-3 pt-2.5" style={fixed ? { justifyContent: "inherit" } : undefined}>
                    <Faces faces={faces} />
                    {team && (
                      <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                        <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: team.color }} />
                        <span className="truncate">{team.name}</span>
                      </span>
                    )}
                  </span>
                )}
              </span>
            </span>
            <span className="ts-arm" />
          </>
        )}
      </a>
    </div>
  );
});

export function EraBand({ item, count, overview }: { item: Item; count: number; overview: boolean }) {
  const { era } = item;
  return (
    <section className="ts-item z-[3]" id={`era-${era.order}`} style={{ ...place(item), "--tone": era.color } as CSSProperties} data-era={era.id}>
      <div className={cn("ts-band", overview ? "grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 px-4 sm:px-6" : "content-center gap-x-9 px-5 sm:px-8 md:grid-cols-[minmax(7.5rem,auto)_minmax(0,1fr)_auto] md:items-center")} data-now={era.protected}>
        <p className={cn("ts-years num display", overview ? "text-2xl" : "text-4xl max-md:mb-1 md:text-[4.25rem]")}>
          <span className="sr-only">Years </span>
          {years(era)}
        </p>
        <div className="min-w-0">
          <h2 className={cn("display truncate", overview ? "text-xl sm:text-2xl" : "text-3xl sm:text-4xl md:text-5xl md:pb-0.5")}>{era.name}</h2>
          {!overview && <p className={cn("mt-1.5 line-clamp-3 text-[1.0625rem] leading-snug md:line-clamp-2", !era.protected && "text-muted-foreground")}>{era.description}</p>}
        </div>
        <p className={cn("num shrink-0 text-sm font-semibold", !overview && "max-md:absolute max-md:top-5 max-md:right-5", !era.protected && "text-muted-foreground")}>{count === 0 ? "Unwritten" : `${count} ${count === 1 ? "event" : "events"}`}</p>
      </div>
    </section>
  );
}

export function EmptyEra({ item, overview, onAdd }: { item: Item; overview: boolean; onAdd: (era: StreamEra) => void }) {
  return (
    <div className="ts-item" style={{ ...place(item), "--tone": item.era.color } as CSSProperties}>
      <div className="ts-fog max-md:pl-8">
        <div>
          {!overview && <p className="mb-3 font-prose text-lg text-muted-foreground italic">{item.era.protected ? "The present is wide open." : "Nobody has written this down yet."}</p>}
          <Button variant="outline" size={overview ? "xs" : "default"} className="bg-background" onClick={() => onAdd(item.era)}>
            Write the first event
          </Button>
        </div>
      </div>
    </div>
  );
}

export type LiveThread = { id: string; title: string; board: string; lastPostAt: Date };

/** Where the line stops: today, and what people are writing right now. */
export function PresentDay({ item, threads }: { item: Item; threads: LiveThread[] }) {
  return (
    <section className="ts-item" id="now" style={place(item)} aria-labelledby="now-title">
      <span className="ts-beacon" aria-hidden />
      <div className="max-md:pl-11 md:pt-14 md:text-center">
        <h2 id="now-title" className="display pt-2 text-3xl md:text-4xl">
          You are here
        </h2>
        <p className="mt-1.5 text-muted-foreground">{threads.length > 0 ? "The next events are being written in these threads." : "The next event starts with a thread."}</p>
        {threads.length > 0 && (
          <ul className="mt-4 grid gap-1.5 text-left md:grid-cols-3 md:gap-3">
            {threads.map((t) => (
              <li key={t.id} className="min-w-0">
                <Link href={`/threads/${t.id}`} className="block h-full rounded-md bg-card px-4 py-2.5 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 md:py-3.5">
                  <span className="block truncate font-bold">{t.title}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {t.board}, <TimeAgo date={t.lastPostAt} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
