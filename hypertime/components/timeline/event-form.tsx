"use client";
import { TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PlacePicker } from "@/components/atlas/place-picker";
import { Field, FormError, selectClass } from "@/components/field";
import { WritingBox } from "@/components/forum/writing-box";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useDraft, type DraftKind } from "@/components/use-draft";
import { useViewer } from "@/components/viewer-context";
import { api, useRequest } from "@/lib/client";
import { isMod } from "@/lib/roles";
import type { EventDetail, FormChoices } from "@/lib/timeline/read";
import { fixedPointWarning, years, type Stream, type StreamEvent } from "@/lib/timeline/stream";
import { cn } from "@/lib/utils";
import { MiniSpine } from "./mini-spine";
import { Faces, PLAIN } from "./node";
import { Picker } from "./picker";
import { Star } from "./star";

/** "end", "start", "stay" for one that is there already, or the id of the event it follows. */
type Written = { title: string; text: string; era: string; place: string; date: string; characters: string[]; faction: string; cause: string; thread: string; /** Where on the Atlas it happened. */ setting: string };
export type FormStart = { /** Being changed, or null for a new one. */ event: EventDetail | null; era?: string; thread?: string; fixed?: boolean };

const words = (v: unknown) => (typeof v === "string" ? v : "");
const kindFrom = (blank: Written, stream: Stream): DraftKind<Written> => ({
  blank,
  worth: (d) => Boolean(d.title.trim() || d.text.trim()),
  // An era keeps its id, and anything else a draft names may be gone by now.
  read: (s) => ({
    title: words(s.title),
    text: words(s.text),
    era: stream.eras.some((e) => e.id === s.era) ? words(s.era) : blank.era,
    place: s.place === "start" || stream.events.some((e) => e.id === s.place) ? words(s.place) : "end",
    date: words(s.date),
    characters: Array.isArray(s.characters) ? s.characters.filter((c): c is string => typeof c === "string") : [],
    faction: words(s.faction),
    cause: stream.events.some((e) => e.id === s.cause) ? words(s.cause) : "",
    thread: words(s.thread),
    setting: words(s.setting),
  }),
  fromText: (text) => ({ ...blank, text }),
});

export function EventForm({ stream, start, branch, awake, onClose, onSaved }: { stream: Stream; start: FormStart; branch: string | null; awake: boolean; onClose: () => void; onSaved: (id: string) => void }) {
  const viewer = useViewer()!;
  const staff = isMod(viewer);
  const { event } = start;
  const { run, pending, error, fields } = useRequest();
  const [kind] = useState(() =>
    kindFrom(
      event
        ? {
            title: event.title,
            text: event.description,
            era: event.era.id,
            place: "stay",
            date: event.dateLabel ?? "",
            characters: event.characters.map((c) => c.id),
            faction: event.faction ?? "",
            cause: event.causedBy?.id ?? "",
            thread: event.thread?.id ?? "",
            setting: event.placeId ?? "",
          }
        : { title: "", text: "", era: start.era ?? stream.eras.at(-1)!.id, place: "end", date: "", characters: [], faction: "", cause: "", thread: start.thread ?? "", setting: "" },
      stream,
    ),
  );
  // Somebody who comes from a thread or an era has a fresh start in mind, so only the plain button brings a draft back.
  const draft = useDraft(event || start.thread ? null : "new-event", kind);
  const { keeper, back } = draft;
  const d = draft.data;
  const [as, setAs] = useState<"EVENT" | "FIXED_POINT" | "FLASHPOINT">(start.fixed ? "FIXED_POINT" : "EVENT");
  const [choices, setChoices] = useState<FormChoices | null>(null);
  useEffect(() => {
    let here = true;
    api<FormChoices>(`/api/timeline/form${start.thread ? `?thread=${start.thread}` : ""}`).then(
      (c) => {
        if (!here) return;
        setChoices(c);
        const told = c.threads.find((t) => t.id === start.thread);
        if (told && !keeper.read().data.title) keeper.set({ title: told.title });
      },
      () => here && setChoices({ characters: [], threads: [] }),
    );
    return () => {
      here = false;
    };
  }, [start.thread, keeper]);
  useEffect(() => {
    if (start.era && !event) keeper.set({ era: start.era, place: "end" });
  }, [start.era, event, keeper]);

  const era = stream.eras.find((e) => e.id === d.era)!;
  const line = useMemo(() => stream.events.filter((e) => e.branchId === branch && e.id !== event?.id), [stream.events, branch, event]);
  const inEra = useMemo(() => line.filter((e) => e.eraId === d.era), [line, d.era]);
  // Where it goes among the events of its era, counted from the start.
  const spot = d.place === "start" ? 0 : d.place === "stay" ? stream.events.filter((e) => e.eraId === d.era && e.branchId === branch).findIndex((e) => e.id === event?.id) : d.place === "end" ? inEra.length : inEra.findIndex((e) => e.id === d.place) + 1;
  const [before, after] = [inEra[spot - 1] ?? null, inEra[spot] ?? null];
  const fixedPoints = inEra.filter((e) => e.type === "FIXED_POINT").map((e) => e.title);
  const order = new Map(stream.eras.map((e) => [e.id, e.order]));
  const causes = line.filter((e) => e.status === "APPROVED" && (order.get(e.eraId)! < era.order || (e.eraId === d.era && inEra.indexOf(e) < spot)));
  const eraName = new Map(stream.eras.map((e) => [e.id, e.name]));
  const fixed = event ? event.type === "FIXED_POINT" : as === "FIXED_POINT";
  const run_ = event?.type === "RUN_EVENT";
  const people = (choices?.characters ?? []).filter((c) => staff || c.mine);
  const mine = people.filter((c) => c.mine || d.characters.includes(c.id));
  const team = d.faction || people.find((c) => c.id === d.characters[0])?.team;

  const save = () =>
    run(async () => {
      const place = d.place === "start" && inEra[0] ? { reference: inEra[0].id, direction: "before" } : d.place === "stay" ? {} : { reference: d.place === "start" ? "end" : d.place, direction: "after" };
      const json = { title: d.title, description: d.text, eraId: d.era, dateLabel: d.date, characterIds: d.characters, faction: d.faction || null, causedByEventId: d.cause || null, threadId: d.thread || null, locationRegionId: d.setting || (event || !d.thread ? null : undefined), ...place };
      if (event) {
        const saved = await api<{ id: string; status: string }>(`/api/timeline/events/${event.id}`, { method: "PATCH", json });
        toast.success(saved.status === "PENDING" ? "Sent to the moderators" : "Saved", saved.status === "PENDING" ? { description: "It shows again for everybody once they approve it." } : undefined);
        return onSaved(saved.id);
      }
      const url = as === "FIXED_POINT" ? "/api/timeline/events/new/fixed-point" : as === "FLASHPOINT" ? "/api/timeline/flashpoints" : "/api/timeline/events";
      const made = await keeper.send(() => api<{ id: string; status: string }>(url, { json: { ...json, branchId: branch } }));
      toast.success(made.status === "PENDING" ? "Your event is with the moderators" : "It is on the Time Stream", { description: made.status === "PENDING" ? "Only you can see it until they approve it." : undefined });
      onSaved(made.id);
    });

  const nearby = (e: StreamEvent) => ({ value: e.id, label: e.title, note: e.dateLabel ?? undefined, mark: <span className="size-2.5 shrink-0 rounded-full" style={{ background: era.color }} aria-hidden /> });
  const preview = <MiniSpine era={era} before={before} after={after} title={d.title} fixed={fixed} color={stream.teams.find((t) => t.slug === team)?.color ?? PLAIN} />;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent data-testid="event-form" className="max-sm:h-[100dvh] max-sm:max-h-none max-sm:max-w-full max-sm:rounded-none sm:max-w-5xl sm:p-7" onInteractOutside={(e) => e.preventDefault()}>
        <DialogTitle className="display pr-8 text-4xl">{event ? "Change this event" : fixed ? "Add a Fixed Point" : "Add an event"}</DialogTitle>
        <DialogDescription className="text-base">{staff ? "It goes up as soon as you add it." : event?.status === "APPROVED" ? "A moderator reads the change first. Until then only you can see this event." : "A moderator reads it first. Until then only you can see it."}</DialogDescription>
        <form
          className="grid grid-cols-1 gap-x-9 gap-y-6 md:grid-cols-[minmax(0,1fr)_17rem]"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="min-w-0 space-y-6">
            {back && !event && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-card px-4 py-3" role="status">
                <p>Your unfinished event is back.</p>
                <Button type="button" variant="outline" size="sm" onClick={() => keeper.startOver()}>
                  Start fresh
                </Button>
              </div>
            )}
            {staff && !event && (
              <fieldset>
                <legend className="mb-1.5 font-bold">What is it?</legend>
                <div className="flex flex-wrap gap-2">
                  {([["EVENT", "Event"], ["FIXED_POINT", "Fixed Point"], ...(awake && viewer.role === "ADMIN" ? [["FLASHPOINT", "Flashpoint"] as const] : [])] as const).map(([value, label]) => (
                    <label key={value} className={cn("flex h-10 cursor-pointer items-center gap-2 rounded-md border-2 border-transparent bg-card px-3.5 font-bold has-focus-visible:ring-3 has-focus-visible:ring-ring/60", as === value && "border-gold")}>
                      <input type="radio" name="kind" value={value} checked={as === value} onChange={() => setAs(value)} className="sr-only" />
                      {value === "FIXED_POINT" && <Star className="size-4.5 text-gold" />}
                      {label}
                    </label>
                  ))}
                </div>
                {fixed && <p className="mt-2 text-sm text-muted-foreground">For the few things that everybody has to agree happened. Use them sparingly: only an admin can change one later.</p>}
              </fieldset>
            )}
            <Field id="event-title" label="Title" error={fields.title}>
              <Input id="event-title" value={d.title} onChange={(e) => keeper.set({ title: e.target.value })} maxLength={120} className="h-12 !text-xl font-bold" required />
            </Field>
            <WritingBox label="What happened" value={d.text} onChange={(text) => keeper.set({ text })} rows={7} error={fields.description} draft={event ? undefined : draft} />

            {!run_ && (
              <>
                <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
                  <Field id="event-era" label="Era" error={fields.eraId}>
                    <select id="event-era" value={d.era} onChange={(e) => keeper.set({ era: e.target.value, place: event && e.target.value === event.era.id ? "stay" : "end", cause: "" })} className={selectClass}>
                      {stream.eras.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name}, years {years(e)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field id="event-place" label="Position" error={fields.reference}>
                    <Picker
                      id="event-place"
                      label="Position"
                      placeholder="Choose a place"
                      invalid={Boolean(fields.reference)}
                      value={[d.place]}
                      choices={[
                        ...(event && d.era === event.era.id ? [{ value: "stay", label: "Where it is now" }] : []),
                        { value: "end", label: "At the end of the era" },
                        ...(inEra.length > 0 ? [{ value: "start", label: "At the start of the era" }] : []),
                        ...inEra.map((e) => ({ ...nearby(e), label: `After ${e.title}` })),
                      ]}
                      onChange={([place]) => keeper.set({ place })}
                    />
                  </Field>
                </div>
                {fixedPoints.length > 0 && !fixed && (
                  <p className="flex gap-3 rounded-md border border-gold/60 bg-gold/10 px-4 py-3" role="note" data-testid="fixed-warning">
                    <TriangleAlert className="mt-0.5 size-5 shrink-0 text-gold-ink" aria-hidden />
                    {fixedPointWarning(fixedPoints)}
                  </p>
                )}
                <div className="md:hidden">{preview}</div>
                <Field id="event-date" label="When (optional)" hint="In your own words. The years are only names, so nobody will do the sums." error={fields.dateLabel}>
                  <Input id="event-date" value={d.date} onChange={(e) => keeper.set({ date: e.target.value })} maxLength={60} placeholder={`Year ${era.startYear}, early winter`} aria-describedby="event-date-note" />
                </Field>

                <fieldset>
                  <legend className="mb-1.5 text-base font-bold">Characters (optional)</legend>
                  {choices === null ? (
                    <p className="text-muted-foreground">Looking them up.</p>
                  ) : mine.length === 0 && !staff ? (
                    <p className="text-muted-foreground">You can add yours once one is approved.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {mine.map((c) => {
                        const on = d.characters.includes(c.id);
                        return (
                          <button key={c.id} type="button" aria-pressed={on} onClick={() => keeper.set({ characters: on ? d.characters.filter((x) => x !== c.id) : [...d.characters, c.id] })} className={cn("flex items-center gap-2.5 rounded-md border-2 border-transparent bg-card py-1.5 pr-3.5 pl-1.5 font-bold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60", on && "border-gold")}>
                            <Faces faces={[c]} size={28} />
                            {c.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {staff && people.length > mine.filter((c) => c.mine).length && (as !== "EVENT" || (event && event.type !== "EVENT")) && (
                    <Picker className="mt-2" label="Characters" placeholder="Anybody else" many value={d.characters} choices={people.map((c) => ({ value: c.id, label: c.name }))} onChange={(characters) => keeper.set({ characters })} />
                  )}
                  {fields.characterIds && <p className="mt-1.5 text-sm font-semibold text-destructive">{fields.characterIds}</p>}
                </fieldset>

                <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
                  <Field id="event-faction" label="Faction (optional)" hint={!d.faction && team ? "Left empty, it takes the first character’s main team." : undefined} error={fields.faction}>
                    <select id="event-faction" value={d.faction} onChange={(e) => keeper.set({ faction: e.target.value })} className={selectClass}>
                      <option value="">None</option>
                      {stream.teams.map((t) => (
                        <option key={t.slug} value={t.slug}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field id="event-thread" label="Thread (optional)" error={fields.threadId}>
                    <Picker
                      id="event-thread"
                      label="Thread"
                      placeholder="None"
                      value={[d.thread]}
                      choices={[{ value: "", label: "None" }, ...(event?.thread && !choices?.threads.some((t) => t.id === event.thread!.id) ? [{ value: event.thread.id, label: event.thread.title }] : []), ...(choices?.threads ?? []).map((t) => ({ value: t.id, label: t.title }))]}
                      onChange={([thread]) => keeper.set({ thread })}
                      empty="Only threads you have posted in are here."
                    />
                  </Field>
                </div>
                <Field id="event-setting" label="Where (optional)" hint={d.thread && !d.setting && !event ? "Left empty, it takes the place of its thread." : "It shows there on the Atlas, in its year."} error={fields.locationRegionId}>
                  <PlacePicker id="event-setting" label="Where" value={{ regionId: d.setting || null, pinId: null }} onChange={({ regionId }) => keeper.set({ setting: regionId ?? "" })} none="Nowhere in particular" placeholder="Nowhere in particular" invalid={Boolean(fields.locationRegionId)} />
                </Field>
                <Field id="event-cause" label="Caused by (optional)" hint="An event before this one that led to it. A dotted line connects the two." error={fields.causedByEventId}>
                  <Picker
                    id="event-cause"
                    label="Caused by"
                    placeholder={causes.length > 0 ? "Nothing in particular" : "Nothing comes before it yet"}
                    invalid={Boolean(fields.causedByEventId)}
                    value={[d.cause]}
                    choices={[{ value: "", label: "Nothing in particular" }, ...causes.toReversed().map((e) => ({ value: e.id, label: e.title, note: eraName.get(e.eraId) }))]}
                    onChange={([cause]) => keeper.set({ cause })}
                  />
                </Field>
              </>
            )}
            <FormError>{error}</FormError>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="lg" disabled={pending || !d.title.trim() || !d.text.trim()}>
                {pending ? "Saving" : event ? "Save the changes" : fixed ? "Add the Fixed Point" : staff ? "Add the event" : "Send it in"}
              </Button>
              <Button type="button" size="lg" variant="ghost" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
          <aside className="max-md:hidden">
            <div className="sticky top-0 space-y-2.5">
              <p className="font-bold">Where it goes</p>
              {preview}
            </div>
          </aside>
        </form>
      </DialogContent>
    </Dialog>
  );
}
