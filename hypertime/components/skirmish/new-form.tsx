"use client";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { bySection } from "@/lib/board-sections";
import type { Board } from "@/lib/boards";
import { api, useRequest } from "@/lib/client";
import type { SideKey } from "@/lib/skirmish/engine";
import type { Askable, Bring, Rematch } from "@/lib/skirmish/read";
import { SIDE_NAMES, SKIRMISH } from "@/lib/skirmish/rules";
import { versus } from "@/lib/skirmish/words";
import { cn } from "@/lib/utils";
import { Portrait } from "../avatar";
import { Field, FormError, selectClass } from "../field";
import { WritingBox } from "../forum/writing-box";
import { Picker } from "../timeline/picker";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { useDraft, type DraftKind } from "../use-draft";
import { Versus } from "./bits";
import { BLANK, box, readSettings, SettingsFields, type Settings } from "./settings";

type Invite = { characterId: string; side: SideKey };
type Opening = Settings & { title: string; board: string; text: string; theme: string; characterId: string; npcs: string[]; invites: Invite[] };
type Props = {
  mine: Bring[];
  boards: Board[];
  askable: Askable[];
  /** A thread it happens in, instead of one of its own. */
  place: { id: string; title: string } | null;
  rematch: Rematch | null;
};
const words = (value: unknown) => (typeof value === "string" ? value : "");

function kindFor({ mine, boards, askable, rematch }: Props): DraftKind<Opening> {
  const played = mine.find((c) => !c.isNpc) ?? mine[0];
  const known = (id: unknown) => mine.some((c) => c.id === id);
  const blank: Opening = {
    ...BLANK,
    title: "",
    board: "",
    text: "",
    theme: "",
    characterId: played?.id ?? "",
    npcs: [],
    invites: [],
    ...(rematch && {
      nameA: rematch.names.A,
      nameB: rematch.names.B,
      roomA: rematch.rooms.A,
      roomB: rematch.rooms.B,
      join: rematch.join,
      allReady: rematch.allReady,
      hours: rematch.hours,
      limit: rematch.limit,
      friendlyFire: rematch.friendlyFire,
      characterId: known(rematch.characterId) ? rematch.characterId! : (played?.id ?? ""),
      npcs: rematch.npcs.filter(known),
      invites: rematch.invites.map(({ characterId, side }) => ({ characterId, side })),
    }),
  };
  return {
    blank,
    // Only what somebody wrote is worth keeping. Choices are made again in a moment.
    worth: (d) => Boolean(d.title.trim() || d.text.trim() || d.theme.trim()),
    read: (s) => ({
      ...readSettings(s),
      characterId: known(s.characterId) ? (s.characterId as string) : blank.characterId,
      npcs: Array.isArray(s.npcs) ? s.npcs.filter((id): id is string => known(id)) : [],
      invites: Array.isArray(s.invites) ? s.invites.filter((i): i is Invite => askable.some((c) => c.id === i?.characterId) && (i.side === "A" || i.side === "B")).slice(0, SKIRMISH.invites) : [],
      // A rematch has sides of its own, whatever somebody was writing before.
      ...(rematch && blank),
      title: words(s.title),
      board: boards.some((b) => b.slug === s.board) ? (s.board as string) : "",
      text: words(s.text),
      theme: words(s.theme),
    }),
    fromText: (text) => ({ ...blank, text }),
  };
}

export function NewSkirmishForm(props: Props) {
  const { mine, boards, askable, place, rematch } = props;
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [kind] = useState(() => kindFor(props));
  // In a thread that is there already nothing is written here, so there is nothing to keep.
  const draft = useDraft(place ? null : "new-skirmish", kind);
  const { keeper, back } = draft;
  const d = draft.data;
  const names = { A: d.nameA.trim() || SIDE_NAMES.A, B: d.nameB.trim() || SIDE_NAMES.B };
  const lead = mine.find((c) => c.id === d.characterId) ?? mine[0];
  const npcs = mine.filter((c) => c.isNpc && c.id !== lead?.id);
  const with_ = npcs.filter((c) => d.npcs.includes(c.id));
  const asked = (side: SideKey) => d.invites.filter((i) => i.side === side);
  const face = (c: Bring) => ({ id: c.id, name: c.name, portraitUrl: c.portraitUrl });
  const ours = lead ? [lead, ...with_] : [];
  const ask = (side: SideKey, ids: string[]) => keeper.set({ invites: [...d.invites.filter((i) => i.side !== side && !ids.includes(i.characterId)), ...ids.map((characterId) => ({ characterId, side }))].slice(0, SKIRMISH.invites) });
  const choices = askable.map((c) => ({ value: c.id, label: c.name, note: `Played by ${c.player}` }));
  const ready = Boolean(lead) && ours.length <= d.roomA && (place || (d.text.trim() && d.board));
  return (
    <form
      className="space-y-8"
      onSubmit={(e) => {
        e.preventDefault();
        const { title, board, text, theme, ...rest } = d;
        void run(async () => {
          const made = await keeper.send(() =>
            api<{ threadId: string; coins: number }>("/api/skirmishes", { json: { ...rest, characterId: lead!.id, npcs: with_.map((c) => c.id), rematchOf: rematch?.id ?? null, place: place ? { threadId: place.id } : { title, category: board, content: text, themeSongUrl: theme } } }),
          );
          toast.success("The skirmish is open", { description: made.coins > 0 ? `People can join now. Your opening earned you ${made.coins} coins.` : "People can join now." });
          router.push(`/threads/${made.threadId}#fight`);
          router.refresh();
        });
      }}
    >
      {back && !place && (
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-md bg-card px-5 py-4" role="status">
          <p className="min-w-0 flex-1 basis-60">What you had written is back, just as you left it.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => keeper.startOver()}>
            Start fresh
          </Button>
        </div>
      )}
      <Versus big className="rounded-md" A={{ name: names.A, people: ours.slice(0, d.roomA).map(face), free: Math.max(0, d.roomA - ours.length) }} B={{ name: names.B, people: [], free: d.roomB }} />
      <section className="space-y-6">
        <h2 className="text-3xl">The two sides</h2>
        <SettingsFields value={d} onChange={(part) => keeper.set(part)} errors={fields} mine="A" />
      </section>

      <section className="space-y-6">
        <h2 className="text-3xl">Who is there</h2>
        {mine.length > 1 && (
          <fieldset>
            <legend className="mb-2 font-bold">Who you bring</legend>
            <div className="flex flex-wrap gap-2">
              {mine.map((c) => (
                <label key={c.id} className={cn(box, "items-center gap-2.5 py-1.5 pr-4 pl-1.5 font-semibold")}>
                  <input type="radio" name="lead" className="sr-only" checked={lead?.id === c.id} onChange={() => keeper.set({ characterId: c.id, npcs: d.npcs.filter((id) => id !== c.id) })} />
                  <Portrait src={c.portraitUrl} name={c.name} className="w-8" sizes="32px" />
                  {c.isNpc ? `${c.name} (NPC)` : c.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {npcs.length > 0 && d.roomA > 1 && (
          <Field id="npcs" label="NPCs who come along (optional)" hint="They stand on your side, and you move them." error={ours.length > d.roomA ? `${names.A} has room for ${d.roomA}, and you are bringing ${ours.length}.` : fields.npcs} className="max-w-xl">
            <Picker id="npcs" label="NPCs who come along" placeholder="Nobody" many value={with_.map((c) => c.id)} choices={npcs.map((c) => ({ value: c.id, label: c.name }))} onChange={(npcs) => keeper.set({ npcs: npcs.slice(0, SKIRMISH.most - 1) })} />
          </Field>
        )}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          {(["A", "B"] as const).map((side) => (
            <Field key={side} id={`ask-${side}`} label={`Ask people for ${names[side]}${d.join === "INVITE" ? "" : " (optional)"}`} hint="They are told at once." error={side === "A" ? fields.invites : undefined}>
              <Picker id={`ask-${side}`} label={`People to ask for ${names[side]}`} placeholder="Nobody by name" many value={asked(side).map((i) => i.characterId)} choices={choices} onChange={(ids) => ask(side, ids)} />
              {asked(side).length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {asked(side).map((i) => (
                    <li key={i.characterId} data-team={side} className="inline-flex items-center gap-1 rounded-sm border-l-4 border-(--team) bg-card pl-2.5 font-semibold">
                      {askable.find((c) => c.id === i.characterId)?.name}
                      <Button type="button" variant="ghost" size="icon-xs" aria-label={`Do not ask ${askable.find((c) => c.id === i.characterId)?.name}`} onClick={() => keeper.set({ invites: d.invites.filter((x) => x !== i) })}>
                        <X />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </Field>
          ))}
        </div>
      </section>

      {place ? (
        <p className="rounded-md bg-card px-5 py-4">
          It happens in <strong className="[overflow-wrap:anywhere]">{place.title}</strong>, after everything that is written there already.
        </p>
      ) : (
        <section className="space-y-6">
          <h2 className="text-3xl">How it begins</h2>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_16rem]">
            <Field id="title" label="Title (optional)" error={fields.title}>
              <Input id="title" value={d.title} onChange={(e) => keeper.set({ title: e.target.value })} maxLength={120} placeholder={versus(names)} className="h-12 !text-xl font-bold" aria-describedby="title-note" />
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
          <WritingBox label="Opening post" value={d.text} onChange={(text) => keeper.set({ text })} rows={10} error={fields.content} earns draft={draft} as={lead?.id} placeholder="Where are they, and what brings two sides to blows?" />
          <Field id="theme" label="Theme song (optional)" hint="A YouTube link, or a link to an audio file ending in .mp3, .ogg or .m4a. It plays while people read." error={fields.themeSongUrl} className="max-w-xl">
            <Input id="theme" value={d.theme} onChange={(e) => keeper.set({ theme: e.target.value })} placeholder="https://" aria-describedby="theme-note" />
          </Field>
        </section>
      )}
      <FormError>{error}</FormError>
      <Button type="submit" size="lg" variant="destructive" disabled={pending || !ready}>
        {pending ? "One moment" : rematch ? "Open the rematch" : "Open the skirmish"}
      </Button>
    </form>
  );
}
