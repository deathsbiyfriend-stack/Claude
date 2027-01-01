"use client";
import gsap from "gsap";
import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import type { CombatLog, TurnEvent } from "@/lib/combat-engine";
import { DAMAGE, STATUS } from "@/lib/powers";
import type { Spent } from "@/lib/scale/deeds";
import type { AttackLog, Change } from "@/lib/stats";
import { mendingEvent, supportHeadline } from "@/lib/support-words";
import { cn } from "@/lib/utils";
import { useCalm } from "../providers/motion-provider";
import { Button } from "../ui/button";
import { GapStrip } from "../scale/gap-strip";
import { scaleEvent, spentLine } from "@/lib/scale/words";
import { Softened, SupportWorking } from "./support-log";

const seen = new Set<string>();

function Term({ value, label, sign, className }: { value: ReactNode; label: string; sign?: string; className?: string }) {
  return (
    <span data-term className={cn("flex items-baseline gap-2.5", className)}>
      {sign && <span className="text-xl text-muted-foreground">{sign}</span>}
      <span>
        <span className="num block text-2xl leading-none font-extrabold">{value}</span>
        <span className="block text-sm text-muted-foreground">{label}</span>
      </span>
    </span>
  );
}

const GOOD_FOR_THEM: Change["kind"][] = ["resisted", "immune", "weakened", "calm", "wide"];

/** Something about the two of them that changed the hit. Green when it saved the one who was hit, red when it cost them. */
function Twist({ change: c }: { change: Change }) {
  return (
    <span data-term data-twist={c.kind} className="flex items-baseline gap-2.5">
      {c.by !== null && <span className="text-xl text-muted-foreground">×</span>}
      <span>
        {c.by !== null && <span className={cn("num block text-2xl leading-none font-extrabold", GOOD_FOR_THEM.includes(c.kind) ? "text-good" : "text-crimson-ink")}>{Number(c.by.toFixed(2))}</span>}
        <span className={cn("block text-sm", c.kind === "suppressed" ? "font-extrabold text-gold-ink uppercase" : "text-muted-foreground")}>{c.label}</span>
      </span>
    </span>
  );
}

/** How a hit was worked out, from what the attacker brings to what gets past the guard. */
export function Working({ attack, from, name, className }: { attack: AttackLog; from: string; name: string; className?: string }) {
  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <span data-lead>
          <span data-lead-value className="num block text-2xl leading-none font-extrabold">
            {attack.attributeValue}
          </span>
          <span className="block text-sm text-muted-foreground">{attack.attributeLabel}</span>
        </span>
        <Term sign="+" value={attack.attackBonus} label="Rank" />
        {attack.power > 0 && <Term sign="+" value={attack.power} label="Ability power" />}
        {attack.speedEdge > 0 && <Term sign="+" value={attack.speedEdge} label="Speed edge" />}
        <Term sign="=" value={attack.attack} label="Attack" />
      </div>
      {attack.changes && attack.changes.length > 0 && (
        <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
          {attack.changes.map((c) => (
            <Twist key={c.label} change={c} />
          ))}
          {attack.force !== attack.attack && <Term sign="=" value={attack.force} label="Lands with" />}
        </div>
      )}
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <Term value={attack.guard} label={`${name}'s guard${attack.guardedBy === "intelligence" ? ", from Intelligence" : ""}${attack.defending ? ", doubled" : ""}`} />
        {attack.opening > 0 && <Term sign="−" value={attack.opening} label="Opening" />}
        {attack.opening > 0 && <Term sign="=" value={attack.guard - attack.opening} label="Blocked" />}
        {(attack.plan ?? 0) > 0 && <Term sign="+" value={attack.plan} label="Their plan" />}
      </div>
      {attack.gap && <GapStrip gap={attack.gap} from={from} to={name} />}
    </div>
  );
}

export function eventLine(e: TurnEvent): string {
  switch (e.type) {
    case "status":
      return e.shrugged ? `${e.who} only just lost a turn, so nothing more happens.` : `${e.who} is ${STATUS[e.status].label.toLowerCase()}. ${STATUS[e.status].does}`;
    case "tick":
      if (e.shielded && e.damage === 0) return `${STATUS[e.status].label} takes ${e.shielded} off ${e.who}’s shield.`;
      return `${STATUS[e.status].label} takes ${e.damage} HP from ${e.who}${e.shielded ? `, and ${e.shielded} off their shield` : ""}.`;
    case "regrow":
    case "unfocused":
      return mendingEvent(e);
    case "drain":
      return `${e.who} burns through ${e.energy} energy.`;
    case "lost":
      return `${e.who} is ${STATUS[e.status].label.toLowerCase()} and loses a turn.`;
    case "time":
      return "The fight has gone on long enough. Whoever has more of their HP left takes it.";
    case "tide":
    case "defied":
    case "low":
      return scaleEvent(e);
  }
}

/**
 * One turn, with its working shown. The finished card is what the server renders. The timeline
 * only plays over the top: attacker's number, count up, formula, then the hit in crimson.
 */
export function CombatLogCard({ id, log, fresh }: { id: string; log: CombatLog; fresh: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const calm = useCalm();
  const { attack, target, actor } = log;

  const play = useCallback(() => {
    const el = root.current;
    if (!el) return;
    timeline.current?.progress(1).kill();
    const $ = gsap.utils.selector(el);
    const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    timeline.current = tl;

    // A turn without a hit has fewer parts, so animate only the ones on this card.
    const reveal = (selector: string, vars: gsap.TweenVars, at?: string) => void ($(selector).length > 0 && tl.from($(selector), vars, at));

    reveal("[data-headline]", { opacity: 0, x: -24, duration: 0.35 });
    const count = (selector: string, to: number, at?: string) => {
      const node = $(selector)[0];
      if (!node) return;
      const n = { v: 0 };
      tl.to(n, { v: to, duration: 0.6, ease: "power2.out", onUpdate: () => (node.textContent = String(Math.round(n.v))), onComplete: () => (node.textContent = String(to)) }, at);
    };
    if (attack) {
      reveal("[data-lead]", { opacity: 0, duration: 0.25 });
      count("[data-lead-value]", attack.attributeValue, "<");
      reveal("[data-term]", { opacity: 0, y: 10, stagger: 0.16, duration: 0.3 }, "-=0.1");
      // A weakness flashes red over the card, and gear being switched off flashes amber.
      for (const [kinds, color] of [["[data-twist=weak],[data-twist=frozen],[data-twist=broke]", "var(--crimson)"], ["[data-twist=suppressed]", "var(--gold)"]] as const) if ($(kinds).length > 0) tl.fromTo($("[data-twist-flash]"), { opacity: 0.5, background: color }, { opacity: 0, duration: 0.45, ease: "power2.out", immediateRender: false });
    }
    if (log.damage > 0) {
      reveal("[data-damage]", { opacity: 0, scale: 2.1, duration: 0.3, ease: "power4.in" });
      tl.fromTo($("[data-flash]"), { opacity: 0.85 }, { opacity: 0, duration: 0.7, ease: "power2.out" });
      tl.fromTo(el, { x: -7 }, { x: 0, duration: 0.45, ease: "elastic.out(1.4, 0.25)" }, "<");
    }
    reveal("[data-mend]", { opacity: 0, scale: 1.7, duration: 0.35, ease: "power4.out", stagger: 0.12 });
    if ($("[data-mend],[data-grow]").length > 0) tl.fromTo($("[data-flash]"), { opacity: 0.35, background: "var(--good)" }, { opacity: 0, duration: 0.8, ease: "power2.out" }, "<");
    reveal("[data-grow]", { scaleX: 0, duration: 0.6, ease: "power2.inOut" }, "<");
    reveal("[data-hp-bar]", { scaleX: (target.hpBefore || 1) / Math.max(1, target.hp), duration: 0.6, ease: "power2.inOut" }, "<");
    count("[data-hp]", target.hp, "<");
    reveal("[data-event]", { opacity: 0, x: -12, stagger: 0.18, duration: 0.3 });
    if ($("[data-winner]").length > 0) reveal("[data-winner]", { opacity: 0, y: 14, duration: 0.45 });
  }, [attack, log.damage, target.hp, target.hpBefore]);

  // Plays by itself once, and only for a turn that has just happened.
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
      { threshold: 0.5 },
    );
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [id, fresh, calm, play]);
  useEffect(() => () => void timeline.current?.kill(), []);

  const after = log.healed > 0 && !attack ? actor : target;
  return (
    <div ref={root} className="relative overflow-hidden rounded-md border-l-[6px] border-crimson bg-well">
      <div data-twist-flash className="pointer-events-none absolute inset-0 opacity-0" aria-hidden />
      <div data-flash className="pointer-events-none absolute inset-0 bg-crimson opacity-0" aria-hidden />
      <div className="relative flex flex-wrap items-stretch gap-x-8 gap-y-5 p-5">
        <div className="min-w-0 flex-1 basis-72">
          <p data-headline className="text-xl leading-tight font-bold [font-stretch:84%]">
            {headline(log)}
          </p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Round {log.round}
            {log.energySpent > 0 && `, ${log.energySpent} energy spent`}
            {log.energyRestored > 0 && `, ${log.energyRestored} energy restored`}
            {attack?.type && `, ${DAMAGE[attack.type].label.toLowerCase()} damage`}
          </p>
          {log.spent && <SpentNote spent={log.spent} />}
          {log.action === "prepare" && <Prepared />}

          {attack && <Working attack={attack} from={actor.name} name={target.name} className="mt-4" />}
          {log.support && <SupportWorking s={log.support} className="mt-4" />}
          {log.events && log.events.length > 0 && (
            <ul className="mt-4 space-y-1 border-t pt-3 font-semibold">
              {log.events.map((e, i) => (
                <li key={i} data-event>
                  {eventLine(e)}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={cn("flex w-full flex-col justify-between gap-3 sm:w-52", log.support && "hidden")}>
          {(log.damage > 0 || attack) && (
            <p className="flex items-start justify-between gap-3">
              <span className="block origin-left">
                <span data-damage className="display num block origin-left text-6xl text-crimson-ink">
                  {log.damage}
                </span>
                <span className="text-sm text-muted-foreground">damage{attack && log.damage === 1 && !attack.gap && (attack.force ?? attack.attack) - (attack.guard - attack.opening) < 1 ? ", the least a hit can do" : ""}</span>
                <Softened hit={log} />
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
              <span className={cn("display num block text-good", log.damage > 0 ? "text-3xl" : "text-6xl")}>+{log.healed}</span>
              <span className="text-sm text-muted-foreground">HP restored</span>
            </p>
          )}
          {(log.damage > 0 || log.healed > 0) && (
            <div>
              <p className="flex justify-between gap-3 text-sm">
                <span className="truncate font-bold">{after.name}</span>
                <span className="num whitespace-nowrap">
                  <span data-hp>{after.hp}</span> / {after.maxHp} HP
                </span>
              </p>
              <div className="mt-1 h-2.5 overflow-hidden bg-foreground/15">
                <div data-hp-bar className="h-full origin-left bg-crimson" style={{ width: `${(after.hp / after.maxHp) * 100}%` }} />
              </div>
            </div>
          )}
        </div>
      </div>
      {(log.winnerName || log.events?.some((e) => e.type === "time")) && (
        <p data-winner className="relative bg-gold px-5 py-3 text-xl font-extrabold text-[#0b1437] [font-stretch:80%]">
          {log.winnerName ? `${log.winnerName} wins the fight` : "The fight ends in a draw"}
        </p>
      )}
    </div>
  );
}

/** What they spent of their leverage on this move. */
export function SpentNote({ spent }: { spent: Spent }) {
  return (
    <p data-event className="mt-1.5 flex items-center gap-2 font-bold text-gold-ink">
      <span className="sc-pip" data-on aria-hidden />
      {spentLine(spent)}
    </p>
  );
}
export const Prepared = () => <p className="mt-3 text-muted-foreground">Their next attack counts in full, whoever it is for, with half of their Intelligence on top. Until then they are guarding.</p>;

function headline(log: CombatLog): string {
  const { actor, target, move } = log;
  switch (log.action) {
    case "strike":
      return `${actor.name} strikes ${target.name}`;
    case "ability":
      return log.support ? supportHeadline(actor.name, move, log.support) : `${actor.name} uses ${move} on ${target.name}`;
    case "defend":
      return `${actor.name} takes a guard`;
    case "prepare":
      return `${actor.name} prepares`;
    case "item":
      return `${actor.name} uses a ${move}`;
    case "yield":
      return `${actor.name} yields to ${target.name}`;
  }
}
