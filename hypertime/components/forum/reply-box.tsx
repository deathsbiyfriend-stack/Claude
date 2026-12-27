"use client";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import type { LookChoices } from "@/lib/cards/cards";
import { api, useRequest } from "@/lib/client";
import { Button } from "../ui/button";
import { useDraft } from "../use-draft";
import { FormError } from "../field";
import { LookPicker } from "./look-picker";
import { SpeakerPicker, type Speaker } from "./speaker-picker";
import { useThread } from "./thread-context";
import { WritingBox } from "./writing-box";

export function ReplyBox({ threadId, speakers, looks, defaultSpeaker }: { threadId: string; speakers: Speaker[]; looks: LookChoices; defaultSpeaker: string | null }) {
  const router = useRouter();
  const { replyTo, clearReply } = useThread();
  const { run, pending, error } = useRequest();
  const [speaker, setSpeaker] = useState<string | null>(defaultSpeaker);
  const [text, setText, clear] = useDraft(`thread:${threadId}`);

  return (
    <form
      id="reply"
      className="space-y-5 rounded-md bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const { status } = await api<{ status: string }>("/api/posts", { json: { threadId, content: text, characterId: speaker, parentId: replyTo?.id ?? null } });
          clear();
          clearReply();
          if (status === "PENDING") toast.success("Sent to the moderators", { description: "You can see your post now. Everyone else will once it is approved." });
          else toast.success("Posted");
          router.refresh();
        });
      }}
    >
      <SpeakerPicker speakers={speakers} value={speaker} onChange={setSpeaker} />
      {speaker && looks[speaker] && <LookPicker key={speaker} threadId={threadId} characterId={speaker} {...looks[speaker]} />}
      {replyTo && (
        <p className="flex items-center gap-2">
          Replying to <strong>{replyTo.name}</strong>
          <Button type="button" variant="ghost" size="icon-xs" onClick={clearReply} aria-label="Stop replying to this post">
            <X />
          </Button>
        </p>
      )}
      <WritingBox label={replyTo ? "Your reply" : "Add to the story"} value={text} onChange={setText} rows={9} earns />
      <FormError>{error}</FormError>
      <Button type="submit" size="lg" disabled={pending || !text.trim()}>
        {pending ? "Sending" : "Post"}
      </Button>
    </form>
  );
}
