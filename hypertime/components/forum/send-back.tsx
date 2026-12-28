"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { Field, FormError } from "../field";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Textarea } from "../ui/textarea";

/** Moderators: hides a post until its author has changed it. Posts go up without anybody reading them first, so this is for afterwards. */
export function SendBack({ post, author }: { post: { id: string; isOpening: boolean; kind: string }; author: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState("");
  const { run, pending, error, fields } = useRequest();
  const field = `send-back-${post.id}`;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          Send back
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">Send this back to {author}?</DialogTitle>
        <DialogDescription>
          {post.isOpening ? "This is the first post, so the whole thread is hidden" : post.kind === "COMBAT" ? "The turn still counts, and only the writing is hidden" : "The post is hidden"} until {author} changes it. It goes up again as soon as they save. The coins for writing it wait until then.
        </DialogDescription>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api("/api/moderation/action", { json: { targetType: "POST", targetId: post.id, action: "DENY", comment } });
              toast.success(`Sent back to ${author}`);
              setOpen(false);
              setComment("");
              router.refresh();
            });
          }}
        >
          <Field id={field} label="What needs to change?" hint={`Only ${author} and the moderators see this, unless you show it to everyone afterwards.`} error={fields.comment}>
            <Textarea id={field} value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={2000} aria-describedby={`${field}-note`} aria-invalid={Boolean(fields.comment)} />
          </Field>
          {!fields.comment && <FormError>{error}</FormError>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? "Sending" : "Send back"}
            </Button>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
