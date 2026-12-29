"use client";
import gsap from "gsap";
import { ChevronDown, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import type { TurnEvent } from "@/lib/combat-engine";
import type { BossEvent, BossLog, Hit } from "@/lib/nemesis/engine";
import { bossEvent, bossHeadline, endWords, listOf, outcomeOf } from "@/lib/nemesis/words";
import { DAMAGE } from "@/lib/powers";
import { cn } from "@/lib/utils";
import { eventLine, Working } from "../combat/combat-log-card";
import { useCalm } from "../providers/motion-provider";
import { Button } from "../ui/button";
import { Steps } from "./bits";

const seen = new Set<string>();
const DUEL = ["status", "tick", "drain", "lost", "time"];
const ofDuel = (e: BossEvent): e is TurnEvent => DUEL.includes(e.type);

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

function Life({ of, label = "HP" }: { of: { name: string; hp: number; maxHp: number }; label?: string }) {
  return (
    <div>
      <p className="flex justify-between gap-3 text-sm">
        <span className="truncate font-bold">{of.name}</span>
        <span className="num whitespace-nowrap">
          {of.hp} / {of.maxHp} {label}
        </span>
      </p>
      <div className="mt-1 h-2.5 overflow-hidden bg-foreground/15">
        <div data-hp-bar className="h-full origin-left bg-crimson" style={{ width: `${(of.hp / of.maxHp) * 100}%` }} />
      </div>
    </div>
  );
}

/** One of several who were hit at once. The working is there for whoever asks. */
function Struck({ hit }: { hit: Hit }) {
  return (
    <li className="rounded-md bg-card p-4">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0 flex-1">
          <Life of={hit.target} />
        </div>
        <span data-damage className="display num text-4xl leading-none text-crimson-ink">
          {hit.damage}
        </span>
      </div>
      <details className="group mt-2">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-sm font-semibold text-muted-foreground hover:underline [&::-webkit-details-marker]:hidden">
          <ChevronDown className="size-4 -rotate-90 transition-transform group-open:rotate-0" aria-hidden /> How that came about
        </summary>
        <Working attack={hit.attack} name={hit.target.name} className="mt-3" />
      </details>
    </li>
  );
}

/** One post in a boss fight, with its working shown. Like in a duel, the finished card is there from the start, and the timeline only plays over it. */
export function BossLogCard({ id, log, fresh }: { id: string; log: BossLog; fresh: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const calm = useCalm();
  const { nemesis } = log;
  const theirs = log.side === "NEMESIS";
  const [hit] = log.hits;
  const wide = log.action === "release";

  const play = useCallback(() => {
    const el = root.current;
    if (!el) return;
    timeline.current?.progress(1).kill();
    const $ = gsap.utils.selector(el);
    const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    timeline.current = tl;
    const reveal = (selector: string, vars: gsap.TweenVars, at?: string) => void ($(selector).length > 0 && tl.from($(selector), vars, at));
    reveal("[data-headline]", { opacity: 0, x: -24, duration: 0.35 });
    reveal("[data-lead],[data-term]", { opacity: 0, y: 10, stagger: 0.12, duration: 0.3 }, "-=0.1");
    if ($("[data-damage]").length > 0) {
      reveal("[data-damage]", { opacity: 0, scale: 2.1, duration: 0.3, ease: "power4.in", stagger: 0.12 });
      tl.fromTo($("[data-flash]"), { opacity: 0.85 }, { opacity: 0, duration: 0.7, ease: "power2.out" });
      tl.fromTo(el, { x: -7 }, { x: 0, duration: 0.45, ease: "elastic.out(1.4, 0.25)" }, "<");
    }
    reveal("[data-event]", { opacity: 0, x: -12, stagger: 0.14, duration: 0.3 });
    reveal("[data-moment]", { opacity: 0, clipPath: "inset(0 100% 0 0)", stagger: 0.25, duration: 0.55 });
    reveal("[data-winner]", { opacity: 0, y: 14, duration: 0.45 });
  }, []);
  useEffect(() => {
    const el = root.current;
    if (!el || !fresh || calm || seen.has(id)) return;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        watcher.disconnect();
        seen.add(id);
        play();
      },
      { threshold: 0.35 },
    );
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [id, fresh, calm, play]);
  useEffect(() => () => void timeline.current?.kill(), []);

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
          {hit && !wide && <Working attack={hit.attack} name={hit.target.name} className="mt-4" />}
          {wide && (
            <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {log.hits.map((h) => (
                <Struck key={h.target.characterId} hit={h} />
              ))}
              {log.hits.length === 0 && <li className="text-muted-foreground">It hits nobody.</li>}
            </ul>
          )}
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
        {((hit && !wide) || log.healed > 0 || log.action === "help") && (
          <div className="flex w-full flex-col justify-between gap-3 sm:w-52">
            {hit && !wide && (
              <p className="flex items-start justify-between gap-3">
                <span className="block origin-left">
                  <span data-damage className="display num block origin-left text-6xl text-crimson-ink">
                    {hit.damage}
                  </span>
                  <span className="text-sm text-muted-foreground">damage</span>
                </span>
                {!calm && (
                  <Button type="button" variant="ghost" size="icon-xs" onClick={play} aria-label="Replay this turn">
                    <RotateCcw />
                  </Button>
                )}
              </p>
            )}
            {log.healed > 0 && (
              <p>
                <span className={cn("display num block text-good", hit ? "text-3xl" : "text-6xl")}>+{log.healed}</span>
                <span className="text-sm text-muted-foreground">HP restored</span>
              </p>
            )}
            {(hit || log.on) && <Life of={hit && !wide ? hit.target : (log.on ?? log.actor)} />}
          </div>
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
