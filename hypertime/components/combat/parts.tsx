"use client";
import { useEffect, useState, type ReactNode } from "react";
import type { Haven, Watch } from "@/lib/mending";
import { isGood, statusName, staysOn, type Status } from "@/lib/powers";
import { cn } from "@/lib/utils";
import { Portrait } from "../avatar";
import { useCard } from "../cards/cards-context";
import { BigCard } from "../cards/post-card";

/** Small things every fight with more than two people shows. */

/** How long is left, in the reader's own time. */
export function TimeLeft({ until, className }: { until: string; className?: string }) {
  const end = new Date(until).getTime();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const minutes = Math.max(0, Math.round((end - now) / 60_000));
  const text = minutes === 0 ? "Time is up" : minutes < 60 ? `${minutes} min left` : minutes < 48 * 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min left` : `${Math.floor(minutes / 1440)} days left`;
  return (
    <time dateTime={until} className={cn("num", minutes < 180 && "font-bold text-crimson-ink", className)} suppressHydrationWarning>
      {text}
    </time>
  );
}

/** Their portrait. Pressing it opens the whole card. */
export function Face({ id, portraitUrl, name, className, sizes = "200px" }: { id: string; portraitUrl: string | null; name: string; className?: string; sizes?: string }) {
  const { view, live } = useCard(id);
  const picture = <Portrait src={portraitUrl} name={name} className="w-full" sizes={sizes} />;
  return <span className={cn("block shrink-0 [&>button]:block [&>button]:w-full", className)}>{view ? <BigCard view={view} live={live}>{picture}</BigCard> : picture}</span>;
}

const TONES = { good: "bg-good/30 text-foreground", shield: "bg-[#1260c4] text-white", bad: "bg-crimson text-white", gold: "bg-[#ffc629] text-[#0b1437]" };
export const Chip = ({ children, tone, title }: { children: ReactNode; tone?: keyof typeof TONES; title?: string }) => (
  <span title={title} className={cn("inline-flex min-h-5.5 items-center rounded-sm px-1.5 text-xs font-bold", tone ? TONES[tone] : "bg-foreground/15")}>
    {children}
  </span>
);
export const Statuses = ({ of }: { of: { statuses: Status[]; defending: boolean } }) => (
  <>
    {of.defending && <Chip>Guarding</Chip>}
    {of.statuses.map((s) => (
      <Chip key={s.key} tone={s.key === "shielded" ? "shield" : isGood(s.key) ? "good" : "bad"} title={staysOn(s) ? "Until they use it" : `${s.turns} more ${s.turns === 1 ? "turn" : "turns"}`}>
        {statusName(s)}
      </Chip>
    ))}
  </>
);

/** HP or energy as a thin line. A shield lies over the HP, in blue. */
export const Thin = ({ label, value, max, shield, className }: { label: string; value: number; max: number; shield?: { hp: number; full: number } | null; className: string }) => (
  <div className="mt-1.5">
    <p className="flex justify-between text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="num font-bold">
        {shield && <span className="text-shield">{shield.hp} shield + </span>}
        {value} / {max}
      </span>
    </p>
    {shield && (
      <div className="mt-0.5 h-1 overflow-hidden bg-shield/20" aria-hidden>
        <div className="h-full origin-left bg-shield transition-transform duration-500" style={{ transform: `scaleX(${shield.hp / Math.max(1, shield.full)})` }} />
      </div>
    )}
    <div className="mt-0.5 h-1.5 overflow-hidden bg-foreground/15">
      <div className={cn("h-full origin-left transition-transform duration-500", className)} style={{ transform: `scaleX(${value / max})` }} />
    </div>
  </div>
);
export const shieldOf = (f: { statuses: Status[] }) => {
  const s = f.statuses.find((s) => s.key === "shielded");
  return s ? { hp: s.hp ?? 0, full: s.full ?? s.hp ?? 0 } : null;
};

export type Standing = { characterId: string; name: string; hp: number; maxHp: number; energy: number; maxEnergy: number; defending: boolean; statuses: Status[]; state: "IN" | "DOWN" | "OUT"; covering: string | null; watch?: Watch | null };
/** How one person in a fight is doing: HP, shield, energy, what is on them, and who stands in front of them. */
export function Vital({ of, all }: { of: Standing; all: Standing[] }) {
  const name = (id: string | null | undefined) => all.find((x) => x.characterId === id)?.name;
  const covering = name(of.covering);
  const near = all.filter((x) => x.state === "IN" && x !== of);
  const cover = near.find((x) => x.covering === of.characterId)?.name;
  const watched = near.find((x) => x.watch?.on === of.characterId)?.name;
  const watching = name(of.watch?.on);
  if (of.state === "OUT") return null;
  return (
    <>
      <Thin label="HP" value={of.hp} max={of.maxHp} shield={shieldOf(of)} className={of.hp / of.maxHp < 0.25 ? "bg-crimson" : "bg-good"} />
      <Thin label="Energy" value={of.energy} max={of.maxEnergy} className="bg-link" />
      {(of.statuses.length > 0 || of.defending || covering || cover || watched || watching) && (
        <p className="mt-1.5 flex flex-wrap gap-1">
          {covering && <Chip tone="good">Covering {covering}</Chip>}
          {cover && <Chip tone="good">Covered by {cover}</Chip>}
          {watching && <Chip tone="good">Watching over {watching}</Chip>}
          {watched && <Chip tone="good">{watched} watches over them</Chip>}
          <Statuses of={of} />
        </p>
      )}
    </>
  );
}

/** A safe place somebody keeps open for their side. */
export const HavenSign = ({ haven, className }: { haven: Haven; className?: string }) => (
  <p className={cn("flex flex-wrap items-baseline gap-x-3 gap-y-0.5 rounded-md border-l-4 border-good bg-good/12 px-3.5 py-2", className)} data-testid="haven">
    <span className="font-bold [overflow-wrap:anywhere]">{haven.name}</span>
    <span className="text-sm">
      {haven.turns === 1 ? "1 round" : `${haven.turns} rounds`} left, <span className="num font-bold text-good">+{haven.heal} HP</span> for everybody here when a round begins. Kept open by {haven.by}.
    </span>
  </p>
);
