"use client";
import type { ReactNode } from "react";
import type { BossEvent, BossLog } from "@/lib/nemesis/engine";
import { bossEvent, bossHeadline, endWords, listOf, outcomeOf } from "@/lib/nemesis/words";
import { DAMAGE } from "@/lib/powers";
import { cn } from "@/lib/utils";
import { eventLine, Prepared, SpentNote, Working } from "../combat/combat-log-card";
import { ofDuel, Struck, Sum, usePlay } from "../combat/log-parts";
import { SupportWorking } from "../combat/support-log";
import { Steps } from "./bits";

function line(e: BossEvent, nemesis: string) {
  if (!ofDuel(e)) return bossEvent(e, nemesis);
  if (e.type === "status" && e.shrugged && e.who === nemesis) return `${nemesis} shakes it off. They can only be stopped once in each phase.`;
  return eventLine(e);
}

/** The moments a fight turns on, told large. */
function Moment({ event: e, nemesis }: { event: BossEvent; nemesis: string }) {
  if (e.type === "phase")
    return (
      <div data-moment className="nm-cover dark px-5 py-5">
        <p className="font-bold text-[#ffc629]">{nemesis} changes</p>
        <p className="display text-4xl [overflow-wrap:anywhere] sm:text-5xl">{e.name}</p>
        {e.words && <p className="mt-2 max-w-2xl font-(family-name:--font-prose) text-lg leading-relaxed whitespace-pre-line italic [overflow-wrap:anywhere]">{e.words}</p>}
      </div>
    );
  if (e.type === "telegraph")
    return (
      <div data-moment className="dark bg-[#12060d] text-white">
        <div className="nm-hazard" />
        <p className="px-5 py-4">
          <span className="display block text-3xl text-[#ffc629] [overflow-wrap:anywhere] sm:text-4xl">{e.ability} is coming</span>
          <span className="mt-1 block text-white/85">
            It lands on their next turn, on everybody. <strong className="num">{e.needed}</strong> damage before then breaks it, and a hit on a weak point counts twice.
          </span>
        </p>
        <div className="nm-hazard" />
      </div>
    );
  return (
    <div data-moment className="nm-cover dark px-5 py-4" data-raging>
      <p className="display text-3xl sm:text-4xl">Breaking point</p>
      <p className="mt-1 text-white/85">{nemesis} hits half as hard again from here on, and their guard is halved.</p>
    </div>
  );
}
const isMoment = (e: BossEvent) => e.type === "phase" || e.type === "telegraph" || e.type === "rage";

/** In the order they happened: small ones as a list, and the big ones between them. */
function Events({ events, nemesis, className }: { events: BossEvent[]; nemesis: string; className?: string }) {
  const parts: ReactNode[] = [];
  let lines: string[] = [];
  const flush = () => {
    if (lines.length === 0) return;
    const now = lines;
    lines = [];
    parts.push(
      <ul key={parts.length} className={cn("space-y-1 px-5 py-3.5 font-semibold [overflow-wrap:anywhere]", className)}>
        {now.map((text, i) => (
          <li key={i} data-event>
            {text}
          </li>
        ))}
      </ul>,
    );
  };
  for (const e of events) {
    if (isMoment(e)) {
      flush();
      parts.push(<Moment key={parts.length} event={e} nemesis={nemesis} />);
    } else {
      const text = line(e, nemesis);
      if (text) lines.push(text);
    }
  }
  flush();
  return parts.length > 0 ? <div className="divide-y border-t">{parts}</div> : null;
}

/** One post in a boss fight, with its working shown. Like in a duel, the finished card is there from the start, and the timeline only plays over it. */
export function BossLogCard({ id, log, fresh }: { id: string; log: BossLog; fresh: boolean }) {
  const { root, replay } = usePlay(id, fresh);
  const { nemesis } = log;
  const theirs = log.side === "NEMESIS";
  const [hit] = log.hits;
  const wide = log.action === "release";

  const end = log.outcome && endWords(outcomeOf(log.outcome), log.outcome.how, nemesis);
  const spent = [
    `Round ${log.round}`,
    log.points !== null && `a legendary move, ${log.points === 1 ? "1 point" : `${log.points} points`}`,
    log.energySpent > 0 && `${log.energySpent} energy spent`,
    log.energyRestored > 0 && `${log.energyRestored} energy restored`,
    hit?.attack.type && `${DAMAGE[hit.attack.type].label.toLowerCase()} damage`,
    hit?.meantFor && `meant for ${hit.meantFor}`,
  ].filter(Boolean);

  if (log.action === "start")
    return (
      <div ref={root} className="nm-cover nm-rays dark rounded-md px-5 py-6 sm:px-7">
        <p data-headline className="display text-4xl [overflow-wrap:anywhere] sm:text-5xl">
          {bossHeadline(log)}
        </p>
        <p className="mt-2 text-lg text-white/85">
          {listOf(log.against ?? [])} against {log.actor.name}, who has <span className="num font-bold text-white">{log.actor.maxHp}</span> HP.
        </p>
      </div>
    );
  return (
    <div ref={root} className={cn("relative overflow-hidden rounded-md border-l-[6px] bg-well", theirs ? "border-crimson" : "border-gold")} data-testid="boss-log">
      <div data-flash className="pointer-events-none absolute inset-0 z-10 bg-crimson opacity-0" aria-hidden />
      <Events events={log.before} nemesis={nemesis} className="text-muted-foreground" />
      <div className={cn("flex flex-wrap items-stretch gap-x-8 gap-y-5 p-5", log.before.length > 0 && "border-t")}>
        <div className="min-w-0 flex-1 basis-72">
          <p data-headline className="text-xl leading-tight font-bold [font-stretch:84%] [overflow-wrap:anywhere]">
            {bossHeadline(log)}
          </p>
          <p className="mt-0.5 text-sm text-muted-foreground">{spent.join(", ")}</p>
          {log.spent && <SpentNote spent={log.spent} />}
          {log.action === "prepare" && <Prepared />}
          {hit && !wide && <Working attack={hit.attack} from={log.actor.name} name={hit.target.name} className="mt-4" />}
          {wide && (
            <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {log.hits.map((h) => (
                <Struck key={h.target.characterId} hit={h} by={log.actor.name} />
              ))}
              {log.hits.length === 0 && <li className="text-muted-foreground">It hits nobody.</li>}
            </ul>
          )}
          {log.support && <SupportWorking s={log.support} className="mt-4" />}
          {log.work && (
            <div className="mt-4 max-w-md">
              <p className="mb-1.5 flex justify-between gap-3 text-sm">
                <span className="font-bold">{log.work.steps === 2 ? "Two steps, because this is what they are good at" : "One step further"}</span>
                <span className="num whitespace-nowrap">
                  {log.work.done} / {log.work.need}
                </span>
              </p>
              <Steps done={log.work.done} need={log.work.need} />
            </div>
          )}
          {log.guess && (
            <p className="mt-3 text-lg [overflow-wrap:anywhere]">
              “{log.guess.text}” <span className={cn("font-bold", log.guess.right ? "text-good" : "text-crimson-ink")}>{log.guess.right ? "That is right." : "That is not it."}</span>
            </p>
          )}
          {log.action === "cover" && <p className="mt-3 text-muted-foreground">Until their next turn, whatever is meant for {log.on?.name} hits them instead, and they are guarding.</p>}
        </div>
        {!log.support && ((hit && !wide) || log.healed > 0 || log.action === "help") && (
          <Sum hit={hit && !wide ? hit : null} healed={log.healed} on={hit || log.on ? (hit && !wide ? hit.target : (log.on ?? log.actor)) : null} replay={replay} />
        )}
      </div>
      <Events events={log.events} nemesis={nemesis} />
      {end && (
        <p data-winner className={cn("px-5 py-3 text-xl font-extrabold [font-stretch:80%] [overflow-wrap:anywhere]", end.tone === "won" ? "bg-gold text-(--on-gold)" : end.tone === "stood" ? "bg-crimson text-white" : "bg-muted")}>
          {end.title}
        </p>
      )}
    </div>
  );
}
