"use client";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import type { PlaceTag } from "@/lib/atlas/directory";
import type { Whereabouts } from "@/lib/atlas/rules";
import type { LookChoices } from "@/lib/cards/cards";
import { api, useRequest } from "@/lib/client";
import type { Speaker } from "@/lib/npcs/groups";
import { MovePrompt } from "../atlas/move-prompt";
import { Button } from "../ui/button";
import { useDraft, type DraftKind } from "../use-draft";
import { FormError } from "../field";
import { LookPicker } from "./look-picker";
import { PostLookLink, SpeakerPicker } from "./speaker-picker";
import { useThread } from "./thread-context";
import { WritingBox } from "./writing-box";

type Reply = { text: string; speaker: string | null };
/** Who is speaking is kept too, because sending it as the wrong character is an easy mistake on another device. */
const kindFor = (speakers: Speaker[], first: string | null): DraftKind<Reply> => ({
  blank: { text: "", speaker: first },
  worth: (d) => d.text.trim() !== "",
  read: (stored) => ({ text: typeof stored.text === "string" ? stored.text : "", speaker: stored.speaker === null || speakers.some((s) => s.id === stored.speaker) ? (stored.speaker as string | null) : first }),
  fromText: (text) => ({ text, speaker: first }),
});

type Props = {
  threadId: string;
  speakers: Speaker[];
  looks: LookChoices;
  defaultSpeaker: string | null;
  /** Where the scene is, and whoever of these speakers is somewhere else. */
  setting: PlaceTag | null;
  spot: string | null;
  away: Record<string, Whereabouts>;
};
export function ReplyBox({ threadId, speakers, looks, defaultSpeaker, setting, spot, away }: Props) {
  const router = useRouter();
  const { replyTo, clearReply } = useThread();
  const { run, pending, error } = useRequest();
  const [kind] = useState(() => kindFor(speakers, defaultSpeaker));
  const draft = useDraft(`thread:${threadId}`, kind);
  const { keeper } = draft;
  const { text, speaker } = draft.data;
  const who = speakers.find((s) => s.id === speaker);

  return (
    <form
      id="reply"
      className="space-y-5 rounded-md bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const { coins } = await keeper.send(() => api<{ coins: number }>("/api/posts", { json: { threadId, content: text, characterId: speaker, parentId: replyTo?.id ?? null } }), { text: "", speaker });
          clearReply();
          toast.success("Posted", { description: `It earned you ${coins} coins.` });
          router.refresh();
        });
      }}
    >
      <SpeakerPicker speakers={speakers} value={speaker} onChange={(speaker) => keeper.set({ speaker })} />
      {setting && who && away[who.id] && <MovePrompt key={`${who.id}:${away[who.id].movedAt}`} threadId={threadId} character={{ id: who.id, name: who.alias || who.name }} where={away[who.id]} place={setting} spot={spot} />}
      {speaker && looks[speaker] && <LookPicker key={speaker} threadId={threadId} characterId={speaker} {...looks[speaker]} />}
      {speaker && <PostLookLink speaker={speakers.find((s) => s.id === speaker)} />}
      {replyTo && (
        <p className="flex items-center gap-2">
          Replying to <strong>{replyTo.name}</strong>
          <Button type="button" variant="ghost" size="icon-xs" onClick={clearReply} aria-label="Stop replying to this post">
            <X />
          </Button>
        </p>
      )}
      <WritingBox label={replyTo ? "Your reply" : "Add to the story"} value={text} onChange={(text) => keeper.set({ text })} rows={9} earns draft={draft} as={speaker} />
      <FormError>{error}</FormError>
      <Button type="submit" size="lg" disabled={pending || !text.trim()}>
        {pending ? "Sending" : "Post"}
      </Button>
    </form>
  );
}
