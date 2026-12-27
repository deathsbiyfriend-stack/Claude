"use client";
import { Check, Lock, Pipette, Trophy } from "lucide-react";
import { useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { isFree, piecesOf, type Part, type Piece } from "@/lib/cards/catalog";
import { tierName } from "@/lib/boosters/perks";
import type { Design } from "@/lib/cards/design";
import type { CardView } from "@/lib/cards/view";
import { cn } from "@/lib/utils";
import { Coin } from "../../coins";
import { useRanks } from "../../ranks-context";
import { Switch } from "../../ui/switch";
import { PieceSample } from "../sample";

export function Section({ title, about, children, action }: { title: string; about?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-lg font-bold">{title}</legend>
      {(about || action) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {about && <p className="text-muted-foreground">{about}</p>}
          {action}
        </div>
      )}
      {children}
    </fieldset>
  );
}

/** Pick one of a few short words. */
export function Pills<T extends string>({ label, options, value, onChange, hidden, tight }: { label: string; options: Record<T, string>; value: T; onChange: (value: T) => void; /** The section around it says what it is. */ hidden?: boolean; /** All on one row, sharing the width. */ tight?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className="min-w-0">
      {!hidden && <p className="mb-1.5 font-bold">{label}</p>}
      <div className={cn("flex gap-1.5", !tight && "flex-wrap")}>
        {(Object.entries(options) as [T, string][]).map(([key, name]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={value === key}
            onClick={() => onChange(key)}
            className={cn("min-h-10 rounded-md border-2 border-input bg-card px-3.5 font-semibold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 aria-checked:border-gold aria-checked:bg-accent", tight && "flex-1 px-1 text-sm")}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Tile({ checked, onSelect, label, note, children }: { checked: boolean; onSelect: () => void; label: string; note?: ReactNode; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onSelect}
      className="flex min-w-0 flex-col justify-between gap-2 rounded-md border-2 border-input bg-card p-2 text-start outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 aria-checked:border-gold aria-checked:bg-accent"
    >
      {children}
      <span className="flex w-full items-center justify-between gap-2 px-0.5 leading-tight font-bold">
        <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
        {note}
      </span>
    </button>
  );
}

/** Everything of one kind, owned or not. Any of it can be tried on. */
export function PieceGrid({ part, view, design, owned, prices, topTier = 3, onPick }: { part: Part; view: CardView; design: Design; owned: ReadonlySet<string>; prices: Record<string, number>; /** The highest tier of booster on offer. */ topTier?: number; onPick: (key: string) => void }) {
  const ranks = useRanks();
  const chosen = piecesOf(part).find((p) => p.key === design[part]);
  const shown = piecesOf(part).filter((p) => (p.price === undefined && (p.booster ?? 0) <= topTier) || owned.has(p.sku) || p.sku in prices || p.key === design[part]);
  return (
    <>
      <div role="radiogroup" aria-label={part} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {shown.map((p) => (
          <Tile key={p.key} checked={p.key === design[part]} onSelect={() => onPick(p.key)} label={p.name} note={<Terms piece={p} owned={owned.has(p.sku) || (p.rank !== undefined && view.rank.order >= p.rank)} price={prices[p.sku]} rank={ranks.find((r) => r.order === p.rank)?.rankName} />}>
            <PieceSample part={part} piece={p.key} view={view} design={design} on={p.key === design[part]} />
          </Tile>
        ))}
      </div>
      {chosen && <p className="mt-2 text-muted-foreground">{chosen.about}</p>}
    </>
  );
}

function Terms({ piece, owned, price, rank }: { piece: Piece; owned: boolean; price?: number; rank?: string }) {
  if (isFree(piece)) return null;
  if (piece.booster)
    return (
      <span className={cn("flex shrink-0 items-center gap-1 text-sm font-semibold", !owned && "text-muted-foreground")}>
        {owned ? <Check className="size-3.5 text-good" aria-label="On loan to you:" /> : <Lock className="size-3.5" aria-label="For boosters:" />} {tierName(piece.booster)}
      </span>
    );
  if (owned) return <Check className="size-4 shrink-0 text-good" aria-label="Yours" />;
  if (piece.trophy) return <Trophy className="size-4 shrink-0 text-muted-foreground" aria-label="A trophy, given by staff" />;
  if (piece.rank !== undefined)
    return (
      <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-muted-foreground">
        <Lock className="size-3.5" aria-hidden /> {rank ?? `Rank ${piece.rank}`}
      </span>
    );
  return (
    <span className="flex shrink-0 items-center gap-1 text-sm">
      <Coin className="size-4" />
      <span className="num">{price ?? piece.price}</span>
    </span>
  );
}

/** What somebody typed as a colour, as #rrggbb. Three letters or a missing # are fine. */
export function readHex(text: string): string | null {
  const raw = text.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{6}$/.test(raw)) return `#${raw}`;
  return /^[0-9a-f]{3}$/.test(raw) ? `#${[...raw].map((c) => c + c).join("")}` : null;
}

type Dropper = new () => { open: () => Promise<{ sRGBHex: string }> };
const dropper = () => (window as unknown as { EyeDropper?: Dropper }).EyeDropper;
const never = () => () => {};

/** A colour as a code to type or paste, a box to pick from, and a dropper where the browser has one. */
export function HexField({ id, label, hint, value, onChange }: { id: string; label: string; hint: string; value: string; onChange: (hex: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const canDrop = useSyncExternalStore(never, () => Boolean(dropper()), () => false);
  const wrong = draft !== null && readHex(draft) === null;
  return (
    <div>
      <label htmlFor={id} className="font-bold">
        {label}
      </label>
      <p id={`${id}-note`} className="mb-1.5 text-sm text-muted-foreground">
        {wrong ? "Six letters and numbers, such as #1a2b3c." : hint}
      </p>
      <div className={cn("flex h-11 items-center overflow-hidden rounded-md border-2 border-input bg-card focus-within:ring-3 focus-within:ring-ring/60", wrong && "border-destructive")}>
        <label className="relative h-full w-12 shrink-0 cursor-pointer" style={{ background: value }}>
          <input type="color" aria-label={`Pick: ${label}`} value={value} onChange={(e) => (setDraft(null), onChange(e.target.value.toLowerCase()))} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
        </label>
        <input
          id={id}
          value={draft ?? value}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          maxLength={9}
          aria-invalid={wrong}
          aria-describedby={`${id}-note`}
          onChange={(e) => {
            setDraft(e.target.value);
            const next = readHex(e.target.value);
            if (next) onChange(next);
          }}
          onBlur={() => setDraft(null)}
          className="num h-full w-full min-w-0 bg-transparent px-3 text-base uppercase outline-none"
        />
        {canDrop && (
          <button type="button" aria-label={`Pick ${label.toLowerCase()} from anywhere on the screen`} title="Pick from the screen" className="grid h-full w-11 shrink-0 place-items-center outline-none hover:bg-accent focus-visible:bg-accent" onClick={() => void new (dropper()!)().open().then((c) => onChange(readHex(c.sRGBHex) ?? value), () => {})}>
            <Pipette className="size-4.5" aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}

export function Toggle({ id, label, hint, checked, onChange }: { id: string; label: string; hint?: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 py-1.5">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block font-bold">{label}</span>
        {hint && <span className="block text-sm text-muted-foreground">{hint}</span>}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

export function Slider({ label, value, min, max, step, onChange, show }: { label: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void; show: string }) {
  return (
    <label className="block">
      <span className="flex justify-between font-bold">
        {label} <span className="num">{show}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} disabled={max <= min} onChange={(e) => onChange(Number(e.target.value))} className="range mt-1" style={{ "--fill": `${max > min ? ((value - min) / (max - min)) * 100 : 0}%`, "--tone": "var(--gold)" } as CSSProperties} />
    </label>
  );
}
