"use client";
import gsap from "gsap";
import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import type { CombatLog } from "@/lib/combat-engine";
import { cn } from "@/lib/utils";
import { useCalm } from "../providers/motion-provider";
import { Button } from "../ui/button";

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
    }
    if (log.damage > 0) {
      reveal("[data-damage]", { opacity: 0, scale: 2.1, duration: 0.3, ease: "power4.in" });
      tl.fromTo($("[data-flash]"), { opacity: 0.85 }, { opacity: 0, duration: 0.7, ease: "power2.out" });
      tl.fromTo(el, { x: -7 }, { x: 0, duration: 0.45, ease: "elastic.out(1.4, 0.25)" }, "<");
    }
    reveal("[data-hp-bar]", { scaleX: (target.hpBefore || 1) / Math.max(1, target.hp), duration: 0.6, ease: "power2.inOut" }, "<");
    count("[data-hp]", target.hp, "<");
    if (log.winnerId) reveal("[data-winner]", { opacity: 0, y: 14, duration: 0.45 });
  }, [attack, log.damage, log.winnerId, target.hp, target.hpBefore]);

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

  const after = log.healed > 0 ? actor : target;
  return (
    <div ref={root} className="relative overflow-hidden rounded-md border-l-[6px] border-crimson bg-well">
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
          </p>

          {attack && (
            <div className="mt-4 space-y-3">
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
              <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
                <Term value={attack.guard} label={attack.defending ? `${target.name}'s guard, doubled` : `${target.name}'s guard`} />
                {attack.opening > 0 && <Term sign="−" value={attack.opening} label="Opening" />}
                {attack.opening > 0 && <Term sign="=" value={attack.guard - attack.opening} label="Blocked" />}
              </div>
            </div>
          )}
        </div>

        <div className="flex w-full flex-col justify-between gap-3 sm:w-52">
          {log.damage > 0 && (
            <p className="flex items-start justify-between gap-3">
              <span className="block origin-left">
                <span data-damage className="display num block origin-left text-6xl text-crimson-ink">
                  {log.damage}
                </span>
                <span className="text-sm text-muted-foreground">damage{attack && attack.attack - (attack.guard - attack.opening) < 1 ? ", the least a hit can do" : ""}</span>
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
              <span className="display num block text-6xl text-good">+{log.healed}</span>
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
      {log.winnerName && (
        <p data-winner className="relative bg-gold px-5 py-3 text-xl font-extrabold text-[#0b1437] [font-stretch:80%]">
          {log.winnerName} wins the fight
        </p>
      )}
    </div>
  );
}

function headline(log: CombatLog): string {
  const { actor, target, move } = log;
  switch (log.action) {
    case "strike":
      return `${actor.name} strikes ${target.name}`;
    case "ability":
      return `${actor.name} uses ${move} on ${target.name}`;
    case "defend":
      return `${actor.name} takes a guard`;
    case "item":
      return `${actor.name} uses a ${move}`;
    case "yield":
      return `${actor.name} yields to ${target.name}`;
  }
}
