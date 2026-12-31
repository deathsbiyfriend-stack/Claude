"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, paidNote, useRequest } from "@/lib/client";
import { CODEX_CATEGORIES } from "@/lib/codex-labels";
import type { CodexCategory } from "@/generated/prisma/enums";
import { Field, FormError } from "../field";
import { WritingBox } from "../forum/writing-box";
import { ReviewForm } from "../moderation/review-form";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";

const select = "h-10 w-full rounded-md border border-input bg-field px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
type Entry = { id: string; title: string; category: CodexCategory; summary: string; content: string; annotation: string | null; pending: boolean };

export function EntryTools({ entry }: { entry: Entry }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [open, setOpen] = useState<"edit" | "note" | null>(null);
  const [form, setForm] = useState({ title: entry.title, category: entry.category, summary: entry.summary, content: entry.content });
  const [note, setNote] = useState(entry.annotation ?? "");

  const save = (json: object, message: string) =>
    run(async () => {
      await api(`/api/codex/${entry.id}`, { method: "PATCH", json });
      setOpen(null);
      toast.success(message);
      router.refresh();
    });

  return (
    <div className="space-y-5">
      {entry.pending && (
        <section className="rounded-md border-2 border-gold bg-card p-5">
          <h2 className="mb-1 text-2xl">This is a draft</h2>
          <p className="mb-4 text-muted-foreground">Only moderators can see it. Approve it to publish.</p>
          <FormError>{error}</FormError>
          <ReviewForm
            pending={pending}
            commentHint="Optional when you approve, required when you deny. Kept in the moderation log."
            onReview={(action, comment) =>
              run(async () => {
                const paid = await api<{ coins?: number }>("/api/moderation/action", { json: { targetType: "CODEX", targetId: entry.id, action, comment: comment || undefined } });
                toast.success(action === "APPROVE" ? "Published" : "Denied", paidNote(paid));
                router.refresh();
              })
            }
          />
        </section>
      )}
      <div className="flex flex-wrap gap-2">
        <Dialog open={open === "edit"} onOpenChange={(o) => setOpen(o ? "edit" : null)}>
          <DialogTrigger asChild>
            <Button variant="outline">Edit entry</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-4xl">
            <DialogTitle className="text-2xl">Edit entry</DialogTitle>
            <DialogDescription className="sr-only">Change the text of this Codex entry</DialogDescription>
            <form
              className="space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                void save(form, "Entry saved");
              }}
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_12rem]">
                <Field id="entry-title" label="Title" error={fields.title}>
                  <Input id="entry-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                </Field>
                <Field id="entry-category" label="Category">
                  <select id="entry-category" className={select} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as CodexCategory })}>
                    {CODEX_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.one}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field id="entry-summary" label="Summary" error={fields.summary}>
                <Textarea id="entry-summary" rows={3} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
              </Field>
              <WritingBox label="Entry" value={form.content} onChange={(content) => setForm({ ...form, content })} rows={14} error={fields.content} />
              <FormError>{error}</FormError>
              <Button type="submit" disabled={pending}>
                Save entry
              </Button>
            </form>
          </DialogContent>
        </Dialog>
        <Dialog open={open === "note"} onOpenChange={(o) => setOpen(o ? "note" : null)}>
          <DialogTrigger asChild>
            <Button variant="outline">{entry.annotation ? "Edit house ruling" : "Add a house ruling"}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle className="text-2xl">House ruling</DialogTitle>
            <DialogDescription>Shown above the entry. Use it for retcons, limits and anything this forum does differently.</DialogDescription>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={5} aria-label="House ruling" maxLength={4000} />
            <FormError>{error}</FormError>
            <div>
              <Button disabled={pending} onClick={() => save({ annotation: note }, note.trim() ? "Ruling saved" : "Ruling removed")}>
                Save ruling
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="ghost">Delete</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle className="text-2xl">Delete {entry.title}?</DialogTitle>
            <DialogDescription>The entry, its edits and its ruling are removed for everyone. You can import the page again later.</DialogDescription>
            <FormError>{error}</FormError>
            <div className="flex gap-2">
              <Button
                variant="destructive"
                disabled={pending}
                onClick={() =>
                  run(async () => {
                    await api(`/api/codex/${entry.id}`, { method: "DELETE" });
                    toast.success(`${entry.title} was deleted`);
                    router.push("/codex");
                    router.refresh();
                  })
                }
              >
                Delete entry
              </Button>
              <DialogClose asChild>
                <Button variant="outline">Keep</Button>
              </DialogClose>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
