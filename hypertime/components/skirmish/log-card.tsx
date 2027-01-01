"use client";
import { Trophy } from "lucide-react";
import { listOf } from "@/lib/nemesis/words";
import { DAMAGE } from "@/lib/powers";
import type { SkirmishEvent, SkirmishLog } from "@/lib/skirmish/engine";
import { endingOf, endWords, payLine, skirmishEvent, skirmishHeadline } from "@/lib/skirmish/words";
import { cn } from "@/lib/utils";
import { eventLine, Prepared, SpentNote, Working } from "../combat/combat-log-card";
import { ofDuel, Struck, Sum, usePlay } from "../combat/log-parts";
import { SupportWorking } from "../combat/support-log";
import { SkirmishTag } from "./bits";

/** What happened between two moves. A new round gets a line of its own. */
function Events({ events, className }: { events: SkirmishEvent[]; className?: string }) {
  if (events.length === 0) return null;
  return (
    <ul className={cn("space-y-1 border-t px-5 py-3.5 font-semibold [overflow-wrap:anywhere]", className)}>
      {events.map((e, i) =>
        !ofDuel<SkirmishEvent>(e) && e.type === "round" ? (
          <li key={i} data-event className="display text-2xl text-foreground not-first:pt-1.5">
            Round {e.round}
          </li>
        ) : (
          <li key={i} data-event>
            {ofDuel<SkirmishEvent>(e) ? eventLine(e) : skirmishEvent(e)}
          </li>
        ),
      )}
    </ul>
  );
}

/** One post in a skirmish, with its working shown. */
export function SkirmishLogCard({ id, log, fresh }: { id: string; log: SkirmishLog; fresh: boolean }) {
  const { root, replay } = usePlay(id, fresh);
  const [hit] = log.hits;
  const wide = log.hits.length > 1;
  const one = hit && !wide ? hit : null;
  const end = log.outcome && endWords(endingOf(log.outcome), log.outcome.how, log.names);
  const winner = log.outcome?.winner ?? null;
  const plain = log.action === "end";

  if (log.action === "start")
    return (
      <div ref={root} className="sk-cover dark rounded-md px-5 py-6 sm:px-7">
        <SkirmishTag />
        <div className="sk-sides mt-3">
          {(["A", "B"] as const).map((side) => (
            <div key={side} data-side={side} className={cn("min-w-0", side === "A" ? "order-1" : "order-3")}>
              <p data-headline className="display text-3xl [overflow-wrap:anywhere] sm:text-5xl">
                {log.names[side]}
              </p>
              <p className="mt-1.5 text-white/90">{listOf(log.teams?.[side] ?? [])}</p>
            </div>
          ))}
          <span className="sk-vs display order-2 text-2xl" aria-label="against">
            VS
          </span>
        </div>
        <p className="mx-auto mt-4 w-fit rounded-sm bg-black/55 px-3 py-1 text-center font-bold text-white">Round 1. {log.names[log.side]} move first.</p>
      </div>
    );
  const about = [
    `Round ${log.round}, for ${log.names[log.side]}`,
    log.energySpent > 0 && `${log.energySpent} energy spent`,
    log.energyRestored > 0 && `${log.energyRestored} energy restored`,
    hit?.attack.type && `${DAMAGE[hit.attack.type].label.toLowerCase()} damage`,
    one?.meantFor && `meant for ${one.meantFor}`,
  ].filter(Boolean);
  return (
    <div ref={root} data-team={log.side} className="relative overflow-hidden rounded-md border-l-[6px] border-(--team) bg-well" data-testid="skirmish-log">
      <div data-flash className="pointer-events-none absolute inset-0 z-10 bg-crimson opacity-0" aria-hidden />
      <Events events={log.before} className="border-t-0 text-muted-foreground" />
      {!plain && (
        <div className={cn("flex flex-wrap items-stretch gap-x-8 gap-y-5 p-5", log.before.length > 0 && "border-t")}>
          <div className="min-w-0 flex-1 basis-72">
            <p data-headline className="text-xl leading-tight font-bold [font-stretch:84%] [overflow-wrap:anywhere]">
              {skirmishHeadline(log)}
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground [overflow-wrap:anywhere]">{about.join(", ")}</p>
          {log.spent && <SpentNote spent={log.spent} />}
          {log.action === "prepare" && <Prepared />}
            {one && <Working attack={one.attack} from={log.actor.name} name={one.target.name} className="mt-4" />}
            {wide && (
              <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {log.hits.map((h) => (
                  <Struck key={h.target.characterId} hit={h} by={log.actor.name} />
                ))}
              </ul>
            )}
            {log.support && <SupportWorking s={log.support} className="mt-4" />}
            {log.action === "cover" && <p className="mt-3 text-muted-foreground">Until their next move, whatever is meant for {log.on?.name} hits them instead, and they are guarding.</p>}
          </div>
          {!log.support && (one || log.healed > 0) && <Sum hit={one} healed={log.healed} on={one ? one.target : (log.on ?? log.actor)} replay={replay} />}
        </div>
      )}
      <Events events={log.events} />
      {end && (
        <div data-winner className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5", winner ? "bg-gold text-(--on-gold)" : "bg-muted")}>
          {winner && <Trophy className="size-6 shrink-0" aria-hidden />}
          <p className="min-w-0 flex-1 basis-60">
            <span className="block text-xl font-extrabold [font-stretch:80%] [overflow-wrap:anywhere]">{end.title}</span>
            <span className="block">{[end.line, payLine(log.coins ?? 0)].filter(Boolean).join(" ")}</span>
          </p>
        </div>
      )}
    </div>
  );
}
