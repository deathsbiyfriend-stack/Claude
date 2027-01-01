"use client";
import { HOURS, LIMITS, SIDE_NAMES, SKIRMISH } from "@/lib/skirmish/rules";
import { clockWords } from "@/lib/skirmish/words";
import { cn } from "@/lib/utils";
import { Field, selectClass } from "../field";
import { Input } from "../ui/input";

/** Everything about a skirmish that whoever opens it decides. The same fields for a new one and for one that is waiting. */
export type Settings = { nameA: string; nameB: string; roomA: number; roomB: number; join: "OPEN" | "INVITE"; allReady: boolean; hours: number | null; limit: number | null; friendlyFire: boolean };
export const BLANK: Settings = { nameA: "", nameB: "", roomA: 2, roomB: 2, join: "OPEN", allReady: false, hours: 24, limit: null, friendlyFire: false };
const ROOMS = Array.from({ length: SKIRMISH.most }, (_, i) => i + 1);
const JOIN = { OPEN: ["Anybody can join", "First come, first served, on the side they like."], INVITE: ["By invitation", "Only the people you ask."] } as const;
export const box = "flex cursor-pointer rounded-md border border-input bg-card px-4 py-3 transition-colors hover:bg-accent has-checked:border-gold has-checked:bg-accent has-checked:shadow-[inset_0_0_0_1px_var(--gold)] has-focus-visible:ring-3 has-focus-visible:ring-ring/60";

/** Saved settings, or a draft, back into the form. Anything that makes no sense any more falls back to the usual. */
export function readSettings(s: Record<string, unknown>): Settings {
  const words = (v: unknown) => (typeof v === "string" ? v.slice(0, 32) : "");
  const room = (v: unknown) => (ROOMS.includes(v as number) ? (v as number) : 2);
  return {
    nameA: words(s.nameA),
    nameB: words(s.nameB),
    roomA: room(s.roomA),
    roomB: room(s.roomB),
    join: s.join === "INVITE" ? "INVITE" : "OPEN",
    allReady: s.allReady === true,
    hours: s.hours === null || (HOURS as readonly unknown[]).includes(s.hours) ? (s.hours as number | null) : 24,
    limit: (LIMITS as readonly unknown[]).includes(s.limit) ? (s.limit as number) : null,
    friendlyFire: s.friendlyFire === true,
  };
}

export function SettingsFields({ value: v, onChange, errors, mine }: { value: Settings; onChange: (part: Partial<Settings>) => void; errors: Record<string, string>; /** Which side the viewer stands on, to say so. */ mine?: "A" | "B" }) {
  const side = (key: "A" | "B") => {
    const [name, room] = [`name${key}`, `room${key}`] as ["nameA" | "nameB", "roomA" | "roomB"];
    return (
      <div key={key} data-team={key} className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3 rounded-md border-t-[6px] border-(--team) bg-card p-4">
        <Field id={name} label={mine === key ? "Your side" : mine ? "The other side" : `Side ${key === "A" ? "one" : "two"}`} error={errors[name]}>
          <Input id={name} value={v[name]} onChange={(e) => onChange({ [name]: e.target.value })} maxLength={32} placeholder={SIDE_NAMES[key]} aria-describedby={`${name}-note`} />
        </Field>
        <Field id={room} label="Room for" error={errors[room]}>
          <select id={room} value={v[room]} onChange={(e) => onChange({ [room]: Number(e.target.value) })} className={selectClass} aria-describedby={`${room}-note`}>
            {ROOMS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </Field>
      </div>
    );
  };
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {side("A")}
        {side("B")}
      </div>
      <fieldset>
        <legend className="mb-2 font-bold">Who may join?</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(Object.keys(JOIN) as Settings["join"][]).map((key) => (
            <label key={key} className={box}>
              <input type="radio" name="join" className="sr-only" checked={v.join === key} onChange={() => onChange({ join: key })} />
              <span>
                <span className="block font-bold">{JOIN[key][0]}</span>
                <span className="block text-sm text-muted-foreground">{JOIN[key][1]}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <Field id="hours" label="Time for each move" hint="Whoever lets it run out only guards." error={errors.hours}>
          <select id="hours" value={v.hours ?? ""} onChange={(e) => onChange({ hours: e.target.value ? Number(e.target.value) : null })} className={selectClass} aria-describedby="hours-note">
            {HOURS.map((h) => (
              <option key={h} value={h}>
                {clockWords(h).replace(" a move", "")}
              </option>
            ))}
            <option value="">No clock</option>
          </select>
        </Field>
        <Field id="limit" label="How long it may go on" hint="After that, the side with more HP left has won." error={errors.limit}>
          <select id="limit" value={v.limit ?? ""} onChange={(e) => onChange({ limit: e.target.value ? Number(e.target.value) : null })} className={selectClass} aria-describedby="limit-note">
            <option value="">Until one side is down</option>
            {LIMITS.map((n) => (
              <option key={n} value={n}>
                {n} rounds
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="space-y-3">
        {(
          [
            ["allReady", "Begin by itself", "As soon as everybody has said they are ready. You can still begin it sooner."],
            ["friendlyFire", "Friendly fire", "People can hit their own side as well. It earns nothing, and it makes for a good story."],
          ] as const
        ).map(([key, label, about]) => (
          <label key={key} className={cn("flex max-w-2xl cursor-pointer items-start gap-3")}>
            <input type="checkbox" className="mt-1 size-5 shrink-0 accent-(--gold)" checked={v[key]} onChange={(e) => onChange({ [key]: e.target.checked })} />
            <span>
              <span className="block font-bold">{label}</span>
              <span className="block text-sm text-muted-foreground">{about}</span>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
