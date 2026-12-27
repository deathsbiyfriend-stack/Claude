"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Field, FormError } from "@/components/field";
import { PostLookLink, SpeakerPicker, type Speaker } from "@/components/forum/speaker-picker";
import { WritingBox } from "@/components/forum/writing-box";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDraft, type DraftKind } from "@/components/use-draft";
import { bySection } from "@/lib/board-sections";
import type { Board } from "@/lib/boards";
import { api, useRequest } from "@/lib/client";

type SpeakerWithFaction = Speaker & { faction: { id: string; name: string } | null };

type Opening = { title: string; board: string; text: string; theme: string; speaker: string | null; forFaction: boolean };
const words = (value: unknown) => (typeof value === "string" ? value : "");
function kindFor(blank: Opening, boards: Board[], speakers: Speaker[], first: string | null): DraftKind<Opening> {
  return {
    blank,
    worth: (d) => Boolean(d.title.trim() || d.text.trim() || d.theme.trim()),
    // A board or a character can be gone by the time somebody comes back to their draft.
    read: (stored) => {
      const board = boards.find((b) => b.slug === stored.board);
      const speaker = speakers.find((s) => s.id === stored.speaker)?.id ?? null;
      return { title: words(stored.title), board: board?.slug ?? blank.board, text: words(stored.text), theme: words(stored.theme), speaker: speaker ?? (board?.inCharacter === false ? null : first), forFaction: stored.forFaction === true };
    },
    fromText: (text) => ({ ...blank, text }),
  };
}

export function ThreadForm({ speakers, boards, initialBoard, initialFaction }: { speakers: SpeakerWithFaction[]; boards: Board[]; initialBoard: string; initialFaction: string | null }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const startWith = speakers.find((s) => s.faction && s.faction.id === initialFaction) ?? speakers[0];
  const getBoard = (slug: string) => boards.find((b) => b.slug === slug);
  const [kind] = useState(() => {
    const first = startWith?.id ?? null;
    return kindFor({ title: "", board: initialBoard, text: "", theme: "", speaker: (getBoard(initialBoard)?.inCharacter ?? true) ? first : null, forFaction: Boolean(initialFaction) }, boards, speakers, first);
  });
  const draft = useDraft("new-thread", kind);
  const { keeper, back } = draft;
  const { title, board, text, theme, speaker, forFaction } = draft.data;
  const inCharacter = getBoard(board)?.inCharacter ?? true;
  const elsewhere = boards.find((b) => !b.inCharacter)?.name;
  const faction = speakers.find((s) => s.id === speaker)?.faction ?? null;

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
            api<{ id: string; status: string }>("/api/threads", {
              json: { title, category: board, content: text, characterId: speaker, factionId: forFaction && faction ? faction.id : null, themeSongUrl: theme },
            }),
          );
          if (made.status === "PENDING") toast.success("Sent to the moderators", { description: "Your thread opens to everyone once it is approved." });
          router.push(`/threads/${made.id}`);
          router.refresh();
        });
      }}
    >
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
      {speaker && <PostLookLink speaker={speakers.find((s) => s.id === speaker)} />}
      {faction && (
        <label className="flex w-fit items-center gap-3 font-semibold">
          <input type="checkbox" checked={forFaction} onChange={(e) => keeper.set({ forFaction: e.target.checked })} className="size-5 accent-(--gold)" />
          List this thread on the {faction.name} page
        </label>
      )}
      <WritingBox label="Opening post" value={text} onChange={(text) => keeper.set({ text })} rows={14} error={fields.content} earns draft={draft} as={speaker} />
      <Field id="theme" label="Theme song (optional)" hint="A YouTube link, or a link to an audio file ending in .mp3, .ogg or .m4a. It plays while people read." error={fields.themeSongUrl} className="max-w-xl">
        <Input id="theme" value={theme} onChange={(e) => keeper.set({ theme: e.target.value })} placeholder="https://" aria-describedby="theme-note" />
      </Field>
      <FormError>{error}</FormError>
      <Button type="submit" size="lg" disabled={pending || !title.trim() || !text.trim()}>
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
