"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import type { ThreadPost } from "@/lib/thread-view";
import { FormError } from "../field";
import { ReviewForm, type ReviewAction } from "../moderation/review-form";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { useViewer } from "../viewer-context";
import { isMod } from "@/lib/roles";
import { useThread } from "./thread-context";
import { WritingBox } from "./writing-box";

type Props = { post: Pick<ThreadPost, "id" | "mine" | "status" | "content" | "modComment" | "modCommentPublic" | "kind">; replyId: string; speaker: string; locked: boolean };

export function PostTools({ post, replyId, speaker, locked }: Props) {
  const viewer = useViewer();
  const { reply, canReply } = useThread();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [text, setText] = useState(post.content);
  const { run, pending, error } = useRequest();
  const mod = isMod(viewer);
  const mayReview = mod && (!post.mine || viewer?.role === "ADMIN");

  const review = (action: ReviewAction, comment: string) =>
    run(async () => {
      await api("/api/moderation/action", { json: { targetType: "POST", targetId: post.id, action, comment: comment || undefined } });
      setReviewing(false);
      toast.success({ APPROVE: "Approved", DENY: "Sent back with your comment", RELEASE_COMMENT: "Everyone can see that comment now", HIDE_COMMENT: "Comment hidden again" }[action]);
      router.refresh();
    });

  const showReply = canReply && post.status === "APPROVED" && post.kind === "STORY";
  const showEdit = post.mine && post.content && (!locked || mod);
  const showReview = mayReview && post.status === "PENDING";
  const showRelease = mod && post.modComment;
  if (!showReply && !showEdit && !showReview && !showRelease) return null;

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
            <DialogDescription>{mod ? "Your change goes live straight away." : "The new version goes back to the moderators before anyone else sees it."}</DialogDescription>
            <WritingBox label="Post" value={text} onChange={setText} rows={12} />
            <FormError>{error}</FormError>
            <div>
              <Button
                disabled={pending || !text.trim() || text === post.content}
                onClick={() =>
                  run(async () => {
                    await api(`/api/posts/${post.id}`, { method: "PATCH", json: { content: text } });
                    setEditing(false);
                    router.refresh();
                  })
                }
              >
                Save changes
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {showReview && (
        <Dialog open={reviewing} onOpenChange={setReviewing}>
          <DialogTrigger asChild>
            <Button variant="gold" size="sm">
              Review
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle className="text-2xl">Review {speaker}&rsquo;s post</DialogTitle>
            <DialogDescription className="sr-only">Approve or deny this post</DialogDescription>
            <FormError>{error}</FormError>
            <ReviewForm onReview={review} pending={pending} />
          </DialogContent>
        </Dialog>
      )}
      {showRelease && (
        <Button variant="outline" size="sm" disabled={pending} onClick={() => review(post.modCommentPublic ? "HIDE_COMMENT" : "RELEASE_COMMENT", "")}>
          {post.modCommentPublic ? "Hide the comment again" : "Release the comment"}
        </Button>
      )}
    </div>
  );
}
