"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Field, FormError } from "@/components/field";
import { SpeakerPicker, type Speaker } from "@/components/forum/speaker-picker";
import { WritingBox } from "@/components/forum/writing-box";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDraft } from "@/components/use-draft";
import { bySection } from "@/lib/board-sections";
import type { Board } from "@/lib/boards";
import { api, useRequest } from "@/lib/client";

type SpeakerWithFaction = Speaker & { faction: { id: string; name: string } | null };

export function ThreadForm({ speakers, boards, initialBoard, initialFaction }: { speakers: SpeakerWithFaction[]; boards: Board[]; initialBoard: string; initialFaction: string | null }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const startWith = speakers.find((s) => s.faction && s.faction.id === initialFaction) ?? speakers[0];
  const [board, setBoard] = useState(initialBoard);
  const [title, setTitle] = useState("");
  const [theme, setTheme] = useState("");
  const [text, setText, clear] = useDraft("new-thread");
  const getBoard = (slug: string) => boards.find((b) => b.slug === slug);
  const inCharacter = getBoard(board)?.inCharacter ?? true;
  const elsewhere = boards.find((b) => !b.inCharacter)?.name;
  const [speaker, setSpeaker] = useState<string | null>(inCharacter ? (startWith?.id ?? null) : null);
  const [forFaction, setForFaction] = useState(Boolean(initialFaction));
  const faction = speakers.find((s) => s.id === speaker)?.faction ?? null;

  if (inCharacter && speakers.length === 0 && board)
    return (
      <div className="space-y-6">
        <BoardSelect boards={boards} value={board} onChange={setBoard} />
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
          const made = await api<{ id: string; status: string }>("/api/threads", {
            json: { title, category: board, content: text, characterId: speaker, factionId: forFaction && faction ? faction.id : null, themeSongUrl: theme },
          });
          clear();
          if (made.status === "PENDING") toast.success("Sent to the moderators", { description: "Your thread opens to everyone once it is approved." });
          router.push(`/threads/${made.id}`);
          router.refresh();
        });
      }}
    >
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_16rem]">
        <Field id="title" label="Title" error={fields.title}>
          <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className="h-12 !text-xl font-bold" aria-describedby="title-note" required />
        </Field>
        <BoardSelect
          boards={boards}
          value={board}
          onChange={(next) => {
            setBoard(next);
            setSpeaker(getBoard(next)?.inCharacter ? (speaker ?? startWith?.id ?? null) : null);
          }}
        />
      </div>
      <SpeakerPicker speakers={speakers} value={speaker} onChange={setSpeaker} allowSelf={!inCharacter} />
      {faction && (
        <label className="flex w-fit items-center gap-3 font-semibold">
          <input type="checkbox" checked={forFaction} onChange={(e) => setForFaction(e.target.checked)} className="size-5 accent-(--gold)" />
          List this thread on the {faction.name} page
        </label>
      )}
      <WritingBox label="Opening post" value={text} onChange={setText} rows={14} error={fields.content} earns />
      <Field id="theme" label="Theme song (optional)" hint="A YouTube link, or a link to an audio file ending in .mp3, .ogg or .m4a. It plays while people read." error={fields.themeSongUrl} className="max-w-xl">
        <Input id="theme" value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="https://" aria-describedby="theme-note" />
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
