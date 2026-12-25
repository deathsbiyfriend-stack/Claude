"use client";
import { useId, useState } from "react";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";

export type ReviewAction = "APPROVE" | "DENY" | "RELEASE_COMMENT" | "HIDE_COMMENT";

/** Approve needs nothing. Deny needs a comment, because the player has to know what to change. */
export function ReviewForm({
  onReview,
  pending,
  commentHint,
  released,
  startingComment = "",
}: {
  onReview: (action: ReviewAction, comment: string) => void;
  pending?: boolean;
  commentHint?: string;
  /** Posts only: whether the comment is already showing in the thread. Leave out where comments cannot be released. */
  released?: boolean;
  startingComment?: string;
}) {
  const id = useId();
  const [comment, setComment] = useState(startingComment);
  const [missing, setMissing] = useState<string | null>(null);
  return (
    <div className="space-y-2.5">
      <label htmlFor={id} className="block font-bold">
        Comment
      </label>
      <Textarea
        id={id}
        value={comment}
        rows={3}
        className="min-h-20"
        aria-invalid={Boolean(missing)}
        aria-describedby={`${id}-note`}
        onChange={(e) => {
          setComment(e.target.value);
          setMissing(null);
        }}
      />
      <p id={`${id}-note`} role={missing ? "alert" : undefined} className={missing ? "text-sm font-semibold text-destructive" : "text-sm text-muted-foreground"}>
        {missing ?? (commentHint ?? "Optional when you approve, required when you deny. The player sees it.")}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={() => onReview("APPROVE", comment.trim())}>
          Approve
        </Button>
        <Button variant="destructive" disabled={pending} onClick={() => (comment.trim() ? onReview("DENY", comment.trim()) : setMissing("Say what needs to change before you deny it."))}>
          Deny
        </Button>
        {released !== undefined && (
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => (released ? onReview("HIDE_COMMENT", "") : comment.trim() ? onReview("RELEASE_COMMENT", comment.trim()) : setMissing("Write the comment you want everyone to see."))}
          >
            {released ? "Hide comment from thread" : "Release comment"}
          </Button>
        )}
      </div>
    </div>
  );
}
