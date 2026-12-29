"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { bySection } from "@/lib/board-sections";
import type { Board } from "@/lib/boards";
import { api, useRequest } from "@/lib/client";
import { BOSS, TIERS, type TierKey } from "@/lib/nemesis/file";
import { cn } from "@/lib/utils";
import { Field, FormError, selectClass } from "../field";
import { WritingBox } from "../forum/writing-box";
import { Picker } from "../timeline/picker";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { useDraft, type DraftKind } from "../use-draft";

type Opening = { title: string; board: string; text: string; theme: string; join: "OPEN" | "APPROVAL" | "INVITE"; seats: number; hours: number; invites: string[] };
const words = (value: unknown) => (typeof value === "string" ? value : "");
const JOIN = {
  OPEN: ["Anybody can join", "First come, first served."],
  APPROVAL: ["You choose", "They ask, and you let them in or turn them away."],
  INVITE: ["By invitation", "Only the heroes you call out."],
} as const;
const HOURS: [number, string][] = [
  [1, "One hour, for when everybody is here"],
  [6, "6 hours"],
  [12, "12 hours"],
  [24, "One day"],
  [48, "Two days"],
  [72, "Three days"],
];

function kindFor(boards: Board[], tier: TierKey): DraftKind<Opening> {
  const most = TIERS[tier].heroes;
  const blank: Opening = { title: "", board: "", text: "", theme: "", join: "OPEN", seats: most, hours: 24, invites: [] };
  return {
    blank,
    worth: (d) => Boolean(d.title.trim() || d.text.trim() || d.theme.trim()),
    read: (s) => ({
      title: words(s.title),
      board: boards.some((b) => b.slug === s.board) ? (s.board as string) : "",
      text: words(s.text),
      theme: words(s.theme),
      join: s.join === "APPROVAL" || s.join === "INVITE" ? s.join : "OPEN",
      seats: typeof s.seats === "number" ? Math.max(BOSS.heroesMin, Math.min(most, s.seats)) : most,
      hours: HOURS.some(([h]) => h === s.hours) ? (s.hours as number) : 24,
      invites: Array.isArray(s.invites) ? s.invites.filter((x): x is string => typeof x === "string") : [],
    }),
    fromText: (text) => ({ ...blank, text }),
  };
}

export function NewFightForm({ nemesis, tier, boards, callable }: { nemesis: { id: string; name: string }; tier: TierKey; boards: Board[]; callable: { id: string; name: string; player: string }[] }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [kind] = useState(() => kindFor(boards, tier));
  const draft = useDraft("new-fight", kind);
  const { keeper, back } = draft;
  const d = draft.data;
  return (
    <form
      className="space-y-7"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const made = await keeper.send(() => api<{ threadId: string; coins: number }>("/api/nemesis/fights", { json: { title: d.title, category: d.board, content: d.text, themeSongUrl: d.theme, join: d.join, seats: d.seats, hours: d.hours, invites: d.invites } }));
          toast.success("The fight is open", { description: `Heroes can join now. Your opening earned you ${made.coins} coins.` });
          router.push(`/threads/${made.threadId}#fight`);
          router.refresh();
        });
      }}
    >
      {back && (
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-md bg-card px-5 py-4" role="status">
          <p className="min-w-0 flex-1 basis-60">What you had written is back, just as you left it.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => keeper.startOver()}>
            Start fresh
          </Button>
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_16rem]">
        <Field id="title" label="Title" error={fields.title}>
          <Input id="title" value={d.title} onChange={(e) => keeper.set({ title: e.target.value })} maxLength={120} className="h-12 !text-xl font-bold" aria-describedby="title-note" required />
        </Field>
        <Field id="board" label="Board" error={fields.category}>
          <select id="board" value={d.board} onChange={(e) => keeper.set({ board: e.target.value })} className={cn(selectClass, "h-12")} aria-describedby="board-note" required>
            <option value="" disabled>
              Where it happens
            </option>
            {bySection(boards).map(({ section, boards }) => (
              <optgroup key={section} label={section}>
                {boards.map((b) => (
                  <option key={b.slug} value={b.slug}>
                    {b.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
      </div>
      <WritingBox label="Opening post" value={d.text} onChange={(text) => keeper.set({ text })} rows={12} error={fields.content} earns draft={draft} as={nemesis.id} placeholder={`What has ${nemesis.name} done, and why does somebody have to stop them?`} />

      <fieldset>
        <legend className="mb-2 font-bold">Who may join?</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(Object.keys(JOIN) as Opening["join"][]).map((key) => (
            <label key={key} className="flex cursor-pointer rounded-md border border-input bg-card px-4 py-3 transition-colors hover:bg-accent has-checked:border-gold has-checked:bg-accent has-checked:shadow-[inset_0_0_0_1px_var(--gold)] has-focus-visible:ring-3 has-focus-visible:ring-ring/60">
              <input type="radio" name="join" className="sr-only" checked={d.join === key} onChange={() => keeper.set({ join: key })} />
              <span>
                <span className="block font-bold">{JOIN[key][0]}</span>
                <span className="block text-sm text-muted-foreground">{JOIN[key][1]}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
        <Field id="seats" label="Room for" hint={`${TIERS[tier].label === "Elite" ? "An Elite" : "A Boss"} is at their best against ${TIERS[tier].against}.`} error={fields.seats}>
          <select id="seats" value={d.seats} onChange={(e) => keeper.set({ seats: Number(e.target.value) })} className={selectClass} aria-describedby="seats-note">
            {Array.from({ length: TIERS[tier].heroes - BOSS.heroesMin + 1 }, (_, i) => i + BOSS.heroesMin).map((n) => (
              <option key={n} value={n}>
                {n} heroes
              </option>
            ))}
          </select>
        </Field>
        <Field id="hours" label="Time for each side" hint="Whoever runs out of it only guards.">
          <select id="hours" value={d.hours} onChange={(e) => keeper.set({ hours: Number(e.target.value) })} className={selectClass} aria-describedby="hours-note">
            {HOURS.map(([h, label]) => (
              <option key={h} value={h}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="invites" label={d.join === "INVITE" ? "Heroes you call out" : "Heroes you call out (optional)"} hint="They are told at once.">
          <Picker id="invites" label="Heroes you call out" placeholder="Nobody by name" many value={d.invites} choices={callable.map((c) => ({ value: c.id, label: c.name, note: `Played by ${c.player}` }))} onChange={(invites) => keeper.set({ invites: invites.slice(0, 10) })} />
        </Field>
      </div>
      <Field id="theme" label="Theme song (optional)" hint="A YouTube link, or a link to an audio file ending in .mp3, .ogg or .m4a. It plays while people read." error={fields.themeSongUrl} className="max-w-xl">
        <Input id="theme" value={d.theme} onChange={(e) => keeper.set({ theme: e.target.value })} placeholder="https://" aria-describedby="theme-note" />
      </Field>
      <FormError>{error}</FormError>
      <Button type="submit" size="lg" variant="destructive" disabled={pending || !d.title.trim() || !d.text.trim() || !d.board}>
        {pending ? "One moment" : "Open the fight"}
      </Button>
    </form>
  );
}
