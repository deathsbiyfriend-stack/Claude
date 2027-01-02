"use client";
import { X } from "lucide-react";
import { PlacePicker } from "@/components/atlas/place-picker";
import { Field, selectClass } from "@/components/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { GENRES, RATINGS, RUN_TYPES, type Rating, type RunType } from "@/lib/comics/kinds";
import type { RunChoice } from "@/lib/comics/read";
import { cn } from "@/lib/utils";
import { Finder } from "./finder";
import { RunLine } from "./pick-desk";
import { RatingMark } from "./cover";

export type Details = { title: string; subtitle: string; series: string; type: RunType; codeRating: Rating; blurb: string; faction: string; genres: string[]; crossovers: { id: string; title: string }[]; subImprintId: string; locationRegionId: string | null };
export const noDetails: Details = { title: "", subtitle: "", series: "", type: "ONGOING_SERIES", codeRating: "TEEN", blurb: "", faction: "", genres: [], crossovers: [], subImprintId: "", locationRegionId: null };
/** As the server wants it. */
export const toRun = ({ crossovers, ...d }: Details) => ({ ...d, crossovers: crossovers.map((c) => c.id) });

/** What a comic is called and what it is about. The same on the page that makes one and on the page that changes it. */
export function RunDetails({ value: d, onChange, fields, factions, imprints, self }: { value: Details; onChange: (d: Details) => void; fields: Record<string, string>; factions: { slug: string; name: string }[]; imprints: { id: string; name: string }[]; self?: string }) {
  const set = (part: Partial<Details>) => onChange({ ...d, ...part });
  return (
    <div className="grid gap-x-6 gap-y-6 lg:grid-cols-2">
      <Field id="run-title" label="Title" error={fields.title}>
        <Input id="run-title" value={d.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} />
      </Field>
      <Field id="run-subtitle" label="Subtitle (optional)" error={fields.subtitle}>
        <Input id="run-subtitle" value={d.subtitle} maxLength={120} onChange={(e) => set({ subtitle: e.target.value })} />
      </Field>
      <Field id="run-blurb" label="What is it about?" hint={`Everybody reads this first. ${d.blurb.length} of 1500`} error={fields.blurb} className="lg:col-span-2">
        <Textarea id="run-blurb" value={d.blurb} maxLength={1500} rows={5} onChange={(e) => set({ blurb: e.target.value })} />
      </Field>
      <Field id="run-type" label="What kind of comic is it?" hint={RUN_TYPES[d.type].about} error={fields.type}>
        <select id="run-type" value={d.type} onChange={(e) => set({ type: e.target.value as RunType })} className={selectClass}>
          {Object.entries(RUN_TYPES).map(([key, t]) => (
            <option key={key} value={key}>
              {t.name}
            </option>
          ))}
        </select>
      </Field>
      <Field id="run-series" label="Series (optional)" hint="For comics that belong together, such as Gotham After Dark." error={fields.series}>
        <Input id="run-series" value={d.series} maxLength={60} onChange={(e) => set({ series: e.target.value })} />
      </Field>
      <fieldset className="lg:col-span-2">
        <legend className="mb-2 font-bold">The Comic Code: who is it for?</legend>
        <div role="radiogroup" aria-label="Rating" className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {(Object.entries(RATINGS) as [Rating, (typeof RATINGS)[Rating]][]).map(([key, r]) => (
            <button key={key} type="button" role="radio" aria-checked={d.codeRating === key} onClick={() => set({ codeRating: key })} className="flex flex-col items-start gap-2 rounded-md border-2 border-input bg-card p-3 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 aria-checked:border-gold aria-checked:bg-accent">
              <RatingMark rating={key} />
              <span className="text-[0.9375rem] leading-snug text-muted-foreground">{r.about}</span>
            </button>
          ))}
        </div>
        {fields.codeRating && <p className="mt-1.5 text-sm font-semibold text-destructive">{fields.codeRating}</p>}
      </fieldset>
      <fieldset className="lg:col-span-2">
        <legend className="mb-2 font-bold">Genres (up to five)</legend>
        <div className="flex flex-wrap gap-1.5">
          {GENRES.map((g) => {
            const on = d.genres.includes(g);
            return (
              <button key={g} type="button" aria-pressed={on} disabled={!on && d.genres.length >= 5} onClick={() => set({ genres: on ? d.genres.filter((x) => x !== g) : [...d.genres, g] })} className={cn("min-h-9 rounded-md border-2 border-input bg-card px-3 font-semibold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 disabled:opacity-50 aria-pressed:border-gold aria-pressed:bg-accent")}>
                {g}
              </button>
            );
          })}
        </div>
      </fieldset>
      <Field id="run-faction" label="Team (optional)" hint="Comics of the same team are tied together on the Weave." error={fields.faction}>
        <select id="run-faction" value={d.faction} onChange={(e) => set({ faction: e.target.value })} className={selectClass}>
          <option value="">No team</option>
          {factions.map((f) => (
            <option key={f.slug} value={f.slug}>
              {f.name}
            </option>
          ))}
        </select>
      </Field>
      <Field id="run-imprint" label="Imprint" hint="Your own labels are in your Long Box." error={fields.subImprintId}>
        <select id="run-imprint" value={d.subImprintId} onChange={(e) => set({ subImprintId: e.target.value })} className={selectClass}>
          <option value="">Skepseis Comics</option>
          {imprints.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
      </Field>
      <Field id="run-setting" label="Where it is set (optional)" hint="It is listed with that place on the Atlas." error={fields.locationRegionId} className="lg:col-span-2 lg:max-w-[calc(50%-0.75rem)]">
        <PlacePicker id="run-setting" label="Where it is set" value={{ regionId: d.locationRegionId, pinId: null }} onChange={({ regionId }) => set({ locationRegionId: regionId })} none="All over the place" placeholder="All over the place" invalid={Boolean(fields.locationRegionId)} />
      </Field>
      <div className="lg:col-span-2">
        <h3 className="mb-2 font-sans text-base font-bold">Crosses over with (optional)</h3>
        {d.crossovers.length > 0 && (
          <ul className="mb-3 flex flex-wrap gap-2">
            {d.crossovers.map((c) => (
              <li key={c.id} className="flex items-center gap-1 rounded-md bg-accent py-1 pr-1 pl-3 font-semibold">
                {c.title}
                <button type="button" onClick={() => set({ crossovers: d.crossovers.filter((x) => x.id !== c.id) })} className="grid size-7 place-items-center rounded-sm hover:bg-card" aria-label={`Not with ${c.title}`}>
                  <X className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {d.crossovers.length < 8 && <Finder<RunChoice> id="find-crossover" from="/api/comics/search?q=" read={(r: never) => (r as { runs: RunChoice[] }).runs} row={(r) => <RunLine run={r} />} onPick={(r) => set({ crossovers: [...d.crossovers, { id: r.id, title: r.title }] })} skip={[...d.crossovers.map((c) => c.id), ...(self ? [self] : [])]} label="Find a comic" placeholder="Find another comic" empty="There is nothing else on the rack yet." className="max-w-xl" />}
        {fields.crossovers && <p className="mt-1.5 text-sm font-semibold text-destructive">{fields.crossovers}</p>}
      </div>
    </div>
  );
}
