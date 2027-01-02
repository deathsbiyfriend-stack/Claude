"use client";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { PlacePicker, type Where } from "@/components/atlas/place-picker";
import { Field, FormError } from "@/components/field";
import { PostLookLink, SpeakerPicker } from "@/components/forum/speaker-picker";
import { WritingBox } from "@/components/forum/writing-box";
import Link from "@/components/link";
import { placeToSend, readPlace, ThreadPlace, type Place } from "@/components/timeline/thread-place";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDraft, type DraftKind } from "@/components/use-draft";
import { bySection } from "@/lib/board-sections";
import type { Board } from "@/lib/boards";
import { api, useRequest } from "@/lib/client";
import { firstSpeaker, type Speaker } from "@/lib/npcs/groups";

type SpeakerWithTeams = Speaker & { /** The main one first. */ teams: { id: string; name: string }[] };

const NONE = "none";

type Opening = { title: string; board: string; text: string; theme: string; speaker: string | null; /** The team whose page lists it. */ faction: string | null; /** Where on the Time Stream it takes place. */ place: Place | null; /** Where on the Atlas. Null is wherever its board is. */ setting: Where | null };
/** A place that is gone by now is found out when it is sent. */
const readSetting = (v: unknown): Where | null => (v && typeof v === "object" && "regionId" in v && (v.regionId === null || typeof v.regionId === "string") ? { regionId: v.regionId, pinId: "pinId" in v && typeof v.pinId === "string" ? v.pinId : null } : null);
const words = (value: unknown) => (typeof value === "string" ? value : "");
function kindFor(blank: Opening, boards: Board[], speakers: SpeakerWithTeams[], first: string | null): DraftKind<Opening> {
  return {
    blank,
    worth: (d) => Boolean(d.title.trim() || d.text.trim() || d.theme.trim()),
    // A board or a character can be gone by the time somebody comes back to their draft.
    read: (stored) => {
      const board = boards.find((b) => b.slug === stored.board);
      const speaker = speakers.find((s) => s.id === stored.speaker)?.id ?? null;
      // Drafts from when a character had one team only say whether it was for theirs.
      const faction = typeof stored.faction === "string" ? stored.faction : stored.forFaction === true ? (speakers.find((s) => s.id === speaker)?.teams[0]?.id ?? null) : null;
      return { title: words(stored.title), board: board?.slug ?? blank.board, text: words(stored.text), theme: words(stored.theme), speaker: speaker ?? (board?.inCharacter === false ? null : first), faction, place: readPlace(stored.place), setting: readSetting(stored.setting) };
    },
    fromText: (text) => ({ ...blank, text }),
  };
}

export function ThreadForm({ before, speakers, boards, initialBoard, initialFaction }: { /** The thread this one goes on from, and a name for it. */ before: { id: string; title: string; next: string } | null; speakers: SpeakerWithTeams[]; boards: Board[]; initialBoard: string; initialFaction: string | null }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const startWith = speakers.find((s) => !s.isSystemNpc && s.teams.some((t) => t.id === initialFaction)) ?? firstSpeaker(speakers);
  const getBoard = (slug: string) => boards.find((b) => b.slug === slug);
  const [kind] = useState(() => {
    const first = startWith?.id ?? null;
    return kindFor({ title: before?.next ?? "", board: initialBoard, text: "", theme: "", speaker: (getBoard(initialBoard)?.inCharacter ?? true) ? first : null, faction: initialFaction, place: null, setting: null }, boards, speakers, first);
  });
  const draft = useDraft("new-thread", kind);
  const { keeper, back } = draft;
  const { title, board, text, theme, speaker, faction, place, setting } = draft.data;
  const [firstEvents, setFirstEvents] = useState<Record<string, string>>({});
  const [share, setShare] = useState(false);
  const setPlace = useCallback((place: Place | null) => keeper.set({ place }), [keeper]);
  const inCharacter = getBoard(board)?.inCharacter ?? true;
  const elsewhere = boards.find((b) => !b.inCharacter)?.name;
  const where = setting ?? { regionId: getBoard(board)?.locationRegionId ?? null, pinId: null };
  const speaking = speakers.find((s) => s.id === speaker);
  // The page of a team is for whoever plays somebody on it.
  const teams = speaking && !speaking.isSystemNpc ? speaking.teams : [];
  // Only the characters people play have a phone.
  const canShare = speaking && !speaking.isNpc;
  // Somebody else speaking may not be on that team.
  const listed = teams.find((t) => t.id === faction)?.id ?? null;

  if (inCharacter && speakers.length === 0 && board)
    return (
      <div className="space-y-6">
        <BoardSelect boards={boards} value={board} onChange={(board) => keeper.set({ board })} />
        <div className="max-w-xl rounded-md border-2 border-dashed border-input p-6">
          <p className="text-xl font-bold [font-stretch:84%]">You need an approved character to post here</p>
          <p className="mt-1.5 text-muted-foreground">Threads in {getBoard(board)?.name} are in character. Make one now{elsewhere && `, or start in ${elsewhere} while you wait for approval`}.</p>
          <Button asChild variant="gold" className="mt-5">
            <Link href="/characters/new">Create a character</Link>
          </Button>
        </div>
      </div>
    );

  return (
    <form
      className="space-y-7"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const made = await keeper.send(() =>
            api<{ id: string; coins: number; event?: { status: string } | { problem: string } | null }>("/api/threads", {
              json: { title, category: board, content: text, characterId: speaker, factionId: listed, themeSongUrl: theme, continues: before?.id, timeline: inCharacter ? placeToSend(place, firstEvents) : undefined, ...(inCharacter && { locationRegionId: where.regionId, locationPinId: where.pinId }) },
            }),
          );
          const event = made.event && "status" in made.event ? (made.event.status === "PENDING" ? " Its event is with the moderators." : " Its event is on the Time Stream.") : "";
          toast.success("Your thread is up", { description: `It earned you ${made.coins} coins.${event}` });
          if (made.event && "problem" in made.event) toast.error("It is not on the Time Stream yet", { description: made.event.problem });
          if (share && canShare) {
            // The thread is where putting the phone away brings them.
            try {
              sessionStorage.setItem("hyper-phone-from", `/threads/${made.id}`);
            } catch {}
            router.push(`/phone/pulse/compose?thread=${made.id}`);
          } else router.push(`/threads/${made.id}`);
          router.refresh();
        });
      }}
    >
      {before && (
        <p className="rounded-md bg-card px-5 py-4 [overflow-wrap:anywhere]" data-testid="continues">
          This goes on from{" "}
          <Link href={`/threads/${before.id}`} className="inline-link font-bold">
            {before.title}
          </Link>
          . The two are linked, and everybody who was in it is told.{" "}
          <Link href="/threads/new" className="inline-link">
            Start something new instead
          </Link>
        </p>
      )}
      {back && (
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-md bg-card px-5 py-4" role="status">
          <p className="min-w-0 flex-1 basis-60">Your unfinished thread{getBoard(board) && <> for {getBoard(board)!.name}</>} is back, just as you left it.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => keeper.startOver()}>
            Start fresh
          </Button>
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_16rem]">
        <Field id="title" label="Title" error={fields.title}>
          <Input id="title" value={title} onChange={(e) => keeper.set({ title: e.target.value })} maxLength={120} className="h-12 !text-xl font-bold" aria-describedby="title-note" required />
        </Field>
        <BoardSelect
          boards={boards}
          value={board}
          onChange={(next) => keeper.set({ board: next, speaker: getBoard(next)?.inCharacter ? (speaker ?? startWith?.id ?? null) : null })}
        />
      </div>
      <SpeakerPicker speakers={speakers} value={speaker} onChange={(speaker) => keeper.set({ speaker })} allowSelf={!inCharacter} />
      {inCharacter && !firstSpeaker(speakers) && <p className="-mt-3 text-muted-foreground">You have no approved character yet, so you can only write as one of the forum’s NPCs here.</p>}
      <PostLookLink speaker={speaking} />
      {teams.length > 0 && (
        <Field id="team" label="Team page (optional)" hint={listed ? "It is listed on that team’s page as well." : undefined} className="max-w-sm">
          <Select value={listed ?? NONE} onValueChange={(next) => keeper.set({ faction: next === NONE ? null : next })}>
            <SelectTrigger id="team" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Not on a team page</SelectItem>
              {teams.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      <WritingBox label="Opening post" value={text} onChange={(text) => keeper.set({ text })} rows={14} error={fields.content} earns draft={draft} as={speaker} />
      <Field id="theme" label="Theme song (optional)" hint="A YouTube link, or a link to an audio file ending in .mp3, .ogg or .m4a. It plays while people read." error={fields.themeSongUrl} className="max-w-xl">
        <Input id="theme" value={theme} onChange={(e) => keeper.set({ theme: e.target.value })} placeholder="https://" aria-describedby="theme-note" />
      </Field>
      {inCharacter && (
        <Field id="setting" label="Where it is set (optional)" hint="It shows on the Atlas there while the story goes on." error={fields.locationRegionId ?? fields.regionId ?? fields.pinId} className="max-w-xl">
          <PlacePicker id="setting" label="Where it is set" value={where} onChange={(setting) => keeper.set({ setting })} none="Nowhere in particular" placeholder="Nowhere in particular" addresses preview />
        </Field>
      )}
      {inCharacter && <ThreadPlace value={place} onChange={setPlace} title={title} onFirst={setFirstEvents} />}
      {canShare && (
        <label className="flex cursor-pointer items-start gap-4 rounded-md bg-card p-4 sm:p-5">
          <Switch checked={share} onCheckedChange={setShare} className="mt-0.5" />
          <span>
            <span className="block font-bold">Share it on Pulse (optional)</span>
            <span className="block text-muted-foreground">Your phone opens once the thread is up, with the thread attached to a new post.</span>
          </span>
        </label>
      )}
      <FormError>{error}</FormError>
      <Button type="submit" size="lg" disabled={pending || !title.trim() || !text.trim() || (inCharacter && !speaker)}>
        {pending ? "Starting" : "Start the thread"}
      </Button>
    </form>
  );
}

function BoardSelect({ boards, value, onChange }: { boards: Board[]; value: string; onChange: (slug: string) => void }) {
  return (
    <Field id="board" label="Board">
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id="board" className="w-full data-[size=default]:h-12">
          <SelectValue placeholder="Choose a board" />
        </SelectTrigger>
        <SelectContent>
          {bySection(boards).map(({ section, boards }) => (
            <SelectGroup key={section}>
              <SelectLabel>{section}</SelectLabel>
              {boards.map((b) => (
                <SelectItem key={b.slug} value={b.slug}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
