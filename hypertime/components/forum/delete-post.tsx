"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import type { BeforeDelete } from "@/lib/forum";
import { Coin } from "../coins";
import { Field, FormError } from "../field";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Textarea } from "../ui/textarea";

/** Deletes a post for good. It says first how many coins go back, because those may be spent already. */
export function DeletePost({ post, author }: { post: { id: string; mine: boolean; isOpening: boolean }; author: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [about, setAbout] = useState<BeforeDelete | null>(null);
  const [reason, setReason] = useState("");
  const { run, pending, error, fields } = useRequest();
  const what = post.isOpening ? "thread" : "post";
  const whose = post.mine ? "your" : `${author}’s`;

  const show = (next: boolean) => {
    setOpen(next);
    if (!next) return;
    setAbout(null);
    void run(async () => setAbout(await api<BeforeDelete>(`/api/posts/${post.id}`)));
  };
  const after = about?.balance == null ? null : about.balance - about.coins;

  return (
    <Dialog open={open} onOpenChange={show}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          {post.mine ? "Delete" : "Remove"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">
          {post.mine ? "Delete" : "Remove"} {whose} {what}?
        </DialogTitle>
        <DialogDescription>
          {post.isOpening ? "This is the first post, so the whole thread goes with it. " : ""}
          {post.isOpening && about && about.posts > 1 ? `That is ${about.posts} posts. ` : ""}
          You cannot undo this.
        </DialogDescription>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const done = await api<{ whole: boolean; coins: number; board: string }>(`/api/posts/${post.id}`, { method: "DELETE", json: { reason } });
              toast.success(done.whole ? "The thread is gone" : "The post is gone", { description: done.coins > 0 ? `${done.coins.toLocaleString("en-US")} coins went back.` : undefined });
              setOpen(false);
              if (done.whole) router.push(`/boards/${done.board}`);
              router.refresh();
            });
          }}
        >
          {about && about.coins > 0 && (
            <p className="flex items-start gap-3 rounded-md bg-muted px-4 py-3">
              <Coin className="mt-0.5 size-5" />
              <span>
                The <strong className="num">{about.coins.toLocaleString("en-US")}</strong> {about.coins === 1 ? "coin" : "coins"} it earned {post.mine ? "go back" : `go back too, and ${author} is told`}.
                {after !== null && after < 0 && (
                  <>
                    {" "}
                    You have spent some of them, so you will owe <strong className="num">{(-after).toLocaleString("en-US")}</strong>. What you earn next pays that off first.
                  </>
                )}
              </span>
            </p>
          )}
          {!post.mine && about && (
            <Field id={`remove-${post.id}`} label="Reason" hint={`Only ${author} and the moderators see this.`} error={fields.reason}>
              <Textarea id={`remove-${post.id}`} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={1000} aria-describedby={`remove-${post.id}-note`} aria-invalid={Boolean(fields.reason)} />
            </Field>
          )}
          {!fields.reason && <FormError>{error}</FormError>}
          <div className="flex flex-wrap gap-2">
            {(about || !error) && (
              <Button type="submit" variant="destructive" disabled={pending || !about}>
                {!about ? "One moment" : post.mine ? `Delete ${what}` : `Remove ${what}`}
              </Button>
            )}
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {about || !error ? "Keep" : "Close"}
              </Button>
            </DialogClose>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
