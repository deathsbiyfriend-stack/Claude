"use client";
import { useEffect, useState } from "react";
import { Field, selectClass } from "@/components/field";
import { useViewer } from "@/components/viewer-context";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api, errorMessage } from "@/lib/client";
import { isMod } from "@/lib/roles";
import { fixedPointWarning, years, type StreamEra, type StreamEvent } from "@/lib/timeline/stream";
import { MiniSpine } from "./mini-spine";
import { Picker } from "./picker";

/** `after` is "end", "start", or the event it follows. */
export type Place = { era: string; after: string; summary: string };
type EraEvents = StreamEra & { events: StreamEvent[] };

export const readPlace = (stored: unknown): Place | null => {
  const p = stored as Partial<Place> | null | undefined;
  return p && typeof p === "object" && typeof p.era === "string" ? { era: p.era, after: typeof p.after === "string" ? p.after : "end", summary: typeof p.summary === "string" ? p.summary : "" } : null;
};

/** What the server wants to know, or nothing while the eras are not there yet. */
export function placeToSend(place: Place | null, first: Record<string, string>) {
  if (!place?.era) return undefined;
  const spot = place.after === "start" && first[place.era] ? { reference: first[place.era], direction: "before" as const } : { reference: place.after === "start" ? "end" : place.after, direction: "after" as const };
  return { eraId: place.era, summary: place.summary, ...spot };
}

/** In the form for a new thread: the same story as an event on the Time Stream. */
export function ThreadPlace({ value, onChange, title, onFirst }: { value: Place | null; onChange: (place: Place | null) => void; title: string; /** The first event of each era, once known. */ onFirst: (first: Record<string, string>) => void }) {
  const staff = isMod(useViewer());
  const [eras, setEras] = useState<EraEvents[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const on = value !== null;
  useEffect(() => {
    if (!on || eras) return;
    let here = true;
    api<{ eras: EraEvents[] }>("/api/timeline").then(
      (s) => {
        if (!here) return;
        const main = s.eras.map((e) => ({ ...e, events: e.events.filter((x) => !x.branchId) }));
        setEras(main);
        onFirst(Object.fromEntries(main.flatMap((e) => (e.events[0] ? [[e.id, e.events[0].id]] : []))));
      },
      (e) => here && setProblem(errorMessage(e)),
    );
    return () => {
      here = false;
    };
  }, [on, eras, onFirst]);

  // A draft can name an era or an event that is gone.
  const era = eras?.find((e) => e.id === value?.era) ?? eras?.at(-1);
  const after = !era || !value ? "end" : value.after === "end" || (value.after === "start" && era.events.length > 0) || era.events.some((e) => e.id === value.after) ? value.after : "end";
  useEffect(() => {
    if (on && era && (era.id !== value.era || after !== value.after)) onChange({ ...value, era: era.id, after });
  }, [on, era, after, value, onChange]);

  const spot = !era ? 0 : after === "end" ? era.events.length : after === "start" ? 0 : era.events.findIndex((e) => e.id === after) + 1;
  const fixed = era?.events.filter((e) => e.type === "FIXED_POINT").map((e) => e.title) ?? [];
  return (
    <div className="rounded-md bg-card p-4 sm:p-5" data-testid="thread-place">
      <label className="flex items-start gap-4">
        <Switch checked={on} onCheckedChange={(next) => onChange(next ? { era: "", after: "end", summary: "" } : null)} className="mt-0.5" />
        <span>
          <span className="block font-bold">Place on timeline (optional)</span>
          <span className="block text-muted-foreground">Adds this thread to the Time Stream as an event{staff ? "." : ". The thread goes up right away, and a moderator reads the event first."}</span>
        </span>
      </label>
      {on && problem && <p className="mt-4 font-semibold text-destructive">{problem}</p>}
      {on && era && (
        <div className="mt-5 grid grid-cols-1 gap-x-8 gap-y-5 md:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="min-w-0 space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="place-era" label="Era">
                <select id="place-era" value={era.id} onChange={(e) => onChange({ ...value, era: e.target.value, after: "end" })} className={selectClass}>
                  {eras!.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}, years {years(e)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="place-after" label="Position">
                <Picker
                  id="place-after"
                  label="Position"
                  placeholder="Choose a place"
                  value={[after]}
                  choices={[{ value: "end", label: "At the end of the era" }, ...(era.events.length > 0 ? [{ value: "start", label: "At the start of the era" }] : []), ...era.events.map((e) => ({ value: e.id, label: `After ${e.title}`, note: e.dateLabel ?? undefined }))]}
                  onChange={([next]) => onChange({ ...value, after: next })}
                />
              </Field>
            </div>
            <Field id="place-summary" label="In a few sentences (optional)" hint="What this event is about. Left empty, it takes the start of your opening post.">
              <Textarea id="place-summary" value={value.summary} onChange={(e) => onChange({ ...value, summary: e.target.value })} rows={3} maxLength={1000} />
            </Field>
            {fixed.length > 0 && <p className="rounded-md border border-gold/60 bg-gold/10 px-4 py-3">{fixedPointWarning(fixed)}</p>}
          </div>
          <MiniSpine era={era} before={era.events[spot - 1] ?? null} after={era.events[spot] ?? null} title={title} className="self-start" />
        </div>
      )}
    </div>
  );
}
