"use client";
import gsap from "gsap";
import { ChevronDown, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import type { TurnEvent } from "@/lib/combat-engine";
import type { Hit } from "@/lib/nemesis/engine";
import { cn } from "@/lib/utils";
import { useCalm } from "../providers/motion-provider";
import { Button } from "../ui/button";
import { Working } from "./combat-log-card";
import { Softened } from "./support-log";

/** What the log of a boss fight and the log of a skirmish have in common. */
const seen = new Set<string>();
const DUEL = ["status", "tick", "drain", "lost", "time", "regrow", "unfocused", "tide", "defied", "low"];
export const ofDuel = <E extends { type: string }>(e: E | TurnEvent): e is TurnEvent => DUEL.includes(e.type);

/** Plays a post once, when it comes into view and has only just happened. The finished card is there from the start. */
export function usePlay(id: string, fresh: boolean) {
  const root = useRef<HTMLDivElement>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const calm = useCalm();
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
    reveal("[data-mend]", { opacity: 0, scale: 1.7, duration: 0.35, ease: "power4.out", stagger: 0.12 });
    if ($("[data-mend],[data-grow]").length > 0 && $("[data-flash]").length > 0) tl.fromTo($("[data-flash]"), { opacity: 0.35, background: "var(--good)" }, { opacity: 0, duration: 0.8, ease: "power2.out" }, "<");
    reveal("[data-grow]", { scaleX: 0, duration: 0.6, ease: "power2.inOut" }, "<");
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
  const replay: ReactNode = calm ? null : (
    <Button type="button" variant="ghost" size="icon-xs" onClick={play} aria-label="Replay this turn">
      <RotateCcw />
    </Button>
  );
  return { root, replay };
}

export function Life({ of, label = "HP" }: { of: { name: string; hp: number; maxHp: number }; label?: string }) {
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
export function Struck({ hit, by }: { hit: Hit; by: string }) {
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
      <Softened hit={hit} />
      <details className="group mt-2">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-sm font-semibold text-muted-foreground hover:underline [&::-webkit-details-marker]:hidden">
          <ChevronDown className="size-4 -rotate-90 transition-transform group-open:rotate-0" aria-hidden /> How that came about
        </summary>
        <Working attack={hit.attack} from={by} name={hit.target.name} className="mt-3" />
      </details>
    </li>
  );
}

/** What it did, at the side of the card: the number, and how whoever it was for is doing now. */
export function Sum({ hit, healed, on, replay }: { hit: Hit | null; healed: number; on: { name: string; hp: number; maxHp: number } | null; replay: ReactNode }) {
  return (
    <div className="flex w-full flex-col justify-between gap-3 sm:w-52">
      {hit && (
        <p className="flex items-start justify-between gap-3">
          <span className="block origin-left">
            <span data-damage className="display num block origin-left text-6xl text-crimson-ink">
              {hit.damage}
            </span>
            <span className="text-sm text-muted-foreground">damage</span>
            <Softened hit={hit} />
          </span>
          {replay}
        </p>
      )}
      {healed > 0 && (
        <p>
          <span data-mend className={cn("display num block text-good", hit ? "text-3xl" : "text-6xl")}>
            +{healed}
          </span>
          <span className="text-sm text-muted-foreground">HP restored</span>
        </p>
      )}
      {on && <Life of={on} />}
    </div>
  );
}
