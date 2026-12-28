"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import type { ThreadPost } from "@/lib/thread-view";
import { FormError } from "../field";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { justText, useDraft } from "../use-draft";
import { useViewer } from "../viewer-context";
import { isMod } from "@/lib/roles";
import { DeletePost } from "./delete-post";
import { SendBack } from "./send-back";
import { useThread } from "./thread-context";
import { WritingBox } from "./writing-box";

type Props = { post: Pick<ThreadPost, "id" | "mine" | "status" | "content" | "modComment" | "modCommentPublic" | "kind" | "isOpening">; replyId: string; speaker: string; author: string; characterId: string | null; locked: boolean };

export function PostTools({ post, replyId, speaker, author, characterId, locked }: Props) {
  const viewer = useViewer();
  const { reply, canReply } = useThread();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const { run, pending, error } = useRequest();
  const mod = isMod(viewer);

  const decide = (action: "APPROVE" | "RELEASE_COMMENT" | "HIDE_COMMENT") =>
    run(async () => {
      await api("/api/moderation/action", { json: { targetType: "POST", targetId: post.id, action } });
      toast.success({ APPROVE: "Everyone can see it again", RELEASE_COMMENT: "Everyone can see that comment now", HIDE_COMMENT: "Comment hidden again" }[action]);
      router.refresh();
    });

  const showReply = canReply && post.status === "APPROVED" && post.kind === "STORY";
  const showEdit = post.mine && post.content && (!locked || mod);
  const showSendBack = mod && !post.mine && post.content !== "";
  const showRelease = mod && post.modComment;
  // A turn in a fight cannot go: the fight counts on it.
  const showDelete = post.kind === "STORY" && (post.mine ? !locked || mod : mod);
  if (!showReply && !showEdit && !showSendBack && !showRelease && !showDelete) return null;

  return (
    <div className="mt-4 flex flex-wrap items-center gap-1.5 [&>button:first-child[data-variant=ghost]]:-ml-3">
      {showReply && (
        <Button variant="ghost" size="sm" onClick={() => reply({ id: replyId, name: speaker })}>
          Reply
        </Button>
      )}
      {showEdit && (
        <Dialog open={editing} onOpenChange={setEditing}>
          <DialogTrigger asChild>
            <Button variant="ghost" size="sm">
              Edit
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-3xl">
            <DialogTitle className="text-2xl">Edit your post</DialogTitle>
            <DialogDescription>{post.status === "DENIED" ? "It goes up again as soon as you save." : "Your change shows as soon as you save."}</DialogDescription>
            <EditForm post={post} as={characterId} done={() => setEditing(false)} />
          </DialogContent>
        </Dialog>
      )}
      {showSendBack && (post.status === "DENIED" ? (
        <Button variant="outline" size="sm" disabled={pending} onClick={() => decide("APPROVE")}>
          Put it back up
        </Button>
      ) : (
        <SendBack post={post} author={author} />
      ))}
      {showRelease && (
        <Button variant="outline" size="sm" disabled={pending} onClick={() => decide(post.modCommentPublic ? "HIDE_COMMENT" : "RELEASE_COMMENT")}>
          {post.modCommentPublic ? "Hide the comment again" : "Release the comment"}
        </Button>
      )}
      {showDelete && <DeletePost post={post} author={author} />}
      <FormError>{error}</FormError>
    </div>
  );
}

/** Changes are kept until they are saved for good, so closing this by accident costs nothing. */
function EditForm({ post, as, done }: { post: Props["post"]; as: string | null; done: () => void }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const [kind] = useState(() => justText(post.content));
  const draft = useDraft(`edit:${post.id}`, kind);
  const { keeper } = draft;
  const { text } = draft.data;
  const changed = text !== post.content;
  return (
    <>
      <WritingBox label="Post" value={text} onChange={(text) => keeper.set({ text })} rows={12} draft={draft} as={as} />
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-2.5">
        <Button
          disabled={pending || !text.trim() || !changed}
          onClick={() =>
            run(async () => {
              await keeper.send(() => api(`/api/posts/${post.id}`, { method: "PATCH", json: { content: text } }), { text });
              if (post.status === "DENIED") toast.success("Your post is up again");
              done();
              router.refresh();
            })
          }
        >
          {pending ? "Saving" : "Save changes"}
        </Button>
        {changed && !pending && (
          <Button variant="ghost" onClick={() => keeper.startOver()}>
            Undo my changes
          </Button>
        )}
      </div>
    </>
  );
}
