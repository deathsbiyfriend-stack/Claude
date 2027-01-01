"use client";
import { useId } from "react";
import type { Usual } from "@/lib/scale/canon";
import { beyondPlayers, PLAYERS_TOP, qualityOf, QUALITIES, RESTRAINT_KEYS, RESTRAINTS, scaleName, SCALES, stepOf, toScale, type QualityKey, type Restraint } from "@/lib/scale/rules";
import { cn } from "@/lib/utils";
import { option } from "../combat/move-picker";
import { Button } from "../ui/button";
import { ScaleBadge, ScaleBars } from "./badge";

type Props = {
  value: number;
  onChange: (scale: number) => void;
  /** Where the built-in list has somebody by this name. */
  usual?: Usual | null;
  /** Admins can give every scale there is. */
  admin?: boolean;
  legend?: string;
  error?: string;
};

/** The ladder, with the smallest at the bottom, and then how far up that step somebody is. */
export function ScalePicker({ value, onChange, usual, admin = false, legend = "How big are they?", error }: Props) {
  const name = useId();
  const step = stepOf(value);
  const quality = qualityOf(value);
  if (!admin && beyondPlayers(value))
    return (
      <div className="space-y-2 rounded-md bg-well p-4">
        <ScaleBadge scale={value} />
        <p>An admin gave them this scale, and only an admin can change it.</p>
      </div>
    );
  const steps = SCALES.map((s, i) => ({ ...s, i })).filter((s) => admin || s.i <= PLAYERS_TOP).reverse();
  return (
    <div className="space-y-4" data-testid="scale-picker">
      <fieldset aria-describedby={error ? `${name}-error` : undefined}>
        <legend className="mb-2 text-base font-bold">{legend}</legend>
        <div className="sc-ladder space-y-1.5">
          {steps.map((s) => (
            <label key={s.key} className={cn("sc", option, "items-start bg-card py-2.5 pl-3")} data-step={s.i}>
              <input type="radio" name={name} className="sr-only" checked={step === s.i} onChange={() => onChange(toScale(s.i, quality))} />
              <ScaleBars scale={s.i * 10} className="mt-0.5 shrink-0 text-2xl" />
              <span className="min-w-0">
                <span className="block text-lg leading-tight font-extrabold [font-stretch:80%]">{s.label}</span>
                <span className="block leading-snug">{s.does}</span>
                <span className="block text-sm text-muted-foreground">{s.who}</span>
              </span>
            </label>
          ))}
        </div>
        {!admin && <p className="mt-2 text-sm text-muted-foreground">Cosmic and Abstract are above these. Only an admin gives those, and they have no place in the ranking.</p>}
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-base font-bold">And how far up that step?</legend>
        <div className="grid grid-cols-3 gap-1.5">
          {(Object.keys(QUALITIES) as QualityKey[]).map((q) => (
            <label key={q} className={cn(option, "min-w-0 flex-col items-start gap-0.5 bg-card px-3 py-2")}>
              <input type="radio" name={`${name}-quality`} className="sr-only" checked={quality === q} onChange={() => onChange(toScale(step, q))} />
              <span className="flex items-end gap-2 font-bold">
                <ScaleBars scale={toScale(step, q)} className="text-base" /> {QUALITIES[q].label}
              </span>
              <span className="text-sm leading-snug text-muted-foreground max-sm:sr-only">{QUALITIES[q].does}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {error && (
        <p id={`${name}-error`} role="alert" className="text-sm font-semibold text-destructive">
          {error}
        </p>
      )}
      {usual && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-well px-4 py-3" role="status">
          <p className="min-w-0 flex-1 basis-56">
            {usual.scale === value ? (
              <>
                <strong>{scaleName(value)}</strong> is where {usual.as} usually stands.
              </>
            ) : (
              <>
                {usual.as} usually stands at <strong>{scaleName(usual.scale)}</strong>.
              </>
            )}
          </p>
          {usual.scale !== value && (
            <Button type="button" variant="outline" size="sm" onClick={() => onChange(usual.scale)}>
              Use that
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** What they do with somebody much smaller. */
export function RestraintPicker({ value, onChange, legend = "Would they kill?" }: { value: Restraint | null; onChange: (restraint: Restraint) => void; legend?: string }) {
  const name = useId();
  return (
    <fieldset data-testid="restraint-picker">
      <legend className="mb-2 text-base font-bold">{legend}</legend>
      <div className="space-y-1.5">
        {RESTRAINT_KEYS.map((key) => (
          <label key={key} className={cn(option, "block bg-card py-2.5")}>
            <input type="radio" name={name} className="sr-only" checked={(value ?? "LAST") === key} onChange={() => onChange(key)} />
            <span className="block font-bold">{RESTRAINTS[key].label}</span>
            <span className="block text-sm text-muted-foreground">{RESTRAINTS[key].does}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
