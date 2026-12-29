import { Check, Star } from "lucide-react";
import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { ATTRIBUTES } from "@/lib/attributes";
import { effectLine, type Arena } from "@/lib/nemesis/arena";
import { GOAL_SIZES, shiftLine, spotLine, TIERS, wayLine, WAYS, whenLine, type OpenFile, type ThreatFile, type TierKey } from "@/lib/nemesis/file";
import { READINGS, threat, type ReadingKey } from "@/lib/nemesis/words";
import { cn } from "@/lib/utils";
import { BLUR } from "../avatar";

/** Pieces every page about a Nemesis shares. */
export function ThreatTag({ tier, className }: { tier: TierKey; className?: string }) {
  return <span className={cn("inline-flex h-6 w-fit items-center rounded-sm px-2 text-[0.8125rem] font-extrabold whitespace-nowrap", tier === "BOSS" ? "bg-crimson text-white" : "bg-[#ffc629] text-[#0b1437]", className)}>{threat(tier)}</span>;
}
export const NemesisTag = ({ className }: { className?: string }) => <span className={cn("inline-flex h-6 w-fit items-center rounded-sm bg-[#12060d] px-2 text-[0.8125rem] font-extrabold whitespace-nowrap text-[#ffc629] ring-1 ring-crimson ring-inset", className)}>Nemesis</span>;

/** Their picture, cut along the diagonal, behind whatever is written about them. */
export function Cover({ name, portraitUrl, raging, art, className, children }: { name: string; portraitUrl: string | null; raging?: boolean; /** How much of the width the picture gets. */ art?: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("nm-cover dark", className)} data-raging={raging || undefined}>
      {portraitUrl && (
        <div className="nm-art" style={art ? ({ "--nm-art": art } as CSSProperties) : undefined} aria-hidden>
          <div>
            <Image src={portraitUrl} alt="" fill sizes="(min-width: 640px) 440px, 60vw" placeholder="blur" blurDataURL={BLUR} />
          </div>
        </div>
      )}
      <span className="sr-only">{name}</span>
      {children}
    </div>
  );
}

/** What is left of them. A notch marks where the next phases begin. */
export function HealthBar({ hp, maxHp, notches = [], label, className }: { hp: number; maxHp: number; notches?: number[]; label: string; className?: string }) {
  const at = Math.max(0, Math.min(1, hp / maxHp));
  return (
    <div className={cn("nm-bar", className)} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={maxHp} aria-valuenow={hp}>
      <i data-ghost style={{ "--at": at } as CSSProperties} />
      <i data-now style={{ "--at": at } as CSSProperties} />
      {notches.map((n) => (
        <b key={n} style={{ "--at": `${n}%` } as CSSProperties} aria-hidden />
      ))}
    </div>
  );
}
/** Where on the bar the phases begin that begin with their HP. */
export const notchesOf = (file: Pick<OpenFile, "phases">, after = 0) => file.phases.flatMap((p, i) => (i > after && p.when?.on === "hp" ? [p.when.at] : []));

/** Steps towards something, as blocks that fill up. */
export function Steps({ done, need, className }: { done: number; need: number; className?: string }) {
  return (
    <span className={cn("flex h-2.5 gap-[3px]", className)} aria-hidden>
      {Array.from({ length: need }, (_, i) => (
        <span key={i} className={cn("min-w-0 flex-1 rounded-[1px]", i < done ? "bg-gold" : "bg-foreground/15")} />
      ))}
    </span>
  );
}

export function ReadingNote({ value, className }: { value: ReadingKey; className?: string }) {
  const order = ["hopeless", "long", "even", "good", "easy"] as const;
  return (
    <div className={cn("flex items-center gap-4", className)} data-testid="reading">
      <span className="flex gap-1" aria-hidden>
        {order.map((k) => (
          <span key={k} className={cn("h-8 w-2 rounded-[1px]", k === value ? (value === "hopeless" || value === "easy" ? "bg-crimson" : "bg-gold") : "bg-foreground/15")} />
        ))}
      </span>
      <p className="min-w-0">
        <span className="block font-bold">{READINGS[value].label}</span>
        <span className="block text-sm text-muted-foreground">{READINGS[value].about}</span>
      </p>
    </div>
  );
}

export function ArenaNote({ arena, className }: { arena: Pick<Arena, "name" | "about"> & Partial<Pick<Arena, "effects">>; className?: string }) {
  return (
    <div className={className}>
      <p className="font-bold">{arena.name}</p>
      <p className="text-muted-foreground">{arena.about}</p>
      {arena.effects && arena.effects.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 font-semibold">
          {arena.effects.map((e, i) => (
            <li key={i}>{effectLine(e)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h3 className="mb-2 text-xl">{title}</h3>
    {children}
  </section>
);

/** A threat file, for everybody who may read it. The whole file shows its secrets, the open one has none to show. */
export function FileView({ file, arena, className }: { file: OpenFile | ThreatFile; arena: (Pick<Arena, "name" | "about"> & Partial<Pick<Arena, "effects">>) | null; className?: string }) {
  const big = [file.telegraph && `${file.telegraph} hits everybody at once. It is announced a turn ahead, so there is time to break it.`, file.legendary.length > 0 && `${file.legendary.join(" and ")} can come between your turns.`, file.rage !== null && `From round ${file.rage} they are past their breaking point. They hit half as hard again, and their guard is halved.`].filter(Boolean) as string[];
  return (
    <div className={cn("space-y-7", className)} data-testid="threat-file">
      {file.intro && <blockquote className="border-l-4 border-crimson pl-4 font-(family-name:--font-prose) text-lg leading-relaxed whitespace-pre-line italic [overflow-wrap:anywhere]">{file.intro}</blockquote>}
      <div className="grid grid-cols-1 gap-x-10 gap-y-7 md:grid-cols-2">
        <Part title="How to stop them">
          <ul className="space-y-2.5">
            <li>
              <span className="font-bold">Bring them down</span>
              <span className="block text-muted-foreground">Take the last of their HP. That always works.</span>
            </li>
            {file.ways.map((w) => (
              <li key={w.how}>
                <span className="font-bold">{WAYS[w.how].label}</span>
                <span className="block text-muted-foreground">{w.how === "riddle" ? <span className="text-foreground italic">{w.question}</span> : `${wayLine(w)}.`}</span>
                {w.how === "goals" && (
                  <ul className="mt-1.5 space-y-1">
                    {file.goals.map((g) => (
                      <li key={g.name} className="flex flex-wrap items-baseline gap-x-2 [overflow-wrap:anywhere]">
                        <span className="font-semibold">{g.name}</span>
                        <span className="text-sm text-muted-foreground">
                          {GOAL_SIZES[g.size]}, faster with {ATTRIBUTES[g.attribute].label}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {w.how === "riddle" && "answer" in w && (
                  <span className="mt-1 block text-sm">
                    <span className="font-bold">Answer:</span> {w.answer.split("\n").filter(Boolean).join(", or ")}
                    {w.clues.length > 0 && <span className="block">{`Clues: ${w.clues.join(" ")}`}</span>}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Part>
        <Part title="Weak points">
          {file.weakPoints.length === 0 ? (
            <p className="text-muted-foreground">None of their own. The weaknesses on their sheet still count.</p>
          ) : (
            <ul className="space-y-2.5">
              {file.weakPoints.map((w) => (
                <li key={w.name}>
                  <span className="font-bold [overflow-wrap:anywhere]">{w.name}</span>
                  <span className="block text-muted-foreground">
                    {spotLine(w)}.{w.phase > 1 && ` Only from phase ${w.phase} on.`}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {file.goals.length > 0 && !file.ways.some((w) => w.how === "goals") && (
            <p className="mt-3">
              <span className="font-bold">Also in reach:</span> <span className="text-muted-foreground">{file.goals.map((g) => g.name).join(", ")}. Each one leaves them exposed.</span>
            </p>
          )}
        </Part>
        <Part title={file.phases.length === 1 ? "One phase" : `${file.phases.length} phases`}>
          <ol className="space-y-3">
            {file.phases.map((p, i) => (
              <li key={i} className="flex gap-3">
                <span className="display num w-6 shrink-0 text-3xl text-crimson-ink">{i + 1}</span>
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="block font-bold">{p.name}</span>
                  <span className="block text-muted-foreground">{[whenLine(p.when), p.shift && shiftLine(p.shift), p.moves && `Attacks with ${p.moves.join(", ")}`].filter(Boolean).join(". ")}.</span>
                  {p.words && <span className="mt-0.5 block font-(family-name:--font-prose) italic">{p.words}</span>}
                </span>
              </li>
            ))}
          </ol>
        </Part>
        <Part title="What to watch for">
          {big.length === 0 ? (
            <p className="text-muted-foreground">Nothing is announced and nothing comes between your turns.</p>
          ) : (
            <ul className="space-y-2">
              {big.map((line) => (
                <li key={line} className="text-muted-foreground [overflow-wrap:anywhere]">
                  {line}
                </li>
              ))}
            </ul>
          )}
          {arena && <ArenaNote arena={arena} className="mt-4 border-t pt-3" />}
        </Part>
      </div>
      {"defeat" in file && file.defeat && (
        <p className="text-muted-foreground">
          <span className="font-bold text-foreground">Last words, if they are beaten:</span> <span className="font-(family-name:--font-prose) italic">{file.defeat}</span>
        </p>
      )}
    </div>
  );
}

/** How a file holds up against the limits. */
export function Checks({ checks, className }: { checks: { key: string; label: string; value: string; ok: boolean }[]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-1 gap-x-8 gap-y-1.5", className)} data-testid="checks">
      {checks.map((c) => (
        <div key={c.key} className="flex items-baseline justify-between gap-4 border-b py-1.5" data-ok={c.ok}>
          <dt className="flex items-center gap-2">
            {c.ok ? <Check className="size-4 shrink-0 text-good" aria-label="Fine" /> : <span className="grid size-4 shrink-0 place-items-center rounded-full bg-crimson text-xs font-extrabold text-white" aria-label="Not yet">!</span>}
            {c.label}
          </dt>
          <dd className={cn("num text-right font-bold", !c.ok && "text-crimson-ink")}>{c.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export const Best = ({ className }: { className?: string }) => (
  <span className={cn("inline-flex items-center gap-1 font-bold text-gold-ink", className)}>
    <Star className="size-4 fill-current" aria-hidden /> Did the most
  </span>
);
export const heroesOf = (tier: TierKey) => `2 to ${TIERS[tier].heroes}`;
